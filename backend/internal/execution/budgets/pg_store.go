package budgets

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type PGStore struct {
	pool *pgxpool.Pool
}

func NewPGStore(pool *pgxpool.Pool) *PGStore {
	return &PGStore{pool: pool}
}

// Reserve atomically checks and increments reserved_minor in PostgreSQL so concurrent
// executions cannot breach a shared velocity or spend cap.
func (s *PGStore) Reserve(ctx context.Context, req ReserveRequest) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin budget reserve tx: %w", err)
	}
	defer tx.Rollback(ctx)

	_, err = tx.Exec(ctx, `
		INSERT INTO budget_buckets (tenant_id, bucket_key, window_start, window_end, limit_minor, reserved_minor)
		VALUES ($1, $2, $3, $4, $5, 0)
		ON CONFLICT (tenant_id, bucket_key, window_start) DO NOTHING
	`, req.TenantID, req.BucketKey, req.WindowStart, req.WindowEnd, req.LimitMinor)
	if err != nil {
		return fmt.Errorf("ensure budget bucket: %w", err)
	}

	tag, err := tx.Exec(ctx, `
		UPDATE budget_buckets
		SET reserved_minor = reserved_minor + $1,
		    updated_at = NOW()
		WHERE tenant_id = $2
		  AND bucket_key = $3
		  AND window_start = $4
		  AND (reserved_minor + $1) <= limit_minor
	`, req.AmountMinor, req.TenantID, req.BucketKey, req.WindowStart)
	if err != nil {
		return fmt.Errorf("reserve budget bucket: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrBudgetExceeded
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO budget_reservations (
			reservation_id, execution_id, tenant_id, bucket_key, window_start, amount_minor, status
		) VALUES ($1, $2, $3, $4, $5, $6, 'RESERVED')
	`, req.ReservationID, req.ExecutionID, req.TenantID, req.BucketKey, req.WindowStart, req.AmountMinor)
	if err != nil {
		return fmt.Errorf("insert budget reservation: %w", err)
	}

	return tx.Commit(ctx)
}

func (s *PGStore) Commit(ctx context.Context, reservationID string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE budget_reservations
		SET status = 'COMMITTED', updated_at = NOW()
		WHERE reservation_id = $1 AND status = 'RESERVED'
	`, reservationID)
	return err
}

// GetReserved reads the current reserved_minor for a tenant bucket window directly from PostgreSQL.
func (s *PGStore) GetReserved(ctx context.Context, tenantID, bucketKey string, windowStart time.Time) (int64, error) {
	var reserved int64
	err := s.pool.QueryRow(ctx, `
		SELECT reserved_minor
		FROM budget_buckets
		WHERE tenant_id = $1 AND bucket_key = $2 AND window_start = $3
	`, tenantID, bucketKey, windowStart).Scan(&reserved)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, nil
	}
	return reserved, err
}

// Release frees a reservation on deterministic rejection (RESERVED) or compensation (COMMITTED),
// never on UNKNOWN_OUTCOME.
func (s *PGStore) Release(ctx context.Context, reservationID string) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin budget release tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var tenantID, bucketKey string
	var windowStart any
	var amountMinor int64
	err = tx.QueryRow(ctx, `
		UPDATE budget_reservations
		SET status = 'RELEASED', updated_at = NOW()
		WHERE reservation_id = $1 AND status IN ('RESERVED', 'COMMITTED')
		RETURNING tenant_id, bucket_key, window_start, amount_minor
	`, reservationID).Scan(&tenantID, &bucketKey, &windowStart, &amountMinor)
	if err != nil {
		return fmt.Errorf("release reservation %s: %w", reservationID, err)
	}

	_, err = tx.Exec(ctx, `
		UPDATE budget_buckets
		SET reserved_minor = GREATEST(0, reserved_minor - $1),
		    updated_at = NOW()
		WHERE tenant_id = $2 AND bucket_key = $3 AND window_start = $4
	`, amountMinor, tenantID, bucketKey, windowStart)
	if err != nil {
		return fmt.Errorf("decrement budget bucket: %w", err)
	}

	return tx.Commit(ctx)
}

// BucketUsage describes live utilization of one rolling budget bucket.
type BucketUsage struct {
	TenantID      string    `json:"tenant_id"`
	BucketKey     string    `json:"bucket_key"`
	WindowStart   time.Time `json:"window_start"`
	WindowEnd     time.Time `json:"window_end"`
	LimitMinor    int64     `json:"limit_minor"`
	ReservedMinor int64     `json:"reserved_minor"`
}

// ListBuckets returns the most recent budget buckets for the Console utilization meter.
func (s *PGStore) ListBuckets(ctx context.Context, limit int) ([]BucketUsage, error) {
	if limit <= 0 {
		limit = 20
	}
	rows, err := s.pool.Query(ctx, `
		SELECT tenant_id, bucket_key, window_start, window_end, limit_minor, reserved_minor
		FROM budget_buckets ORDER BY window_start DESC LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []BucketUsage{}
	for rows.Next() {
		var b BucketUsage
		if err := rows.Scan(&b.TenantID, &b.BucketKey, &b.WindowStart, &b.WindowEnd, &b.LimitMinor, &b.ReservedMinor); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}
