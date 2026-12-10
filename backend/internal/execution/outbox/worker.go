package outbox

import (
	"context"
	"log"
	"time"
)

// Handler processes a single claimed outbox job.
type Handler func(ctx context.Context, job *Job) error

// Worker polls the transactional outbox using FOR UPDATE SKIP LOCKED with durable leases.
type Worker struct {
	store        Store
	workerID     string
	leaseTTL     time.Duration
	pollInterval time.Duration
	handler      Handler
}

func NewWorker(store Store, workerID string, leaseTTL, pollInterval time.Duration, handler Handler) *Worker {
	if leaseTTL <= 0 {
		leaseTTL = 30 * time.Second
	}
	if pollInterval <= 0 {
		pollInterval = 250 * time.Millisecond
	}
	return &Worker{
		store:        store,
		workerID:     workerID,
		leaseTTL:     leaseTTL,
		pollInterval: pollInterval,
		handler:      handler,
	}
}

// RunOnce claims and executes at most one pending or expired-lease job.
func (w *Worker) RunOnce(ctx context.Context) (bool, error) {
	job, err := w.store.ClaimNext(ctx, w.workerID, w.leaseTTL)
	if err != nil || job == nil {
		return false, err
	}

	if err := w.handler(ctx, job); err != nil {
		backoff := time.Duration(job.Attempts) * 2 * time.Second
		if markErr := w.store.MarkRetryOrDeadLetter(ctx, job.JobID, err.Error(), time.Now().UTC().Add(backoff)); markErr != nil {
			return true, markErr
		}
		return true, err
	}

	if err := w.store.MarkCompleted(ctx, job.JobID); err != nil {
		return true, err
	}
	return true, nil
}

// Start runs the background polling loop until ctx is canceled.
func (w *Worker) Start(ctx context.Context) {
	ticker := time.NewTicker(w.pollInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if _, err := w.RunOnce(ctx); err != nil && ctx.Err() == nil {
				log.Printf("outbox worker %s error: %v", w.workerID, err)
			}
		}
	}
}
