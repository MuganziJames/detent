package proofs

import (
	"bytes"
	"crypto/ed25519"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/detent-dev/detent/internal/policy"
	"github.com/detent-dev/detent/internal/state/snapshots"
)

var (
	ErrDecisionRefMismatch = errors.New("outcome receipt decisionRef does not match decision receipt digest")
	ErrEvidenceMismatch    = errors.New("layer 2 evidence digest mismatch")
	ErrVerdictReplayDiff   = errors.New("layer 2 policy replay produced different verdict")
)

type ActorRef struct {
	ID string `json:"id"`
}

type ProposedAction struct {
	ActionType       string `json:"actionType"`
	Method           string `json:"method"`
	ParametersDigest Digest `json:"parametersDigest"`
}

type NamedDigest struct {
	Name   string `json:"name"`
	Digest Digest `json:"digest"`
}

type PolicyBoundary struct {
	PolicyEngine string `json:"policyEngine"`
	PolicyID     string `json:"policyId"`
	DecisionPath string `json:"decisionPath"`
	PolicyDigest Digest `json:"policyDigest"`
}

type EvidenceRef struct {
	Relation    string                     `json:"relation"`
	Consistency snapshots.ConsistencyLevel `json:"consistency"`
	Digest      Digest                     `json:"digest"`
}

type DecisionOutcome struct {
	Verdict     policy.Verdict `json:"verdict"`
	ReasonCodes []string       `json:"reasonCodes"`
}

type PrivacyNotice struct {
	RawInputsIncluded bool   `json:"rawInputsIncluded"`
	RedactionProfile  string `json:"redactionProfile"`
}

type ValidityWindow struct {
	Audience  []string `json:"audience"`
	Nonce     string   `json:"nonce"`
	ExpiresAt string   `json:"expiresAt"`
}

// DecisionReceipt is the pre-action authorization record signed by the Gate key.
type DecisionReceipt struct {
	SchemaVersion  string          `json:"schemaVersion"`
	DecisionID     string          `json:"decisionId"`
	DecisionType   string          `json:"decisionType"`
	DecidedAt      string          `json:"decidedAt"`
	DecisionMaker  ActorRef        `json:"decisionMaker"`
	Agent          ActorRef        `json:"agent"`
	Principal      ActorRef        `json:"principal"`
	ProposedAction ProposedAction  `json:"proposedAction"`
	InputSnapshot  []NamedDigest   `json:"inputSnapshot"`
	PolicyBoundary PolicyBoundary  `json:"policyBoundary"`
	EvidenceRefs   []EvidenceRef   `json:"evidenceRefs"`
	Decision       DecisionOutcome `json:"decision"`
	Privacy        PrivacyNotice   `json:"privacy"`
	Validity       ValidityWindow  `json:"validity"`
}

// OutcomeReceipt is the post-action record signed by a separate Executor Ed25519 key.
type OutcomeReceipt struct {
	SchemaVersion string   `json:"schemaVersion"`
	OutcomeID     string   `json:"outcomeId"`
	RecordedAt    string   `json:"recordedAt"`
	Executor      ActorRef `json:"executor"`
	DecisionRef   Digest   `json:"decisionRef"`
	Status        string   `json:"status"`
	UpstreamRef   string   `json:"upstreamRef,omitempty"`
	EffectDigest  Digest   `json:"effectDigest"`
}

func SignDecisionReceipt(r DecisionReceipt, gatePriv ed25519.PrivateKey) (SignedReceipt, error) {
	canonical, err := CanonicalizeJCS(r)
	if err != nil {
		return SignedReceipt{}, err
	}
	return SignCanonicalBytes(r.DecisionID, "DECISION", r.DecisionMaker.ID, canonical, gatePriv), nil
}

func SignOutcomeReceipt(r OutcomeReceipt, execPriv ed25519.PrivateKey) (SignedReceipt, error) {
	canonical, err := CanonicalizeJCS(r)
	if err != nil {
		return SignedReceipt{}, err
	}
	return SignCanonicalBytes(r.OutcomeID, "OUTCOME", r.Executor.ID, canonical, execPriv), nil
}

// VerifyPairLayer1 validates both Ed25519 signatures, key separation (gate != executor),
// and cryptographic binding of OutcomeReceipt.decisionRef to the DecisionReceipt content root.
func VerifyPairLayer1(
	decision SignedReceipt,
	outcome SignedReceipt,
	gatePub ed25519.PublicKey,
	execPub ed25519.PublicKey,
) error {
	if bytes.Equal(gatePub, execPub) || decision.SignerID == outcome.SignerID {
		return ErrSameKeyViolation
	}
	if err := VerifyLayer1(decision, gatePub); err != nil {
		return fmt.Errorf("decision receipt layer 1: %w", err)
	}
	if err := VerifyLayer1(outcome, execPub); err != nil {
		return fmt.Errorf("outcome receipt layer 1: %w", err)
	}

	var outBody OutcomeReceipt
	if err := json.Unmarshal(outcome.CanonicalJSON, &outBody); err != nil {
		return fmt.Errorf("decode outcome canonical json: %w", err)
	}
	if outBody.DecisionRef.SHA256 != decision.ContentSHA256 {
		return ErrDecisionRefMismatch
	}
	return nil
}

// EvidenceBundle holds the tokenized (PII-free) inputs and snapshot required for Layer 2 offline replay.
type EvidenceBundle struct {
	TokenizedInput map[string]any
	Budgets        map[string]any
	Snapshot       snapshots.StateSnapshot
	Policy         policy.Policy
}

// ComputePolicyDigest hashes the full effective policy (ID, mode, rules, params) using RFC 8785 JCS.
func ComputePolicyDigest(pol policy.Policy) string {
	b, err := CanonicalizeJCS(pol)
	if err != nil {
		return SHA256Hex([]byte(pol.PolicyID))
	}
	return SHA256Hex(b)
}

// VerifyLayer2 re-validates snapshot freshness/skew, verifies input, snapshot, and policy digests,
// and replays the exact CEL policy offline to confirm the recorded verdict.
func VerifyLayer2(decision SignedReceipt, bundle EvidenceBundle, evaluatedAt time.Time) error {
	var decBody DecisionReceipt
	if err := json.Unmarshal(decision.CanonicalJSON, &decBody); err != nil {
		return fmt.Errorf("decode decision canonical json: %w", err)
	}

	if err := bundle.Snapshot.Validate(evaluatedAt); err != nil {
		return fmt.Errorf("snapshot validation: %w", err)
	}

	inputBytes, err := CanonicalizeJCS(bundle.TokenizedInput)
	if err != nil {
		return err
	}
	if SHA256Hex(inputBytes) != decBody.ProposedAction.ParametersDigest.SHA256 {
		return fmt.Errorf("%w: proposed action digest", ErrEvidenceMismatch)
	}

	if decBody.PolicyBoundary.PolicyDigest.SHA256 != "" &&
		ComputePolicyDigest(bundle.Policy) != decBody.PolicyBoundary.PolicyDigest.SHA256 {
		return fmt.Errorf("%w: policy digest mismatch", ErrEvidenceMismatch)
	}

	if bundle.Snapshot.StateDigest != "" && len(decBody.EvidenceRefs) > 0 {
		matched := false
		for _, ref := range decBody.EvidenceRefs {
			if ref.Digest.SHA256 == bundle.Snapshot.StateDigest {
				matched = true
				break
			}
		}
		if !matched {
			return fmt.Errorf("%w: snapshot state digest not found in evidenceRefs", ErrEvidenceMismatch)
		}
	}

	stateMap := make(map[string]any, len(bundle.Snapshot.Versions))
	for _, v := range bundle.Snapshot.Versions {
		stateMap[v.SourceID] = v.Data
	}

	eng, err := policy.NewEngine(bundle.Policy)
	if err != nil {
		return fmt.Errorf("compile replay policy: %w", err)
	}
	replayed, err := eng.Evaluate(policy.EvalInput{
		Input:   bundle.TokenizedInput,
		State:   stateMap,
		Budgets: bundle.Budgets,
	})
	if err != nil {
		return fmt.Errorf("evaluate replay policy: %w", err)
	}
	if replayed.Verdict != decBody.Decision.Verdict {
		return fmt.Errorf("%w: recorded=%s replayed=%s", ErrVerdictReplayDiff, decBody.Decision.Verdict, replayed.Verdict)
	}
	return nil
}
