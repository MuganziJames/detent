package coordinator

import (
	"context"
	"errors"
	"fmt"

	"github.com/detent-dev/detent/internal/execution/idempotency"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrExecutionNotFound    = errors.New("execution not found")
	ErrStateConflict        = errors.New("execution state changed concurrently")
	pgUniqueViolationCode   = "23505"
	resourceLockIndexName   = "idx_executions_active_resource_lock"
)

type ExecutionRecord struct {
	ExecutionID        string
	TenantID           string
	ExecutionContextID string
	AgentID            string
	PrincipalID        string
	ToolName           string
	ManifestVersion    string
	ResourceKey        string
	IdempotencyKey     string
	PayloadDigest      string
	AmountMinor        int64
	TokenizedInputJSON []byte
	UpstreamRef        *string
	State              State
	DecisionReceiptID  *string
	OutcomeReceiptID   *string
	LastError          *string
}

type PGStore struct {
	pool *pgxpool.Pool
}

func NewPGStore(pool *pgxpool.Pool) *PGStore {
	return &PGStore{pool: pool}
}

// CreateOrResolve implements the 5-case idempotency handler atomically in PostgreSQL.
func (s *PGStore) CreateOrResolve(ctx context.Context, rec ExecutionRecord) (idempotency.CheckResult, error) {
	if rec.State == "" {
		rec.State = StateReceived
	}

	if len(rec.TokenizedInputJSON) == 0 {
		rec.TokenizedInputJSON = []byte(`{}`)
	}

	tag, err := s.pool.Exec(ctx, `
		INSERT INTO executions (
			execution_id, tenant_id, execution_context_id, agent_id, principal_id,
			tool_name, manifest_version, resource_key, idempotency_key, payload_digest,
			amount_minor, tokenized_input_json, state
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
		ON CONFLICT (tenant_id, idempotency_key) DO NOTHING
	`,
		rec.ExecutionID, rec.TenantID, rec.ExecutionContextID, rec.AgentID, rec.PrincipalID,
		rec.ToolName, rec.ManifestVersion, rec.ResourceKey, rec.IdempotencyKey, rec.PayloadDigest,
		rec.AmountMinor, rec.TokenizedInputJSON, string(rec.State),
	)
	if err != nil {
		return idempotency.CheckResult{}, fmt.Errorf("insert execution: %w", err)
	}

	if tag.RowsAffected() == 1 {
		return idempotency.CheckResult{
			Resolution:  idempotency.ResolutionNew,
			ExecutionID: rec.ExecutionID,
			State:       string(rec.State),
		}, nil
	}

	// Conflict on (tenant_id, idempotency_key): inspect persisted payload_digest and state.
	var existingID, existingDigest, existingState string
	err = s.pool.QueryRow(ctx, `
		SELECT execution_id, payload_digest, state
		FROM executions
		WHERE tenant_id = $1 AND idempotency_key = $2
	`, rec.TenantID, rec.IdempotencyKey).Scan(&existingID, &existingDigest, &existingState)
	if err != nil {
		return idempotency.CheckResult{}, fmt.Errorf("lookup existing execution: %w", err)
	}

	if existingDigest != rec.PayloadDigest {
		return idempotency.CheckResult{
			Resolution:  idempotency.ResolutionPayloadConflict,
			ExecutionID: existingID,
			State:       existingState,
		}, idempotency.ErrPayloadConflict
	}

	if State(existingState).IsTerminal() {
		return idempotency.CheckResult{
			Resolution:  idempotency.ResolutionCompletedHit,
			ExecutionID: existingID,
			State:       existingState,
		}, nil
	}

	return idempotency.CheckResult{
		Resolution:  idempotency.ResolutionInProgressHit,
		ExecutionID: existingID,
		State:       existingState,
	}, nil
}

// Transition enforces strict monotonicity and PostgreSQL's unique partial-index resource lock.
func (s *PGStore) Transition(ctx context.Context, executionID string, from, to State, errMsg string) error {
	if err := CanTransition(from, to); err != nil {
		return err
	}

	var errPtr *string
	if errMsg != "" {
		errPtr = &errMsg
	}

	tag, err := s.pool.Exec(ctx, `
		UPDATE executions
		SET state = $1,
		    last_error = COALESCE($2, last_error),
		    updated_at = NOW()
		WHERE execution_id = $3 AND state = $4
	`, string(to), errPtr, executionID, string(from))
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == pgUniqueViolationCode && pgErr.ConstraintName == resourceLockIndexName {
			return idempotency.ErrResourceInFlight
		}
		return fmt.Errorf("transition %s -> %s: %w", from, to, err)
	}

	if tag.RowsAffected() == 0 {
		return ErrStateConflict
	}
	return nil
}

func (s *PGStore) SetUpstreamRef(ctx context.Context, executionID, upstreamRef string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE executions SET upstream_ref = $1, updated_at = NOW()
		WHERE execution_id = $2
	`, upstreamRef, executionID)
	return err
}

func (s *PGStore) Get(ctx context.Context, executionID string) (*ExecutionRecord, error) {
	var r ExecutionRecord
	var stateStr string
	err := s.pool.QueryRow(ctx, `
		SELECT execution_id, tenant_id, execution_context_id, agent_id, principal_id,
		       tool_name, manifest_version, resource_key, idempotency_key, payload_digest,
		       amount_minor, tokenized_input_json, upstream_ref, state, decision_receipt_id, outcome_receipt_id, last_error
		FROM executions
		WHERE execution_id = $1
	`, executionID).Scan(
		&r.ExecutionID, &r.TenantID, &r.ExecutionContextID, &r.AgentID, &r.PrincipalID,
		&r.ToolName, &r.ManifestVersion, &r.ResourceKey, &r.IdempotencyKey, &r.PayloadDigest,
		&r.AmountMinor, &r.TokenizedInputJSON, &r.UpstreamRef, &stateStr, &r.DecisionReceiptID, &r.OutcomeReceiptID, &r.LastError,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrExecutionNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("get execution: %w", err)
	}
	r.State = State(stateStr)
	return &r, nil
}

// List returns the most recent executions ordered newest-first from PostgreSQL.
func (s *PGStore) List(ctx context.Context, limit int) ([]ExecutionRecord, error) {
	if limit <= 0 {
		limit = 50
	}
	rows, err := s.pool.Query(ctx, `
		SELECT execution_id, tenant_id, execution_context_id, agent_id, principal_id,
		       tool_name, manifest_version, resource_key, idempotency_key, payload_digest,
		       amount_minor, tokenized_input_json, upstream_ref, state, decision_receipt_id, outcome_receipt_id, last_error
		FROM executions
		ORDER BY created_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, fmt.Errorf("list executions: %w", err)
	}
	defer rows.Close()

	var out []ExecutionRecord
	for rows.Next() {
		var r ExecutionRecord
		var stateStr string
		if err := rows.Scan(
			&r.ExecutionID, &r.TenantID, &r.ExecutionContextID, &r.AgentID, &r.PrincipalID,
			&r.ToolName, &r.ManifestVersion, &r.ResourceKey, &r.IdempotencyKey, &r.PayloadDigest,
			&r.AmountMinor, &r.TokenizedInputJSON, &r.UpstreamRef, &stateStr, &r.DecisionReceiptID, &r.OutcomeReceiptID, &r.LastError,
		); err != nil {
			return nil, fmt.Errorf("scan execution: %w", err)
		}
		r.State = State(stateStr)
		out = append(out, r)
	}
	return out, rows.Err()
}
