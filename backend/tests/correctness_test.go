package tests

import (
	"crypto/ed25519"
	"crypto/rand"
	"errors"
	"testing"
	"time"

	"github.com/detent-dev/detent/internal/approvals"
	"github.com/detent-dev/detent/internal/execution/coordinator"
	"github.com/detent-dev/detent/internal/proofs"
	"github.com/detent-dev/detent/internal/state/snapshots"
)

func TestSnapshotFreshnessAndSkew(t *testing.T) {
	now := time.Now().UTC()

	stale := &snapshots.StateSnapshot{
		SnapshotID: "snap_1",
		TenantID:   "ten_1",
		CapturedAt: now,
		MaxSkew:    5 * time.Second,
		Versions: []snapshots.SourceVersion{
			{
				SourceID:         "erp_invoices",
				Version:          "v8821",
				ObservedAt:       now.Add(-45 * time.Second),
				MaxAge:           30 * time.Second,
				ConsistencyLevel: snapshots.ConsistencyFenced,
			},
		},
	}
	if err := stale.Validate(now); !errors.Is(err, snapshots.ErrStaleState) {
		t.Fatalf("expected ErrStaleState, got %v", err)
	}

	skewed := &snapshots.StateSnapshot{
		SnapshotID: "snap_2",
		TenantID:   "ten_1",
		CapturedAt: now,
		MaxSkew:    5 * time.Second,
		Versions: []snapshots.SourceVersion{
			{SourceID: "erp_invoices", Version: "v1", ObservedAt: now.Add(-1 * time.Second), MaxAge: 30 * time.Second, ConsistencyLevel: snapshots.ConsistencyFenced},
			{SourceID: "crm_accounts", Version: "v2", ObservedAt: now.Add(-10 * time.Second), MaxAge: 60 * time.Second, ConsistencyLevel: snapshots.ConsistencyObserved},
		},
	}
	if err := skewed.Validate(now); !errors.Is(err, snapshots.ErrSourceSkew) {
		t.Fatalf("expected ErrSourceSkew, got %v", err)
	}
}

func TestMonotonicExecutionTransitions(t *testing.T) {
	if err := coordinator.CanTransition(coordinator.StateAwaitingApproval, coordinator.StateExecuting); err == nil {
		t.Fatal("expected AWAITING_APPROVAL -> EXECUTING to be rejected (must pass through RE_EVALUATING)")
	}
	if err := coordinator.CanTransition(coordinator.StateAwaitingApproval, coordinator.StateReEvaluating); err != nil {
		t.Fatalf("expected AWAITING_APPROVAL -> RE_EVALUATING to succeed, got %v", err)
	}
	if err := coordinator.CanTransition(coordinator.StateCommitted, coordinator.StateExecuting); err == nil {
		t.Fatal("expected terminal state COMMITTED to reject further transitions")
	}
}

func TestSegregationOfDuties(t *testing.T) {
	if err := approvals.ValidateSoD("user_1", "user_1", true); !errors.Is(err, approvals.ErrSelfApprovalNotAllowed) {
		t.Fatalf("expected ErrSelfApprovalNotAllowed, got %v", err)
	}
	if err := approvals.ValidateSoD("user_1", "user_2", true); err != nil {
		t.Fatalf("expected distinct approver to pass, got %v", err)
	}
}

func TestReceiptTamperDetectionLayer1(t *testing.T) {
	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("keygen failed: %v", err)
	}

	canonical := []byte(`{"decisionId":"dec_01","verdict":"ALLOW"}`)
	receipt := proofs.SignCanonicalBytes("dec_01", "DECISION", "detent-gate-1", canonical, priv)

	if err := proofs.VerifyLayer1(receipt, pub); err != nil {
		t.Fatalf("expected valid receipt to verify, got %v", err)
	}

	tampered := receipt
	tampered.CanonicalJSON = []byte(`{"decisionId":"dec_01","verdict":"DENY!"}`)
	if err := proofs.VerifyLayer1(tampered, pub); !errors.Is(err, proofs.ErrInvalidSignature) {
		t.Fatalf("expected ErrInvalidSignature on 1-byte tamper, got %v", err)
	}
}
