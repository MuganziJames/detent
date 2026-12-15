package reference

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/detent-dev/detent/internal/connectors"
	"github.com/detent-dev/detent/internal/proofs"
)

var (
	ErrETagMismatch        = connectors.ErrPreconditionFailed
	ErrUpstreamTimeout     = connectors.ErrUncertainOutcome
	ErrDeterministicReject = connectors.ErrDeterministicReject
	ErrInvoiceNotFound     = errors.New("erp invoice not found")
)

type ERPInvoice struct {
	InvoiceID           string
	Status              string
	OpenDispute         bool
	VerifiedVendorHMAC  string
	PayableBalanceMinor int64
	ETag                string
	UpdatedAt           time.Time
}

type CRMAccount struct {
	AccountID  string
	PayoutHold bool
	UpdatedAt  time.Time
}

type PayoutRecord struct {
	IdempotencyKey string
	UpstreamRef    string
	AmountMinor    int64
	Status         string
}

// Adapter is a thread-safe reference cross-system adapter implementing FetchState, Execute,
// Reconcile, and ETag-fenced ERP pre-commit reservations for local dev and failure-injection tests.
type Adapter struct {
	mu               sync.Mutex
	invoices         map[string]*ERPInvoice
	crmAccounts      map[string]*CRMAccount
	payoutsByIdemKey map[string]*PayoutRecord

	// Failure-injection toggles for mandatory correctness scenarios.
	SimulateTimeoutAfterCommit bool
	SimulateDeterministic422   bool
	SimulateCompensationFail   bool
}

func NewAdapter(hmacSecret []byte) *Adapter {
	now := time.Now().UTC()
	vendorHMAC := proofs.KeyedHMAC(hmacSecret, "vendor_acme_01")
	return &Adapter{
		invoices: map[string]*ERPInvoice{
			"inv_1001": {
				InvoiceID:           "inv_1001",
				Status:              "approved",
				OpenDispute:         false,
				VerifiedVendorHMAC:  vendorHMAC,
				PayableBalanceMinor: 250000,
				ETag:                "etag_v1",
				UpdatedAt:           now,
			},
			"inv_2002": {
				InvoiceID:           "inv_2002",
				Status:              "approved",
				OpenDispute:         false,
				VerifiedVendorHMAC:  vendorHMAC,
				PayableBalanceMinor: 250000,
				ETag:                "etag_v1",
				UpdatedAt:           now,
			},
		},
		crmAccounts: map[string]*CRMAccount{
			"acct_acme_01": {
				AccountID:  "acct_acme_01",
				PayoutHold: false,
				UpdatedAt:  now,
			},
		},
		payoutsByIdemKey: make(map[string]*PayoutRecord),
	}
}

func (a *Adapter) Capabilities() connectors.ExecutionCapabilities {
	return connectors.ExecutionCapabilities{
		Idempotency: connectors.IdempotencyCapability{
			Supported:        true,
			Strategy:         "provider_key",
			Header:           "Idempotency-Key",
			RetentionSeconds: 86400,
		},
		Reconciliation: connectors.ReconciliationCapability{
			Supported: true,
			Strategy:  "lookup_by_idempotency_key",
		},
		Concurrency:         connectors.ConcurrencyCapability{Strategy: "detent_serialized"},
		Compensation:        connectors.CompensationCapability{Supported: false},
		OutcomeVerification: connectors.OutcomeVerificationCapability{Strategy: "provider_resource_lookup"},
	}
}

func (a *Adapter) FetchState(_ context.Context, req connectors.FetchStateRequest) (connectors.FetchStateResponse, error) {
	a.mu.Lock()
	defer a.mu.Unlock()

	switch req.SourceID {
	case "erp_invoices":
		inv, ok := a.invoices[req.ResourceID]
		if !ok {
			return connectors.FetchStateResponse{}, ErrInvoiceNotFound
		}
		ts := inv.UpdatedAt
		return connectors.FetchStateResponse{
			Version:         inv.ETag,
			SourceUpdatedAt: &ts,
			Data: map[string]any{
				"status":                inv.Status,
				"open_dispute":          inv.OpenDispute,
				"verified_vendor_hmac":  inv.VerifiedVendorHMAC,
				"payable_balance_minor": inv.PayableBalanceMinor,
			},
		}, nil
	case "crm_accounts":
		acct, ok := a.crmAccounts[req.ResourceID]
		if !ok {
			acct = a.crmAccounts["acct_acme_01"]
		}
		ts := acct.UpdatedAt
		return connectors.FetchStateResponse{
			Version:         "crm_v1",
			SourceUpdatedAt: &ts,
			Data: map[string]any{
				"payout_hold": acct.PayoutHold,
			},
		}, nil
	default:
		return connectors.FetchStateResponse{}, fmt.Errorf("unknown source %s", req.SourceID)
	}
}

func (a *Adapter) Lock(_ context.Context, _ string, resource, version string) (string, error) {
	return a.LockInvoiceConditional(resource, version)
}
func (a *Adapter) Unlock(_ context.Context, _ string, resource, _ string) error {
	a.UnlockInvoice(resource)
	return nil
}

// LockInvoiceConditional simulates an atomic ETag/If-Match ERP pre-commit reservation
// (approved -> payout_locked). Fails with ErrETagMismatch if external ERP state mutated.
func (a *Adapter) LockInvoiceConditional(invoiceID, expectedETag string) (string, error) {
	a.mu.Lock()
	defer a.mu.Unlock()

	inv, ok := a.invoices[invoiceID]
	if !ok {
		return "", ErrInvoiceNotFound
	}
	if inv.ETag != expectedETag || inv.Status != "approved" {
		return "", ErrETagMismatch
	}
	inv.Status = "payout_locked"
	inv.ETag = expectedETag + "_locked"
	inv.UpdatedAt = time.Now().UTC()
	return inv.ETag, nil
}

// UnlockInvoice releases a locked invoice strictly on deterministic upstream rejections.
func (a *Adapter) UnlockInvoice(invoiceID string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if inv, ok := a.invoices[invoiceID]; ok && inv.Status == "payout_locked" {
		inv.Status = "approved"
		inv.ETag = inv.ETag + "_unlocked"
		inv.UpdatedAt = time.Now().UTC()
	}
}

// MutateInvoiceExternally simulates an external ERP change outside Detent (for Scenario 3).
func (a *Adapter) MutateInvoiceExternally(invoiceID, newStatus, newETag string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if inv, ok := a.invoices[invoiceID]; ok {
		inv.Status = newStatus
		inv.ETag = newETag
		inv.UpdatedAt = time.Now().UTC()
	}
}

func (a *Adapter) Execute(_ context.Context, req connectors.ExecuteRequest) (connectors.ExecuteResponse, error) {
	a.mu.Lock()
	defer a.mu.Unlock()

	if a.SimulateDeterministic422 {
		return connectors.ExecuteResponse{}, ErrDeterministicReject
	}

	// Idempotent upstream check.
	if existing, ok := a.payoutsByIdemKey[req.IdempotencyKey]; ok {
		return connectors.ExecuteResponse{
			Status:       existing.Status,
			UpstreamRef:  existing.UpstreamRef,
			EffectDigest: proofs.SHA256Hex([]byte(existing.UpstreamRef)),
		}, nil
	}

	var amount int64
	if v, ok := req.Params["amount_minor"].(int64); ok {
		amount = v
	} else if f, ok := req.Params["amount_minor"].(float64); ok {
		amount = int64(f)
	}

	ref := fmt.Sprintf("pay_%s", req.ExecutionID)
	a.payoutsByIdemKey[req.IdempotencyKey] = &PayoutRecord{
		IdempotencyKey: req.IdempotencyKey,
		UpstreamRef:    ref,
		AmountMinor:    amount,
		Status:         "executed",
	}

	// Scenario 6: Upstream actually executed the payout, then the HTTP response timed out.
	if a.SimulateTimeoutAfterCommit {
		return connectors.ExecuteResponse{}, ErrUpstreamTimeout
	}

	return connectors.ExecuteResponse{
		Status:       "executed",
		UpstreamRef:  ref,
		EffectDigest: proofs.SHA256Hex([]byte(ref)),
	}, nil
}

func (a *Adapter) Reconcile(_ context.Context, _ string, idempotencyKey string) (connectors.ReconcileResponse, error) {
	a.mu.Lock()
	defer a.mu.Unlock()

	rec, ok := a.payoutsByIdemKey[idempotencyKey]
	if !ok {
		return connectors.ReconcileResponse{Found: false}, nil
	}
	return connectors.ReconcileResponse{
		Found:        true,
		Status:       rec.Status,
		UpstreamRef:  rec.UpstreamRef,
		EffectDigest: proofs.SHA256Hex([]byte(rec.UpstreamRef)),
	}, nil
}

// Compensate runs the inverse operation for a compensatable upstream record.
func (a *Adapter) Compensate(_ context.Context, _ string, upstreamRef string, _ string) (string, error) {
	a.mu.Lock()
	defer a.mu.Unlock()

	if a.SimulateCompensationFail {
		return "", errors.New("upstream compensation endpoint failed")
	}
	for _, rec := range a.payoutsByIdemKey {
		if rec.UpstreamRef == upstreamRef {
			rec.Status = "compensated"
			return "comp_" + upstreamRef, nil
		}
	}
	return "comp_" + upstreamRef, nil
}

// SetInvoice registers or replaces a mock ERP invoice for tests and local load testing.
func (a *Adapter) SetInvoice(inv *ERPInvoice) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.invoices[inv.InvoiceID] = inv
}
