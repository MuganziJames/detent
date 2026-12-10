package outbox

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

func (s *PGStore) Enqueue(ctx context.Context, job Job) error {
	if job.MaxAttempts <= 0 {
		job.MaxAttempts = 5
	}
	if job.RunAfter.IsZero() {
		job.RunAfter = time.Now().UTC()
	}
	_, err := s.pool.Exec(ctx, `
		INSERT INTO outbox_jobs (
			job_id, execution_id, tenant_id, job_type, payload_json,
			status, attempts, max_attempts, run_after
		) VALUES ($1,$2,$3,$4,$5,'PENDING',0,$6,$7)
	`, job.JobID, job.ExecutionID, job.TenantID, string(job.JobType), job.PayloadJSON, job.MaxAttempts, job.RunAfter)
	if err != nil {
		return fmt.Errorf("enqueue outbox job: %w", err)
	}
	return nil
}

// ClaimNext claims the next eligible pending or expired-lease job using FOR UPDATE SKIP LOCKED.
func (s *PGStore) ClaimNext(ctx context.Context, workerID string, leaseTTL time.Duration) (*Job, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin claim outbox tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var j Job
	var jobTypeStr, statusStr string
	err = tx.QueryRow(ctx, `
		SELECT job_id, execution_id, tenant_id, job_type, payload_json, status, attempts, max_attempts, run_after
		FROM outbox_jobs
		WHERE (status = 'PENDING' AND run_after <= NOW())
		   OR (status = 'LEASED' AND lease_until < NOW())
		ORDER BY run_after ASC
		FOR UPDATE SKIP LOCKED
		LIMIT 1
	`).Scan(&j.JobID, &j.ExecutionID, &j.TenantID, &jobTypeStr, &j.PayloadJSON, &statusStr, &j.Attempts, &j.MaxAttempts, &j.RunAfter)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("select next outbox job: %w", err)
	}

	leaseUntil := time.Now().UTC().Add(leaseTTL)
	_, err = tx.Exec(ctx, `
		UPDATE outbox_jobs
		SET status = 'LEASED',
		    lease_owner = $1,
		    lease_until = $2,
		    attempts = attempts + 1,
		    updated_at = NOW()
		WHERE job_id = $3
	`, workerID, leaseUntil, j.JobID)
	if err != nil {
		return nil, fmt.Errorf("lease outbox job: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit outbox claim: %w", err)
	}

	j.JobType = JobType(jobTypeStr)
	j.Status = StatusLeased
	j.LeaseOwner = workerID
	j.LeaseUntil = &leaseUntil
	j.Attempts++
	return &j, nil
}

func (s *PGStore) MarkCompleted(ctx context.Context, jobID string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE outbox_jobs
		SET status = 'COMPLETED', updated_at = NOW()
		WHERE job_id = $1
	`, jobID)
	return err
}

func (s *PGStore) MarkRetryOrDeadLetter(ctx context.Context, jobID string, errMsg string, nextRun time.Time) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE outbox_jobs
		SET status = CASE WHEN attempts >= max_attempts THEN 'DEAD_LETTER' ELSE 'PENDING' END,
		    last_error = $1,
		    run_after = $2,
		    lease_owner = NULL,
		    lease_until = NULL,
		    updated_at = NOW()
		WHERE job_id = $3
	`, errMsg, nextRun, jobID)
	return err
}
