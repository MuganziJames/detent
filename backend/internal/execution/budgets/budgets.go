package budgets

import (
	"context"
	"errors"
	"time"
)

var ErrBudgetExceeded = errors.New("aggregate budget reservation limit exceeded")

type ReservationStatus string

const (
	StatusReserved  ReservationStatus = "RESERVED"
	StatusCommitted ReservationStatus = "COMMITTED"
	StatusReleased  ReservationStatus = "RELEASED"
)

type ReserveRequest struct {
	ReservationID string
	ExecutionID   string
	TenantID      string
	BucketKey     string
	WindowStart   time.Time
	WindowEnd     time.Time
	LimitMinor    int64
	AmountMinor   int64
}

// Reserver manages atomic PostgreSQL aggregate spend & velocity reservations.
type Reserver interface {
	Reserve(ctx context.Context, req ReserveRequest) error
	Commit(ctx context.Context, reservationID string) error
	Release(ctx context.Context, reservationID string) error
}
