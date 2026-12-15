package tests

import (
	"crypto/ed25519"
	"crypto/rand"
	"errors"
	"path/filepath"
	"testing"
	"time"

	"github.com/detent-dev/detent/internal/connectors"
	"github.com/detent-dev/detent/internal/policy"
	"github.com/detent-dev/detent/internal/proofs"
	"github.com/detent-dev/detent/internal/state/snapshots"
)

func TestManifestAndCELPolicyEvaluation(t *testing.T) {
	manifestPath := filepath.Join("..", "manifests", "payouts-disburse.yaml")
	m, err := connectors.LoadManifestFile(manifestPath)
	if err != nil {
		t.Fatalf("LoadManifestFile failed: %v", err)
	}
	if m.Tool != "payouts.disburse_invoice" || m.PreCommitReservation == nil {
		t.Fatalf("unexpected manifest parsed: %+v", m)
	}

	policyPath := filepath.Join("..", "manifests", "payout-control.yaml")
	pol, err := policy.LoadPolicyFile(policyPath)
	if err != nil {
		t.Fatalf("LoadPolicyFile failed: %v", err)
	}

	eng, err := policy.NewEngine(*pol)
	if err != nil {
		t.Fatalf("NewEngine failed: %v", err)
	}

	hmacKey := []byte("test-hmac-secret")
	vendorHMAC := proofs.KeyedHMAC(hmacKey, "vendor_acme_01")

	baseState := map[string]any{
		"erp_invoices": map[string]any{
			"status":                "approved",
			"open_dispute":          false,
			"verified_vendor_hmac":  vendorHMAC,
			"payable_balance_minor": int64(250000),
		},
		"crm_accounts": map[string]any{
			"payout_hold": false,
		},
	}

	// Case 1: Under $500 autonomous ceiling -> ALLOW
	allowRes, err := eng.Evaluate(policy.EvalInput{
		Input:   map[string]any{"recipient_hmac": vendorHMAC, "amount_minor": int64(40000)},
		State:   baseState,
		Budgets: map[string]any{"vendor_30d_reserved_minor": int64(100000)},
	})
	if err != nil || allowRes.Verdict != policy.VerdictAllow {
		t.Fatalf("expected ALLOW, got verdict=%s err=%v reasons=%v", allowRes.Verdict, err, allowRes.ReasonCodes)
	}

	// Case 2: Over $500 autonomous ceiling -> ESCALATE with SoD
	escRes, err := eng.Evaluate(policy.EvalInput{
		Input:   map[string]any{"recipient_hmac": vendorHMAC, "amount_minor": int64(120000)},
		State:   baseState,
		Budgets: map[string]any{"vendor_30d_reserved_minor": int64(100000)},
	})
	if err != nil || escRes.Verdict != policy.VerdictEscalate || !escRes.DisallowRequester {
		t.Fatalf("expected ESCALATE + DisallowRequester, got %+v err=%v", escRes, err)
	}

	// Case 3: Wrong recipient_hmac -> DENY
	denyRes, err := eng.Evaluate(policy.EvalInput{
		Input:   map[string]any{"recipient_hmac": "wrong_hmac", "amount_minor": int64(40000)},
		State:   baseState,
		Budgets: map[string]any{"vendor_30d_reserved_minor": int64(100000)},
	})
	if err != nil || denyRes.Verdict != policy.VerdictDeny {
		t.Fatalf("expected DENY, got %+v err=%v", denyRes, err)
	}

	// Case 4: Shadow mode converts DENY into OBSERVE while recording ShadowVerdict
	shadowPol := *pol
	shadowPol.Mode = policy.ModeShadow
	shadowEng, err := policy.NewEngine(shadowPol)
	if err != nil {
		t.Fatalf("shadow NewEngine failed: %v", err)
	}
	shadowRes, err := shadowEng.Evaluate(policy.EvalInput{
		Input:   map[string]any{"recipient_hmac": "wrong_hmac", "amount_minor": int64(40000)},
		State:   baseState,
		Budgets: map[string]any{"vendor_30d_reserved_minor": int64(100000)},
	})
	if err != nil || shadowRes.Verdict != policy.VerdictObserve || shadowRes.ShadowVerdict != policy.VerdictDeny {
		t.Fatalf("expected OBSERVE with ShadowVerdict=DENY, got %+v err=%v", shadowRes, err)
	}
}

func TestSnapshotRejectsConsistencyDowngrade(t *testing.T) {
	now := time.Now().UTC()
	reqs := []snapshots.Requirement{
		{SourceID: "erp_invoices", MaxAge: 30 * time.Second, RequiredConsistency: snapshots.ConsistencyFenced},
	}
	versions := []snapshots.SourceVersion{
		{SourceID: "erp_invoices", Version: "v1", ObservedAt: now, ConsistencyLevel: snapshots.ConsistencyObserved},
	}
	_, err := snapshots.Build("snap_1", "ten_1", now, 5*time.Second, reqs, versions)
	if !errors.Is(err, snapshots.ErrConsistencyBelow) {
		t.Fatalf("expected ErrConsistencyBelow, got %v", err)
	}
}

func TestPairedReceiptsAndTwoLayerOfflineVerification(t *testing.T) {
	gatePub, gatePriv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("gate keygen: %v", err)
	}
	execPub, execPriv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("exec keygen: %v", err)
	}

	policyPath := filepath.Join("..", "manifests", "payout-control.yaml")
	pol, err := policy.LoadPolicyFile(policyPath)
	if err != nil {
		t.Fatalf("LoadPolicyFile: %v", err)
	}

	now := time.Now().UTC()
	vendorHMAC := proofs.KeyedHMAC([]byte("secret"), "vendor_acme_01")
	tokenizedInput := map[string]any{
		"recipient_hmac": vendorHMAC,
		"amount_minor":   int64(40000),
	}
	budgets := map[string]any{"vendor_30d_reserved_minor": int64(100000)}

	snap, err := snapshots.Build(
		"snap_01",
		"ten_1",
		now,
		5*time.Second,
		[]snapshots.Requirement{
			{SourceID: "erp_invoices", MaxAge: 30 * time.Second, RequiredConsistency: snapshots.ConsistencyFenced},
			{SourceID: "crm_accounts", MaxAge: 60 * time.Second, RequiredConsistency: snapshots.ConsistencyObserved},
		},
		[]snapshots.SourceVersion{
			{
				SourceID:         "erp_invoices",
				Version:          "v8821",
				ObservedAt:       now.Add(-200 * time.Millisecond),
				ConsistencyLevel: snapshots.ConsistencyFenced,
				Data: map[string]any{
					"status":                "approved",
					"open_dispute":          false,
					"verified_vendor_hmac":  vendorHMAC,
					"payable_balance_minor": int64(250000),
				},
			},
			{
				SourceID:         "crm_accounts",
				Version:          "v4102",
				ObservedAt:       now.Add(-150 * time.Millisecond),
				ConsistencyLevel: snapshots.ConsistencyObserved,
				Data: map[string]any{
					"payout_hold": false,
				},
			},
		},
	)
	if err != nil {
		t.Fatalf("snapshots.Build: %v", err)
	}

	inputJCS, err := proofs.CanonicalizeJCS(tokenizedInput)
	if err != nil {
		t.Fatalf("CanonicalizeJCS: %v", err)
	}

	decReceipt := proofs.DecisionReceipt{
		SchemaVersion: "0.1.0",
		DecisionID:    "dec_01JFD9A4C2",
		DecisionType:  "preActionAuthorization",
		DecidedAt:     now.Format(time.RFC3339Nano),
		DecisionMaker: proofs.ActorRef{ID: "detent-gate-prod-1"},
		Agent:         proofs.ActorRef{ID: "ap_payout_agent"},
		Principal:     proofs.ActorRef{ID: "acct_hmac_7e2b91"},
		ProposedAction: proofs.ProposedAction{
			ActionType:       "payouts.disburse_invoice",
			Method:           "write",
			ParametersDigest: proofs.Digest{SHA256: proofs.SHA256Hex(inputJCS)},
		},
		PolicyBoundary: proofs.PolicyBoundary{
			PolicyEngine: "detent/cel",
			PolicyID:     pol.PolicyID,
			DecisionPath: "payouts/disburse_invoice/bounded_autonomy",
			PolicyDigest: proofs.Digest{SHA256: proofs.ComputePolicyDigest(*pol)},
		},
		EvidenceRefs: []proofs.EvidenceRef{
			{Relation: "state:erp_invoices:v1", Consistency: "FENCED", Digest: proofs.Digest{SHA256: snap.StateDigest}},
		},
		Decision: proofs.DecisionOutcome{
			Verdict:     policy.VerdictAllow,
			ReasonCodes: []string{"policy_passed"},
		},
		Privacy: proofs.PrivacyNotice{
			RawInputsIncluded: false,
			RedactionProfile:  "detent-fin-hmac-v1",
		},
		Validity: proofs.ValidityWindow{
			Audience:  []string{"detent-executor-prod-1"},
			Nonce:     "dec_01JFD9A4C2",
			ExpiresAt: now.Add(5 * time.Minute).Format(time.RFC3339Nano),
		},
	}

	signedDecision, err := proofs.SignDecisionReceipt(decReceipt, gatePriv)
	if err != nil {
		t.Fatalf("SignDecisionReceipt: %v", err)
	}

	outReceipt := proofs.OutcomeReceipt{
		SchemaVersion: "0.1.0",
		OutcomeID:     "out_01JFD9A4C2",
		RecordedAt:    now.Add(50 * time.Millisecond).Format(time.RFC3339Nano),
		Executor:      proofs.ActorRef{ID: "detent-executor-prod-1"},
		DecisionRef:   proofs.Digest{SHA256: signedDecision.ContentSHA256},
		Status:        "executed",
		UpstreamRef:   "pay_99102",
		EffectDigest:  proofs.Digest{SHA256: proofs.SHA256Hex([]byte(`{"status":"executed"}`))},
	}

	signedOutcome, err := proofs.SignOutcomeReceipt(outReceipt, execPriv)
	if err != nil {
		t.Fatalf("SignOutcomeReceipt: %v", err)
	}

	// Layer 1 verification with separated keys must pass.
	if err := proofs.VerifyPairLayer1(signedDecision, signedOutcome, gatePub, execPub); err != nil {
		t.Fatalf("VerifyPairLayer1 failed: %v", err)
	}

	// Reusing the same key for gate & executor must fail.
	if err := proofs.VerifyPairLayer1(signedDecision, signedOutcome, gatePub, gatePub); !errors.Is(err, proofs.ErrSameKeyViolation) {
		t.Fatalf("expected ErrSameKeyViolation, got %v", err)
	}

	// Layer 2 offline replay verification must pass.
	bundle := proofs.EvidenceBundle{
		TokenizedInput: tokenizedInput,
		Budgets:        budgets,
		Snapshot:       *snap,
		Policy:         *pol,
	}
	if err := proofs.VerifyLayer2(signedDecision, bundle, now); err != nil {
		t.Fatalf("VerifyLayer2 failed: %v", err)
	}
}
