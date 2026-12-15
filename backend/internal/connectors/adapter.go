package connectors

import (
	"context"
	"errors"
	"time"
)

type IdempotencyCapability struct {
	Supported        bool   `yaml:"supported" json:"supported"`
	Strategy         string `yaml:"strategy" json:"strategy"`
	Header           string `yaml:"header,omitempty" json:"header,omitempty"`
	RetentionSeconds int    `yaml:"retention_seconds,omitempty" json:"retention_seconds,omitempty"`
}

type ReconciliationCapability struct {
	Supported bool   `yaml:"supported" json:"supported"`
	Strategy  string `yaml:"strategy,omitempty" json:"strategy,omitempty"`
}

type ConcurrencyCapability struct {
	Strategy string `yaml:"strategy" json:"strategy"`
}

type CompensationCapability struct {
	Supported bool `yaml:"supported" json:"supported"`
}

type OutcomeVerificationCapability struct {
	Strategy string `yaml:"strategy" json:"strategy"`
}

type ExecutionCapabilities struct {
	Idempotency         IdempotencyCapability         `yaml:"idempotency" json:"idempotency"`
	Reconciliation      ReconciliationCapability      `yaml:"reconciliation" json:"reconciliation"`
	Concurrency         ConcurrencyCapability         `yaml:"concurrency" json:"concurrency"`
	Compensation        CompensationCapability        `yaml:"compensation" json:"compensation"`
	OutcomeVerification OutcomeVerificationCapability `yaml:"outcome_verification" json:"outcome_verification"`
}

type FetchStateRequest struct {
	TenantID   string
	SourceID   string
	ResourceID string
}

type FetchStateResponse struct {
	Version         string
	SourceUpdatedAt *time.Time
	Data            map[string]any
}

type ExecuteRequest struct {
	TenantID       string
	ExecutionID    string
	IdempotencyKey string
	ToolName       string
	Params         map[string]any
}

type ExecuteResponse struct {
	Status       string
	UpstreamRef  string
	EffectDigest string
	RawBody      []byte
}

type ReconcileResponse struct {
	Found        bool
	Status       string
	UpstreamRef  string
	EffectDigest string
}

var (
	ErrDeterministicReject   = errors.New("upstream rejected request")
	ErrPreconditionFailed    = errors.New("upstream precondition failed")
	ErrUncertainOutcome      = errors.New("upstream outcome uncertain")
	ErrCredentialUnavailable = errors.New("upstream credential unavailable")
)

type PreCommitLocker interface {
	Lock(ctx context.Context, tenantID, resourceID, expectedVersion string) (string, error)
	Unlock(ctx context.Context, tenantID, resourceID, lockedVersion string) error
}
type Compensator interface {
	Compensate(ctx context.Context, tenantID, upstreamRef, reason string) (string, error)
}

// Adapter is the 3-method Connector SDK interface for upstream systems.
type Adapter interface {
	Capabilities() ExecutionCapabilities
	FetchState(ctx context.Context, req FetchStateRequest) (FetchStateResponse, error)
	Execute(ctx context.Context, req ExecuteRequest) (ExecuteResponse, error)
	Reconcile(ctx context.Context, tenantID, idempotencyKey string) (ReconcileResponse, error)
}
