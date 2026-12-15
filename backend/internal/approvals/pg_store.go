package approvals

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

type PGStore struct {
	pool *pgxpool.Pool
}

func NewPGStore(pool *pgxpool.Pool) *PGStore {
	return &PGStore{pool: pool}
}

// ConsumeApproval enforces Segregation of Duties, records a single-use approval keyed by
// (approval_id, action_digest, session_id), and transitions the execution from
// AWAITING_APPROVAL -> RE_EVALUATING (or DENIED on rejection) atomically.
func (s *PGStore) ConsumeApproval(ctx context.Context, a Approval, disallowRequester bool) error {
	if err := ValidateSoD(a.RequesterID, a.ApproverID, disallowRequester); err != nil {
		return err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin approval tx: %w", err)
	}
	defer tx.Rollback(ctx)

	tag, err := tx.Exec(ctx, `
		INSERT INTO approvals (
			approval_id, action_digest, session_id, execution_id, tenant_id,
			approver_id, requester_id, decision, consumed_at
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
		ON CONFLICT (approval_id, action_digest, session_id) DO NOTHING
	`,
		a.Key.ApprovalID, a.Key.ActionDigest, a.Key.SessionID,
		a.ExecutionID, a.TenantID, a.ApproverID, a.RequesterID, a.Decision,
	)
	if err != nil {
		return fmt.Errorf("insert approval: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrApprovalAlreadyUsed
	}

	nextState := "RE_EVALUATING"
	if a.Decision == "REJECTED" {
		nextState = "DENIED"
	}

	execTag, err := tx.Exec(ctx, `
		UPDATE executions
		SET state = $1, approval_reason=$3, updated_at = NOW()
		WHERE execution_id = $2 AND state = 'AWAITING_APPROVAL' AND (expires_at IS NULL OR expires_at > clock_timestamp())
	`, nextState, a.ExecutionID, a.Reason)
	if err != nil {
		return fmt.Errorf("transition execution after approval: %w", err)
	}
	if execTag.RowsAffected() == 0 {
		return fmt.Errorf("execution %s is not in AWAITING_APPROVAL state", a.ExecutionID)
	}

	return tx.Commit(ctx)
}
