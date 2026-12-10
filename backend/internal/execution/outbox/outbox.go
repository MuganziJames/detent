package outbox

import (
	"context"
	"time"
)

type JobType string

const (
	JobExecute            JobType = "EXECUTE"
	JobReconcile          JobType = "RECONCILE"
	JobCompensate         JobType = "COMPENSATE"
	JobReleaseReservation JobType = "RELEASE_RESERVATION"
)

type JobStatus string

const (
	StatusPending    JobStatus = "PENDING"
	StatusLeased     JobStatus = "LEASED"
	StatusCompleted  JobStatus = "COMPLETED"
	StatusDeadLetter JobStatus = "DEAD_LETTER"
)

type Job struct {
	JobID       string
	ExecutionID string
	TenantID    string
	JobType     JobType
	PayloadJSON []byte
	Status      JobStatus
	Attempts    int
	MaxAttempts int
	LeaseOwner  string
	LeaseUntil  *time.Time
	RunAfter    time.Time
	LastError   string
}

// Store defines the transactional outbox persistence contract (FOR UPDATE SKIP LOCKED).
type Store interface {
	Enqueue(ctx context.Context, job Job) error
	ClaimNext(ctx context.Context, workerID string, leaseTTL time.Duration) (*Job, error)
	MarkCompleted(ctx context.Context, jobID string) error
	MarkRetryOrDeadLetter(ctx context.Context, jobID string, errMsg string, nextRun time.Time) error
}
