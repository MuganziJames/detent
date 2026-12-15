package approvals

import (
	"errors"
	"time"
)

var (
	ErrSelfApprovalNotAllowed = errors.New("segregation of duties violation: requester cannot approve own action")
	ErrApprovalAlreadyUsed    = errors.New("approval has already been consumed")
)

// ApprovalKey uniquely identifies a single-use human approval.
type ApprovalKey struct {
	ApprovalID   string `json:"approval_id"`
	ActionDigest string `json:"action_digest"`
	SessionID    string `json:"session_id"`
}

type Approval struct {
	Reason      string      `json:"reason,omitempty"`
	Key         ApprovalKey `json:"key"`
	ExecutionID string      `json:"execution_id"`
	TenantID    string      `json:"tenant_id"`
	ApproverID  string      `json:"approver_id"`
	RequesterID string      `json:"requester_id"`
	Decision    string      `json:"decision"`
	ConsumedAt  *time.Time  `json:"consumed_at,omitempty"`
	CreatedAt   time.Time   `json:"created_at"`
}

// ValidateSoD enforces Segregation of Duties when disallowRequester is true.
func ValidateSoD(requesterID, approverID string, disallowRequester bool) error {
	if disallowRequester && requesterID != "" && requesterID == approverID {
		return ErrSelfApprovalNotAllowed
	}
	return nil
}
