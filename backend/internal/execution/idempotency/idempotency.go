package idempotency

import "errors"

var (
	ErrPayloadConflict  = errors.New("idempotency key reused with different payload digest")
	ErrResourceInFlight = errors.New("another execution for this resource_key is already in flight")
)

type Resolution string

const (
	ResolutionNew            Resolution = "NEW"
	ResolutionCompletedHit   Resolution = "COMPLETED_HIT"
	ResolutionInProgressHit  Resolution = "IN_PROGRESS_HIT"
	ResolutionPayloadConflict Resolution = "PAYLOAD_CONFLICT"
	ResolutionResourceLocked Resolution = "RESOURCE_LOCKED"
)

type CheckResult struct {
	Resolution  Resolution
	ExecutionID string
	State       string
}
