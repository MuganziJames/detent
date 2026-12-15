package coordinator

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/detent-dev/detent/internal/approvals"
	"github.com/detent-dev/detent/internal/connectors"
	"github.com/detent-dev/detent/internal/execution/budgets"
	"github.com/detent-dev/detent/internal/execution/idempotency"
	"github.com/detent-dev/detent/internal/execution/outbox"
	"github.com/detent-dev/detent/internal/execution/recovery"
	"github.com/detent-dev/detent/internal/identity"
	"github.com/detent-dev/detent/internal/notifications"
	"github.com/detent-dev/detent/internal/policy"
	"github.com/detent-dev/detent/internal/proofs"
	"github.com/detent-dev/detent/internal/state/providers"
	"github.com/detent-dev/detent/internal/state/snapshots"
	"github.com/detent-dev/detent/internal/vault"
	"github.com/jackc/pgx/v5/pgxpool"
	"go.opentelemetry.io/otel"
)

var (
	tracer                   = otel.Tracer("github.com/detent-dev/detent/coordinator")
	ErrToolNotCompensatable  = errors.New("tool is not compensatable (reversibility is irreversible)")
	ErrNotCompensatableState = errors.New("only COMMITTED executions can be compensated")
)

type toolRegistration struct {
	manifest   *connectors.ToolManifest
	basePolicy *policy.Policy
}

type ExecuteCommand struct {
	Caller         identity.CallerContext `json:"caller"`
	Tool           string                 `json:"tool"`
	IdempotencyKey string                 `json:"idempotency_key"`
	ResourceKey    string                 `json:"resource_key"`
	Input          map[string]any         `json:"input"`
}

type ExecuteOutcome struct {
	AgentID         string                `json:"agent_id,omitempty"`
	PrincipalID     string                `json:"principal_id,omitempty"`
	Input           json.RawMessage       `json:"input,omitempty"`
	ExpiresAt       *time.Time            `json:"expires_at,omitempty"`
	ApprovalReason  string                `json:"approval_reason,omitempty"`
	ExecutionID     string                `json:"execution_id"`
	Tool            string                `json:"tool,omitempty"`
	AmountMinor     int64                 `json:"amount_minor,omitempty"`
	State           State                 `json:"state"`
	Verdict         policy.Verdict        `json:"verdict"`
	ShadowVerdict   policy.Verdict        `json:"shadow_verdict,omitempty"`
	ReasonCodes     []string              `json:"reason_codes"`
	UpstreamRef     string                `json:"upstream_ref,omitempty"`
	DecisionReceipt *proofs.SignedReceipt `json:"decision_receipt,omitempty"`
	OutcomeReceipt  *proofs.SignedReceipt `json:"outcome_receipt,omitempty"`
	IdempotentHit   bool                  `json:"idempotent_hit,omitempty"`
}

type ApprovalCommand struct {
	Reason      string `json:"reason,omitempty"`
	ApprovalID  string `json:"approval_id"`
	ExecutionID string `json:"execution_id"`
	SessionID   string `json:"session_id"`
	ApproverID  string `json:"approver_id"`
	Decision    string `json:"decision"`
}

type execEntry struct {
	rec                 ExecutionRecord
	cmd                 ExecuteCommand
	tokenizedInput      map[string]any
	outcome             ExecuteOutcome
	receipts            []proofs.SignedReceipt
	budgetReserved      int64
	budgetReservationID string
}

// Orchestrator coordinates the full Detent lifecycle:
// Idempotency -> StateSnapshot -> CEL Policy -> Pre-Commit Reservation -> Budget -> Gate Receipt -> Execute -> Reconcile -> Executor Receipt.
type Orchestrator struct {
	mu         sync.Mutex
	manifest   *connectors.ToolManifest
	basePolicy *policy.Policy
	tools      map[string]toolRegistration
	paramStore policy.ParamStore
	adapter    connectors.Adapter
	fetcher    *providers.CoalescingFetcher
	notifier   *notifications.WebhookNotifier
	hmacSecret []byte

	GateSignerID string
	GatePub      ed25519.PublicKey
	gatePriv     ed25519.PrivateKey

	ExecSignerID string
	ExecPub      ed25519.PublicKey
	execPriv     ed25519.PrivateKey

	// Optional PostgreSQL stores (when AttachPostgres is called, all executions, budgets,
	// approvals, outbox jobs, and receipts persist durably in PostgreSQL).
	pgPool     *pgxpool.Pool
	pgExec     *PGStore
	pgBudgets  *budgets.PGStore
	pgAppr     *approvals.PGStore
	pgOutbox   *outbox.PGStore
	pgReceipts *proofs.PGStore
	keyStore   *identity.KeyStore
	vaultStore *vault.Store
	webhookSem chan struct{}

	// Durable in-memory state (used when running without PostgreSQL).
	executionsByID    map[string]*execEntry
	executionsByIdem  map[string]string
	activeResources   map[string]string
	vendorReserved    map[string]int64
	consumedApprovals map[approvals.ApprovalKey]bool

	// Optional hook injected in tests to mutate external ERP state between EVALUATING and RESERVING.
	BeforePreCommitHook func(invoiceID string)
}

func NewOrchestrator(
	manifest *connectors.ToolManifest,
	basePolicy *policy.Policy,
	paramStore policy.ParamStore,
	adapter connectors.Adapter,
	hmacSecret []byte,
) (*Orchestrator, error) {
	gatePub, gatePriv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		return nil, fmt.Errorf("generate gate key: %w", err)
	}
	execPub, execPriv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		return nil, fmt.Errorf("generate executor key: %w", err)
	}
	if paramStore == nil {
		paramStore = policy.NewMemoryParamStore()
	}

	devVaultKey := make([]byte, 32)
	_, _ = rand.Read(devVaultKey)
	devVault, _ := vault.NewStore(nil, devVaultKey)

	o := &Orchestrator{
		manifest:          manifest,
		basePolicy:        basePolicy,
		tools:             make(map[string]toolRegistration),
		paramStore:        paramStore,
		adapter:           adapter,
		fetcher:           providers.NewCoalescingFetcher(),
		hmacSecret:        hmacSecret,
		GateSignerID:      "detent-gate-1",
		GatePub:           gatePub,
		gatePriv:          gatePriv,
		ExecSignerID:      "detent-executor-1",
		ExecPub:           execPub,
		execPriv:          execPriv,
		executionsByID:    make(map[string]*execEntry),
		executionsByIdem:  make(map[string]string),
		activeResources:   make(map[string]string),
		vendorReserved:    make(map[string]int64),
		consumedApprovals: make(map[approvals.ApprovalKey]bool),
		keyStore:          identity.NewKeyStore(nil),
		vaultStore:        devVault,
		webhookSem:        make(chan struct{}, 32),
	}
	if manifest != nil && basePolicy != nil {
		o.tools[manifest.Tool] = toolRegistration{manifest: manifest, basePolicy: basePolicy}
	}
	return o, nil
}

func (o *Orchestrator) ParamStore() policy.ParamStore {
	return o.paramStore
}

func (o *Orchestrator) Manifest() *connectors.ToolManifest {
	return o.manifest
}

func (o *Orchestrator) BasePolicy() *policy.Policy {
	return o.basePolicy
}

// RegisterTool adds an additional (manifest, policy) pair for multi-tool routing.
func (o *Orchestrator) RegisterTool(m *connectors.ToolManifest, p *policy.Policy) {
	if m == nil || p == nil {
		return
	}
	o.mu.Lock()
	defer o.mu.Unlock()
	o.tools[m.Tool] = toolRegistration{manifest: m, basePolicy: p}
}

// Manifests returns all registered tool manifests.
func (o *Orchestrator) Manifests() []*connectors.ToolManifest {
	o.mu.Lock()
	defer o.mu.Unlock()
	out := make([]*connectors.ToolManifest, 0, len(o.tools))
	for _, reg := range o.tools {
		out = append(out, reg.manifest)
	}
	return out
}

// GetPolicy looks up any registered base policy by policy_id.
func (o *Orchestrator) GetPolicy(policyID string) *policy.Policy {
	o.mu.Lock()
	defer o.mu.Unlock()
	for _, reg := range o.tools {
		if reg.basePolicy != nil && reg.basePolicy.PolicyID == policyID {
			return reg.basePolicy
		}
	}
	return nil
}

func (o *Orchestrator) resolveTool(toolName string) (*connectors.ToolManifest, *policy.Policy) {
	o.mu.Lock()
	defer o.mu.Unlock()
	if reg, ok := o.tools[toolName]; ok {
		return reg.manifest, reg.basePolicy
	}
	return o.manifest, o.basePolicy
}

func (o *Orchestrator) SetNotifier(n *notifications.WebhookNotifier) {
	o.mu.Lock()
	defer o.mu.Unlock()
	o.notifier = n
}

func (o *Orchestrator) emitEvent(eventType string, entry *execEntry, verdict policy.Verdict, reasons []string) {
	o.mu.Lock()
	n := o.notifier
	execID := entry.rec.ExecutionID
	tenantID := entry.rec.TenantID
	toolName := entry.rec.ToolName
	stateStr := string(entry.rec.State)
	o.mu.Unlock()
	if n == nil || !n.Enabled() {
		return
	}
	ev := notifications.Event{
		EventType:   eventType,
		ExecutionID: execID,
		TenantID:    tenantID,
		Tool:        toolName,
		State:       stateStr,
		Verdict:     string(verdict),
		ReasonCodes: reasons,
	}
	// Non-blocking bounded async dispatch so slow webhooks never stall concurrent executions.
	select {
	case o.webhookSem <- struct{}{}:
		go func() {
			defer func() { <-o.webhookSem }()
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			_ = n.Notify(ctx, ev)
		}()
	default:
	}
}

// SetSigningKeys replaces the Gate and Executor Ed25519 keypairs (e.g., loaded from env/KMS).
func (o *Orchestrator) SetSigningKeys(gatePriv, execPriv ed25519.PrivateKey) {
	o.mu.Lock()
	defer o.mu.Unlock()
	if len(gatePriv) == ed25519.PrivateKeySize {
		o.gatePriv = gatePriv
		o.GatePub = gatePriv.Public().(ed25519.PublicKey)
	}
	if len(execPriv) == ed25519.PrivateKeySize {
		o.execPriv = execPriv
		o.ExecPub = execPriv.Public().(ed25519.PublicKey)
	}
}

// PublicKeys returns the separated Gate and Executor Ed25519 public keys for offline verification.
func (o *Orchestrator) PublicKeys() []proofs.KeyDescriptor {
	o.mu.Lock()
	defer o.mu.Unlock()
	return []proofs.KeyDescriptor{
		{
			SignerID:     o.GateSignerID,
			Role:         "gate",
			Algorithm:    "Ed25519",
			PublicKeyB64: base64.StdEncoding.EncodeToString(o.GatePub),
		},
		{
			SignerID:     o.ExecSignerID,
			Role:         "executor",
			Algorithm:    "Ed25519",
			PublicKeyB64: base64.StdEncoding.EncodeToString(o.ExecPub),
		},
	}
}

// VerifyReceipt runs Layer 1 cryptographic verification against the matching Gate or Executor key.
func (o *Orchestrator) VerifyReceipt(receipt proofs.SignedReceipt) error {
	o.mu.Lock()
	gatePub, execPub := o.GatePub, o.ExecPub
	gateID, execID := o.GateSignerID, o.ExecSignerID
	o.mu.Unlock()

	var pub ed25519.PublicKey
	switch {
	case receipt.SignerID == gateID || receipt.ReceiptType == "DECISION":
		pub = gatePub
	case receipt.SignerID == execID || receipt.ReceiptType == "OUTCOME":
		pub = execPub
	default:
		return fmt.Errorf("unknown signer_id %q", receipt.SignerID)
	}
	return proofs.VerifyLayer1(receipt, pub)
}

// AttachPostgres wires all 5 PostgreSQL stores into the Orchestrator for ACID durability.
func (o *Orchestrator) AttachPostgres(pool *pgxpool.Pool) {
	o.pgPool = pool
	o.pgExec = NewPGStore(pool)
	o.pgBudgets = budgets.NewPGStore(pool)
	o.pgAppr = approvals.NewPGStore(pool)
	o.pgOutbox = outbox.NewPGStore(pool)
	o.pgReceipts = proofs.NewPGStore(pool)
	o.keyStore = identity.NewKeyStore(pool)
	if o.vaultStore != nil {
		o.vaultStore.SetPool(pool)
	}
}

func (o *Orchestrator) KeyStore() *identity.KeyStore {
	return o.keyStore
}

func (o *Orchestrator) SetVault(v *vault.Store) {
	o.mu.Lock()
	defer o.mu.Unlock()
	if o.pgPool != nil && v != nil {
		v.SetPool(o.pgPool)
	}
	o.vaultStore = v
}

func (o *Orchestrator) Vault() *vault.Store {
	return o.vaultStore
}

// Ping verifies live PostgreSQL connectivity for /readyz health probes.
func (o *Orchestrator) Ping(ctx context.Context) error {
	if o.pgPool == nil {
		return nil
	}
	return o.pgPool.Ping(ctx)
}

func (o *Orchestrator) OutboxStore() *outbox.PGStore {
	return o.pgOutbox
}

func (o *Orchestrator) Execute(ctx context.Context, cmd ExecuteCommand) (ExecuteOutcome, error) {
	ctx, span := tracer.Start(ctx, "detent.execute")
	defer span.End()

	if cmd.Caller.TenantID == "" {
		cmd.Caller.TenantID = "default"
	}
	if cmd.Caller.ExecutionContextID == "" {
		cmd.Caller.ExecutionContextID = newID("ctx")
	}
	if cmd.IdempotencyKey == "" {
		return ExecuteOutcome{}, errors.New("idempotency_key is required")
	}

	manifest, _ := o.resolveTool(cmd.Tool)
	if manifest == nil {
		return ExecuteOutcome{}, errors.New("missing tool manifest")
	}
	if cmd.Tool == "" {
		cmd.Tool = manifest.Tool
	}
	if manifest.Tool != cmd.Tool {
		return ExecuteOutcome{}, fmt.Errorf("unregistered tool %q", cmd.Tool)
	}
	tokenized := o.tokenizeInput(cmd.Input)
	resourceKey := cmd.ResourceKey
	if resourceKey == "" {
		if inv, ok := cmd.Input["invoice_id"].(string); ok {
			resourceKey = inv
		}
	}
	if resourceKey == "" {
		return ExecuteOutcome{}, errors.New("resource_key or input.invoice_id is required")
	}

	payloadJCS, err := proofs.CanonicalizeJCS(tokenized)
	if err != nil {
		return ExecuteOutcome{}, err
	}
	payloadDigest := proofs.SHA256Hex(payloadJCS)
	idemKey := cmd.Caller.TenantID + ":" + cmd.IdempotencyKey
	resLockKey := cmd.Caller.TenantID + ":" + resourceKey

	// Step 1: 5-Case Idempotency check (PostgreSQL-backed when attached, else in-memory).
	amtMinor := extractInt64(tokenized["amount_minor"])
	if o.pgExec != nil {
		execID := newID("exec")
		pgRec := ExecutionRecord{
			ExecutionID:        execID,
			TenantID:           cmd.Caller.TenantID,
			ExecutionContextID: cmd.Caller.ExecutionContextID,
			AgentID:            cmd.Caller.AgentID,
			PrincipalID:        cmd.Caller.PrincipalID,
			ToolName:           cmd.Tool,
			ManifestVersion:    o.manifest.ManifestVersion,
			ResourceKey:        resourceKey,
			IdempotencyKey:     cmd.IdempotencyKey,
			PayloadDigest:      payloadDigest,
			AmountMinor:        amtMinor,
			TokenizedInputJSON: payloadJCS,
			State:              StateReceived,
		}
		check, err := o.pgExec.CreateOrResolve(ctx, pgRec)
		if err != nil {
			return ExecuteOutcome{}, err
		}
		if check.Resolution != idempotency.ResolutionNew {
			out := ExecuteOutcome{
				ExecutionID:   check.ExecutionID,
				State:         State(check.State),
				IdempotentHit: true,
			}
			if receipts, err := o.pgReceipts.GetByExecution(ctx, check.ExecutionID); err == nil {
				for i := range receipts {
					if receipts[i].ReceiptType == "DECISION" {
						out.DecisionReceipt = &receipts[i]
					} else if receipts[i].ReceiptType == "OUTCOME" {
						out.OutcomeReceipt = &receipts[i]
					}
				}
			}
			return out, nil
		}
		entry := &execEntry{rec: pgRec, cmd: cmd, tokenizedInput: tokenized}
		o.mu.Lock()
		o.executionsByID[execID] = entry
		o.mu.Unlock()
		return o.runPipeline(ctx, entry, resLockKey, payloadDigest, false)
	}

	o.mu.Lock()
	if existingID, ok := o.executionsByIdem[idemKey]; ok {
		entry := o.executionsByID[existingID]
		if entry.rec.PayloadDigest != payloadDigest {
			o.mu.Unlock()
			return ExecuteOutcome{}, idempotency.ErrPayloadConflict
		}
		out := entry.outcome
		out.IdempotentHit = true
		o.mu.Unlock()
		return out, nil
	}

	// Unique partial-index resource lock check (SERIALIZED across different idempotency keys).
	if _, locked := o.activeResources[resLockKey]; locked {
		o.mu.Unlock()
		return ExecuteOutcome{}, idempotency.ErrResourceInFlight
	}

	execID := newID("exec")
	entry := &execEntry{
		rec: ExecutionRecord{
			ExecutionID:        execID,
			TenantID:           cmd.Caller.TenantID,
			ExecutionContextID: cmd.Caller.ExecutionContextID,
			AgentID:            cmd.Caller.AgentID,
			PrincipalID:        cmd.Caller.PrincipalID,
			ToolName:           cmd.Tool,
			ManifestVersion:    o.manifest.ManifestVersion,
			ResourceKey:        resourceKey,
			IdempotencyKey:     cmd.IdempotencyKey,
			PayloadDigest:      payloadDigest,
			AmountMinor:        amtMinor,
			TokenizedInputJSON: payloadJCS,
			State:              StateReceived,
		},
		cmd:            cmd,
		tokenizedInput: tokenized,
	}
	o.executionsByID[execID] = entry
	o.executionsByIdem[idemKey] = execID
	o.activeResources[resLockKey] = execID
	o.mu.Unlock()

	return o.runPipeline(ctx, entry, resLockKey, payloadDigest, false)
}

func (o *Orchestrator) loadOrHydrateEntry(ctx context.Context, executionID string) (*execEntry, error) {
	o.mu.Lock()
	if entry, ok := o.executionsByID[executionID]; ok {
		o.mu.Unlock()
		return entry, nil
	}
	o.mu.Unlock()

	if o.pgExec == nil {
		return nil, ErrExecutionNotFound
	}
	rec, err := o.pgExec.Get(ctx, executionID)
	if err != nil {
		return nil, err
	}
	var tokenized map[string]any
	_ = json.Unmarshal(rec.TokenizedInputJSON, &tokenized)
	if tokenized == nil {
		tokenized = map[string]any{}
	}
	// Normalize JSON float64 amount_minor back to int64 for CEL integer arithmetic.
	if v, ok := tokenized["amount_minor"]; ok {
		tokenized["amount_minor"] = extractInt64(v)
	}
	entry := &execEntry{rec: *rec, tokenizedInput: tokenized}
	if rec.UpstreamRef != nil {
		entry.outcome.UpstreamRef = *rec.UpstreamRef
	}
	if o.pgReceipts != nil {
		if receipts, err := o.pgReceipts.GetByExecution(ctx, executionID); err == nil {
			entry.receipts = receipts
			for i := range receipts {
				if receipts[i].ReceiptType == "DECISION" {
					entry.outcome.DecisionReceipt = &receipts[i]
				} else if receipts[i].ReceiptType == "OUTCOME" {
					entry.outcome.OutcomeReceipt = &receipts[i]
				}
			}
		}
	}
	o.mu.Lock()
	o.executionsByID[executionID] = entry
	o.mu.Unlock()
	return entry, nil
}

func (o *Orchestrator) SubmitApproval(ctx context.Context, cmd ApprovalCommand) (ExecuteOutcome, error) {
	if cmd.Decision != "APPROVED" && cmd.Decision != "REJECTED" {
		return ExecuteOutcome{}, errors.New("invalid approval decision")
	}
	entry, err := o.loadOrHydrateEntry(ctx, cmd.ExecutionID)
	if err != nil {
		return ExecuteOutcome{}, err
	}
	o.mu.Lock()
	if err := approvals.ValidateSoD(entry.rec.PrincipalID, cmd.ApproverID, true); err != nil {
		o.mu.Unlock()
		return ExecuteOutcome{}, err
	}
	key := approvals.ApprovalKey{
		ApprovalID:   cmd.ApprovalID,
		ActionDigest: entry.rec.PayloadDigest,
		SessionID:    cmd.SessionID,
	}
	if o.consumedApprovals[key] {
		o.mu.Unlock()
		return ExecuteOutcome{}, approvals.ErrApprovalAlreadyUsed
	}
	if entry.rec.State != StateAwaitingApproval {
		o.mu.Unlock()
		return ExecuteOutcome{}, fmt.Errorf("execution %s is in state %s, not AWAITING_APPROVAL", cmd.ExecutionID, entry.rec.State)
	}
	if o.pgAppr == nil && entry.rec.ExpiresAt != nil && !time.Now().Before(*entry.rec.ExpiresAt) {
		entry.rec.State = StateDenied
		entry.outcome.State = StateDenied
		entry.outcome.Verdict = policy.VerdictDeny
		entry.outcome.ReasonCodes = []string{"approval_expired"}
		o.mu.Unlock()
		return ExecuteOutcome{}, errors.New("approval expired")
	}
	if o.pgAppr != nil {
		o.mu.Unlock()
		err := o.pgAppr.ConsumeApproval(ctx, approvals.Approval{
			Key:         key,
			ExecutionID: entry.rec.ExecutionID,
			TenantID:    entry.rec.TenantID,
			ApproverID:  cmd.ApproverID,
			RequesterID: entry.rec.PrincipalID,
			Decision:    cmd.Decision,
			Reason:      cmd.Reason,
		}, true)
		if err != nil {
			return ExecuteOutcome{}, err
		}
		o.mu.Lock()
	}
	entry.rec.ApprovalReason = cmd.Reason
	entry.outcome.ApprovalReason = cmd.Reason
	o.consumedApprovals[key] = true

	resLockKey := entry.rec.TenantID + ":" + entry.rec.ResourceKey
	if cmd.Decision == "REJECTED" {
		_ = CanTransition(entry.rec.State, StateDenied)
		entry.rec.State = StateDenied
		delete(o.activeResources, resLockKey)
		entry.outcome.State = StateDenied
		entry.outcome.Verdict = policy.VerdictDeny
		entry.outcome.ReasonCodes = []string{"human_approval_rejected"}
		out := entry.outcome
		o.mu.Unlock()
		return out, nil
	}

	// Mandatory post-approval transition: AWAITING_APPROVAL -> RE_EVALUATING (never straight to EXECUTING).
	_ = CanTransition(entry.rec.State, StateReEvaluating)
	entry.rec.State = StateReEvaluating
	o.activeResources[resLockKey] = entry.rec.ExecutionID
	payloadDigest := entry.rec.PayloadDigest
	o.mu.Unlock()

	return o.runPipeline(ctx, entry, resLockKey, payloadDigest, true)
}

// Compensate executes the declared inverse contract for a COMMITTED compensatable execution
// (COMMITTED -> COMPENSATING -> COMPENSATED | ESCALATED). Refuses irreversible tools.
func (o *Orchestrator) Compensate(ctx context.Context, executionID, reason string) (ExecuteOutcome, error) {
	entry, err := o.loadOrHydrateEntry(ctx, executionID)
	if err != nil {
		return ExecuteOutcome{}, err
	}
	o.mu.Lock()
	if entry.rec.State != StateCommitted {
		o.mu.Unlock()
		return ExecuteOutcome{}, ErrNotCompensatableState
	}
	toolName := entry.rec.ToolName
	upstreamRef := entry.outcome.UpstreamRef
	var decReceipt proofs.SignedReceipt
	if entry.outcome.DecisionReceipt != nil {
		decReceipt = *entry.outcome.DecisionReceipt
	}
	o.mu.Unlock()

	manifest, _ := o.resolveTool(toolName)
	compensator, supported := o.adapter.(connectors.Compensator)
	if !supported || manifest == nil || manifest.Reversibility != "compensatable" || !manifest.ExecutionCapabilities.Compensation.Supported {
		return ExecuteOutcome{}, ErrToolNotCompensatable
	}

	if err := o.setState(entry, StateCompensating); err != nil {
		return ExecuteOutcome{}, err
	}
	compRef, err := compensator.Compensate(ctx, entry.rec.TenantID, upstreamRef, reason)
	if err != nil {
		o.setState(entry, StateEscalated)
		signedOut := o.signOutcome(entry, decReceipt, "failed", upstreamRef, "compensation_failed:"+err.Error())
		o.emitEvent("execution.compensation_failed", entry, entry.outcome.Verdict, []string{"compensation_failed"})
		return o.finishOutcome(entry, StateEscalated, entry.outcome.Verdict, []string{"compensation_failed"}, upstreamRef, entry.outcome.DecisionReceipt, &signedOut), nil
	}

	// Release reserved budget on successful compensation.
	bucketKey := entry.rec.TenantID + ":vendor_30d"
	o.mu.Lock()
	resID := entry.budgetReservationID
	if entry.budgetReserved > 0 {
		o.vendorReserved[bucketKey] -= entry.budgetReserved
		entry.budgetReserved = 0
	}
	o.mu.Unlock()
	if o.pgBudgets != nil && resID != "" {
		_ = o.pgBudgets.Release(ctx, resID)
	}

	o.setState(entry, StateCompensated)
	signedOut := o.signOutcome(entry, decReceipt, "executed", compRef, "compensated:"+compRef)
	o.emitEvent("execution.compensated", entry, entry.outcome.Verdict, []string{"compensated"})
	return o.finishOutcome(entry, StateCompensated, entry.outcome.Verdict, []string{"compensated"}, compRef, entry.outcome.DecisionReceipt, &signedOut), nil
}

func (o *Orchestrator) runPipeline(
	ctx context.Context,
	entry *execEntry,
	resLockKey string,
	payloadDigest string,
	isPostApproval bool,
) (ExecuteOutcome, error) {
	if !isPostApproval {
		_ = o.setState(entry, StateEvaluating)
	}

	// Step 2: Fetch fresh cross-system state snapshot via singleflight coalescer.
	erpResp, err := o.fetcher.Fetch(ctx, o.adapter, connectors.FetchStateRequest{
		TenantID:   entry.rec.TenantID,
		SourceID:   "erp_invoices",
		ResourceID: entry.rec.ResourceKey,
	})
	if err != nil {
		if errors.Is(err, connectors.ErrCredentialUnavailable) {
			return o.failClosedRefuse(entry, resLockKey, payloadDigest, "credential_unavailable")
		}
		return o.failClosedRefuse(entry, resLockKey, payloadDigest, "state_fetch_failed:erp_invoices")
	}
	erpObservedAt := time.Now().UTC()

	crmResp, err := o.fetcher.Fetch(ctx, o.adapter, connectors.FetchStateRequest{
		TenantID:   entry.rec.TenantID,
		SourceID:   "crm_accounts",
		ResourceID: "acct_acme_01",
	})
	if err != nil {
		if errors.Is(err, connectors.ErrCredentialUnavailable) {
			return o.failClosedRefuse(entry, resLockKey, payloadDigest, "credential_unavailable")
		}
		return o.failClosedRefuse(entry, resLockKey, payloadDigest, "state_fetch_failed:crm_accounts")
	}
	crmObservedAt := time.Now().UTC()
	now := time.Now().UTC()

	activeManifest, activeBasePol := o.resolveTool(entry.rec.ToolName)
	erpConsistency := snapshots.ConsistencyObserved
	if activeManifest.PreCommitReservation != nil {
		erpConsistency = snapshots.ConsistencyFenced
	}
	snap, err := snapshots.Build(
		newID("snap"),
		entry.rec.TenantID,
		now,
		time.Duration(activeManifest.StateRequirements.Consistency.MaxSourceSkewMs)*time.Millisecond,
		[]snapshots.Requirement{
			{SourceID: "erp_invoices", MaxAge: 30 * time.Second, RequiredConsistency: erpConsistency},
			{SourceID: "crm_accounts", MaxAge: 60 * time.Second, RequiredConsistency: snapshots.ConsistencyObserved},
		},
		[]snapshots.SourceVersion{
			{SourceID: "erp_invoices", Version: erpResp.Version, ObservedAt: erpObservedAt, SourceUpdatedAt: erpResp.SourceUpdatedAt, ConsistencyLevel: erpConsistency, Data: erpResp.Data},
			{SourceID: "crm_accounts", Version: crmResp.Version, ObservedAt: crmObservedAt, SourceUpdatedAt: crmResp.SourceUpdatedAt, ConsistencyLevel: snapshots.ConsistencyObserved, Data: crmResp.Data},
		},
	)
	if err != nil {
		return o.failClosedRefuse(entry, resLockKey, payloadDigest, "not_assessable:"+err.Error())
	}

	// Step 3: Resolve active policy + dynamic Risk/Finance parameters.
	effectivePol := *activeBasePol
	if ov, err := o.paramStore.GetOverride(ctx, entry.rec.TenantID, effectivePol.PolicyID); err == nil && ov != nil {
		effectivePol.Mode = ov.Mode
		if ov.Params != nil {
			effectivePol.Params = ov.Params
		}
	}

	eng, err := policy.NewEngine(effectivePol)
	if err != nil {
		return o.failClosedRefuse(entry, resLockKey, payloadDigest, "policy_compile_error")
	}

	amountMinor := extractInt64(entry.tokenizedInput["amount_minor"])
	bucketKey := entry.rec.TenantID + ":vendor_30d"
	var currentReserved int64
	if o.pgBudgets != nil {
		winStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
		if r, err := o.pgBudgets.GetReserved(ctx, entry.rec.TenantID, "vendor_30d", winStart); err == nil {
			currentReserved = r
		}
	} else {
		o.mu.Lock()
		currentReserved = o.vendorReserved[bucketKey]
		o.mu.Unlock()
	}

	evalRes, err := eng.Evaluate(policy.EvalInput{
		Input: entry.tokenizedInput,
		State: map[string]any{
			"erp_invoices": erpResp.Data,
			"crm_accounts": crmResp.Data,
		},
		Budgets: map[string]any{
			"vendor_30d_reserved_minor": currentReserved,
		},
	})
	if err != nil {
		return o.failClosedRefuse(entry, resLockKey, payloadDigest, "policy_eval_error")
	}

	// If post-approval, an ESCALATE verdict on autonomous_ceiling is satisfied by the consumed approval.
	if isPostApproval && evalRes.Verdict == policy.VerdictEscalate {
		evalRes.Verdict = policy.VerdictAllow
		evalRes.ReasonCodes = append(evalRes.ReasonCodes, "human_approval_verified")
	}

	if evalRes.Verdict == policy.VerdictEscalate {
		o.setState(entry, StateAwaitingApproval)
		o.releaseResourceLock(resLockKey)
		signedDec := o.signDecision(entry, effectivePol, snap, payloadDigest, evalRes)
		o.emitEvent("execution.awaiting_approval", entry, evalRes.Verdict, evalRes.ReasonCodes)
		return o.finishOutcome(entry, StateAwaitingApproval, evalRes.Verdict, evalRes.ReasonCodes, "", &signedDec, nil), nil
	}

	if evalRes.Verdict == policy.VerdictDeny || evalRes.Verdict == policy.VerdictRefuse {
		target := StateDenied
		if evalRes.Verdict == policy.VerdictRefuse {
			target = StateRefused
		}
		o.setState(entry, target)
		o.releaseResourceLock(resLockKey)
		signedDec := o.signDecision(entry, effectivePol, snap, payloadDigest, evalRes)
		o.emitEvent("execution.blocked", entry, evalRes.Verdict, evalRes.ReasonCodes)
		return o.finishOutcome(entry, target, evalRes.Verdict, evalRes.ReasonCodes, "", &signedDec, nil), nil
	}

	// Step 4: RESERVING (FENCED ERP ETag lock when declared + atomic aggregate budget reservation).
	if err := o.setState(entry, StateReserving); err != nil {
		o.releaseResourceLock(resLockKey)
		return ExecuteOutcome{}, err
	}
	if o.BeforePreCommitHook != nil {
		o.BeforePreCommitHook(entry.rec.ResourceKey)
	}

	releaseLock := func() error { return nil }
	if activeManifest.PreCommitReservation != nil {
		locker, ok := o.adapter.(connectors.PreCommitLocker)
		if !ok {
			return o.failClosedRefuse(entry, resLockKey, payloadDigest, "pre_commit_lock_unsupported")
		}
		version, err := locker.Lock(ctx, entry.rec.TenantID, entry.rec.ResourceKey, erpResp.Version)
		if err != nil {
			reason := "pre_commit_lock_failed"
			if errors.Is(err, connectors.ErrPreconditionFailed) {
				reason = "fenced_pre_commit_rejected:etag_mismatch"
			}
			if errors.Is(err, connectors.ErrCredentialUnavailable) {
				reason = "credential_unavailable"
			}
			return o.failClosedRefuse(entry, resLockKey, payloadDigest, reason)
		}
		releaseLock = func() error { return locker.Unlock(ctx, entry.rec.TenantID, entry.rec.ResourceKey, version) }
	}

	vendorCap := extractInt64(effectivePol.Params["vendor_30d_cap_minor"])
	if o.pgBudgets != nil && vendorCap > 0 && amountMinor > 0 {
		winStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
		winEnd := winStart.AddDate(0, 1, 0)
		resID := newID("res")
		if err := o.pgBudgets.Reserve(ctx, budgets.ReserveRequest{
			ReservationID: resID,
			ExecutionID:   entry.rec.ExecutionID,
			TenantID:      entry.rec.TenantID,
			BucketKey:     "vendor_30d",
			WindowStart:   winStart,
			WindowEnd:     winEnd,
			LimitMinor:    vendorCap,
			AmountMinor:   amountMinor,
		}); err != nil {
			if err := releaseLock(); err != nil {
				return o.failClosedRefuse(entry, resLockKey, payloadDigest, "pre_commit_unlock_failed")
			}
			_ = o.setState(entry, StateDenied)
			o.releaseResourceLock(resLockKey)
			signedDec := o.signDecision(entry, effectivePol, snap, payloadDigest, policy.EvalResult{
				PolicyID:    effectivePol.PolicyID,
				Verdict:     policy.VerdictDeny,
				ReasonCodes: []string{budgets.ErrBudgetExceeded.Error()},
			})
			return o.finishOutcome(entry, StateDenied, policy.VerdictDeny, []string{"budget_exceeded"}, "", &signedDec, nil), nil
		}
		o.mu.Lock()
		entry.budgetReservationID = resID
		entry.budgetReserved = amountMinor
		o.mu.Unlock()
	} else {
		o.mu.Lock()
		if vendorCap > 0 && (o.vendorReserved[bucketKey]+amountMinor) > vendorCap {
			o.mu.Unlock()
			if err := releaseLock(); err != nil {
				return o.failClosedRefuse(entry, resLockKey, payloadDigest, "pre_commit_unlock_failed")
			}
			_ = o.setState(entry, StateDenied)
			o.releaseResourceLock(resLockKey)
			signedDec := o.signDecision(entry, effectivePol, snap, payloadDigest, policy.EvalResult{
				PolicyID:    effectivePol.PolicyID,
				Verdict:     policy.VerdictDeny,
				ReasonCodes: []string{budgets.ErrBudgetExceeded.Error()},
			})
			return o.finishOutcome(entry, StateDenied, policy.VerdictDeny, []string{"budget_exceeded"}, "", &signedDec, nil), nil
		}
		o.vendorReserved[bucketKey] += amountMinor
		entry.budgetReserved = amountMinor
		o.mu.Unlock()
	}

	// Step 5: SIGNING_DECISION (only AFTER pre-commit reservation succeeded).
	o.setState(entry, StateSigningDecision)
	signedDec := o.signDecision(entry, effectivePol, snap, payloadDigest, evalRes)

	// Step 6: EXECUTING upstream call.
	o.setState(entry, StateExecuting)
	execResp, execErr := o.adapter.Execute(ctx, connectors.ExecuteRequest{
		TenantID:       entry.rec.TenantID,
		ExecutionID:    entry.rec.ExecutionID,
		IdempotencyKey: entry.rec.IdempotencyKey,
		ToolName:       entry.rec.ToolName,
		Params:         entry.tokenizedInput,
	})

	if errors.Is(execErr, connectors.ErrDeterministicReject) || errors.Is(execErr, connectors.ErrCredentialUnavailable) {
		// Deterministic rejection: safe to unlock ERP & release budget.
		unlockErr := releaseLock()
		o.mu.Lock()
		resID := entry.budgetReservationID
		o.vendorReserved[bucketKey] -= entry.budgetReserved
		entry.budgetReserved = 0
		o.mu.Unlock()
		if o.pgBudgets != nil && resID != "" {
			_ = o.pgBudgets.Release(ctx, resID)
		}
		if unlockErr != nil || errors.Is(execErr, connectors.ErrCredentialUnavailable) {
			reason := "credential_unavailable"
			if unlockErr != nil {
				reason = "pre_commit_unlock_failed"
			}
			_ = o.setState(entry, StateRefused)
			o.releaseResourceLock(resLockKey)
			signedOut := o.signOutcome(entry, signedDec, "refused", "", reason)
			return o.finishOutcome(entry, StateRefused, policy.VerdictRefuse, []string{reason}, "", &signedDec, &signedOut), nil
		}
		_ = o.setState(entry, StateDenied)
		o.releaseResourceLock(resLockKey)
		signedOut := o.signOutcome(entry, signedDec, "refused", "", "deterministic_reject")
		return o.finishOutcome(entry, StateDenied, evalRes.Verdict, []string{"upstream_deterministic_reject"}, "", &signedDec, &signedOut), nil
	}

	if errors.Is(execErr, connectors.ErrUncertainOutcome) {
		// Scenario 6: UNKNOWN_OUTCOME -> NEVER auto-unlock ERP or release budget; reconcile instead!
		_ = o.setState(entry, StateUnknownOutcome)
		recOut, recErr := recovery.ReconcileUnknown(ctx, o.adapter, entry.rec.TenantID, entry.rec.IdempotencyKey)
		if recErr == nil && recOut.Resolved {
			_ = o.setState(entry, StateCommitted)
			if o.pgExec != nil {
				_ = o.pgExec.SetUpstreamRef(ctx, entry.rec.ExecutionID, recOut.UpstreamRef)
			}
			if o.pgBudgets != nil && entry.budgetReservationID != "" {
				_ = o.pgBudgets.Commit(ctx, entry.budgetReservationID)
			}
			o.releaseResourceLock(resLockKey)
			effect := recOut.EffectDigest
			if effect == "" {
				effect = recOut.UpstreamRef
			}
			signedOut := o.signOutcome(entry, signedDec, "executed", recOut.UpstreamRef, effect)
			return o.finishOutcome(entry, StateCommitted, evalRes.Verdict, []string{"reconciled_after_timeout"}, recOut.UpstreamRef, &signedDec, &signedOut), nil
		}
		if o.pgOutbox != nil {
			_ = o.pgOutbox.Enqueue(ctx, outbox.Job{
				JobID:       newID("job"),
				ExecutionID: entry.rec.ExecutionID,
				TenantID:    entry.rec.TenantID,
				JobType:     outbox.JobReconcile,
				PayloadJSON: []byte(`{"reason":"upstream_timeout"}`),
				MaxAttempts: 5,
				RunAfter:    time.Now().UTC().Add(5 * time.Second),
			})
			// Stay in UNKNOWN_OUTCOME so the outbox worker can transition -> COMMITTED or ESCALATED.
			return o.finishOutcome(entry, StateUnknownOutcome, evalRes.Verdict, []string{"reconcile_queued"}, "", &signedDec, nil), nil
		}
		_ = o.setState(entry, StateEscalated)
		return o.finishOutcome(entry, StateEscalated, evalRes.Verdict, []string{"unknown_outcome_escalated"}, "", &signedDec, nil), nil
	}

	if execErr != nil {
		_ = o.setState(entry, StateEscalated)
		return o.finishOutcome(entry, StateEscalated, evalRes.Verdict, []string{execErr.Error()}, "", &signedDec, nil), nil
	}

	// Step 7: COMMITTED + Outcome Receipt (separate Executor Ed25519 key).
	_ = o.setState(entry, StateCommitted)
	if o.pgExec != nil {
		_ = o.pgExec.SetUpstreamRef(ctx, entry.rec.ExecutionID, execResp.UpstreamRef)
	}
	if o.pgBudgets != nil && entry.budgetReservationID != "" {
		_ = o.pgBudgets.Commit(ctx, entry.budgetReservationID)
	}
	o.releaseResourceLock(resLockKey)
	signedOut := o.signOutcome(entry, signedDec, "executed", execResp.UpstreamRef, execResp.EffectDigest)
	out := o.finishOutcome(entry, StateCommitted, evalRes.Verdict, evalRes.ReasonCodes, execResp.UpstreamRef, &signedDec, &signedOut)
	if evalRes.ShadowVerdict != "" {
		out.ShadowVerdict = evalRes.ShadowVerdict
		o.mu.Lock()
		entry.outcome.ShadowVerdict = evalRes.ShadowVerdict
		o.mu.Unlock()
	}
	return out, nil
}

// HandleOutboxJob processes async RECONCILE / COMPENSATE jobs claimed by the background outbox worker.
func (o *Orchestrator) HandleOutboxJob(ctx context.Context, job *outbox.Job) error {
	if job.JobType == outbox.JobReconcile && o.pgExec != nil {
		rec, err := o.pgExec.Get(ctx, job.ExecutionID)
		if err != nil {
			return err
		}
		res, err := recovery.ReconcileUnknown(ctx, o.adapter, rec.TenantID, rec.IdempotencyKey)
		if err != nil {
			return err
		}
		if res.Resolved {
			return o.pgExec.Transition(ctx, rec.ExecutionID, rec.State, StateCommitted, "")
		}
		return o.pgExec.Transition(ctx, rec.ExecutionID, rec.State, StateEscalated, "reconcile_not_found")
	}
	return nil
}

func (o *Orchestrator) ListExecutions(limit int) []ExecuteOutcome {
	return o.ListExecutionsFiltered(ListFilter{Limit: limit})
}

// ListExecutionsFiltered supports state, tool, tenant filters plus limit and offset paging.
func (o *Orchestrator) ListExecutionsFiltered(f ListFilter) []ExecuteOutcome {
	limit := f.Limit
	if limit <= 0 {
		limit = 50
	}
	if o.pgExec != nil {
		recs, err := o.pgExec.ListFiltered(context.Background(), f)
		if err == nil {
			out := make([]ExecuteOutcome, 0, len(recs))
			for _, rec := range recs {
				item := ExecuteOutcome{
					ExecutionID: rec.ExecutionID,
					Tool:        rec.ToolName,
					AmountMinor: rec.AmountMinor,
					State:       rec.State,
				}
				if o.pgReceipts != nil {
					if receipts, err := o.pgReceipts.GetByExecution(context.Background(), rec.ExecutionID); err == nil {
						for i := range receipts {
							if receipts[i].ReceiptType == "DECISION" {
								item.DecisionReceipt = &receipts[i]
							} else if receipts[i].ReceiptType == "OUTCOME" {
								item.OutcomeReceipt = &receipts[i]
							}
						}
					}
				}
				if rec.State == StateAwaitingApproval {
					item.ExpiresAt = rec.ExpiresAt
					item.Input = rec.TokenizedInputJSON
				}
				item.AgentID = rec.AgentID
				item.PrincipalID = rec.PrincipalID
				item.ApprovalReason = rec.ApprovalReason
				// Merge in-memory verdict/reason codes if present from current process.
				o.mu.Lock()
				if entry, ok := o.executionsByID[rec.ExecutionID]; ok {
					item.Verdict = entry.outcome.Verdict
					item.ReasonCodes = entry.outcome.ReasonCodes
					item.UpstreamRef = entry.outcome.UpstreamRef
				}
				o.mu.Unlock()
				if item.Verdict == "" {
					switch rec.State {
					case StateCommitted:
						item.Verdict = policy.VerdictAllow
					case StateAwaitingApproval:
						item.Verdict = policy.VerdictEscalate
					case StateDenied:
						item.Verdict = policy.VerdictDeny
					case StateRefused:
						item.Verdict = policy.VerdictRefuse
					}
				}
				out = append(out, item)
			}
			return out
		}
	}
	o.mu.Lock()
	defer o.mu.Unlock()
	out := make([]ExecuteOutcome, 0, len(o.executionsByID))
	for _, entry := range o.executionsByID {
		if f.State != "" && string(entry.rec.State) != f.State {
			continue
		}
		if f.Tool != "" && entry.rec.ToolName != f.Tool {
			continue
		}
		if f.Tenant != "" && entry.rec.TenantID != f.Tenant {
			continue
		}
		out = append(out, entry.outcome)
		if len(out) >= limit {
			break
		}
	}
	return out
}

func (o *Orchestrator) GetExecution(id string) (*ExecuteOutcome, bool) {
	if o.pgExec != nil {
		rec, err := o.pgExec.Get(context.Background(), id)
		if err == nil {
			out := &ExecuteOutcome{
				ExecutionID: rec.ExecutionID,
				State:       rec.State,
			}
			if receipts, err := o.pgReceipts.GetByExecution(context.Background(), id); err == nil {
				for i := range receipts {
					if receipts[i].ReceiptType == "DECISION" {
						out.DecisionReceipt = &receipts[i]
					} else if receipts[i].ReceiptType == "OUTCOME" {
						out.OutcomeReceipt = &receipts[i]
					}
				}
			}
			return out, true
		}
	}
	o.mu.Lock()
	defer o.mu.Unlock()
	entry, ok := o.executionsByID[id]
	if !ok {
		return nil, false
	}
	cp := entry.outcome
	return &cp, true
}

func (o *Orchestrator) GetReceipts(executionID string) ([]proofs.SignedReceipt, bool) {
	if o.pgReceipts != nil {
		receipts, err := o.pgReceipts.GetByExecution(context.Background(), executionID)
		if err == nil && len(receipts) > 0 {
			return receipts, true
		}
	}
	o.mu.Lock()
	defer o.mu.Unlock()
	entry, ok := o.executionsByID[executionID]
	if !ok {
		return nil, false
	}
	cp := make([]proofs.SignedReceipt, len(entry.receipts))
	copy(cp, entry.receipts)
	return cp, true
}

func (o *Orchestrator) failClosedRefuse(entry *execEntry, resLockKey, payloadDigest, reason string) (ExecuteOutcome, error) {
	o.setState(entry, StateRefused)
	o.releaseResourceLock(resLockKey)
	signedDec := o.signDecision(entry, *o.basePolicy, nil, payloadDigest, policy.EvalResult{
		PolicyID:    o.basePolicy.PolicyID,
		Verdict:     policy.VerdictRefuse,
		ReasonCodes: []string{reason},
	})
	return o.finishOutcome(entry, StateRefused, policy.VerdictRefuse, []string{reason}, "", &signedDec, nil), nil
}

func (o *Orchestrator) signDecision(
	entry *execEntry,
	pol policy.Policy,
	snap *snapshots.StateSnapshot,
	payloadDigest string,
	evalRes policy.EvalResult,
) proofs.SignedReceipt {
	now := time.Now().UTC()
	decID := newID("dec")
	var evRefs []proofs.EvidenceRef
	if snap != nil {
		for _, v := range snap.Versions {
			evRefs = append(evRefs, proofs.EvidenceRef{
				Relation:    fmt.Sprintf("state:%s:%s", v.SourceID, v.Version),
				Consistency: v.ConsistencyLevel,
				Digest:      proofs.Digest{SHA256: snap.StateDigest},
			})
		}
	}

	dr := proofs.DecisionReceipt{
		SchemaVersion: "0.1.0",
		DecisionID:    decID,
		DecisionType:  "preActionAuthorization",
		DecidedAt:     now.Format(time.RFC3339Nano),
		DecisionMaker: proofs.ActorRef{ID: o.GateSignerID},
		Agent:         proofs.ActorRef{ID: entry.rec.AgentID},
		Principal:     proofs.ActorRef{ID: entry.rec.PrincipalID},
		ProposedAction: proofs.ProposedAction{
			ActionType:       entry.rec.ToolName,
			Method:           "write",
			ParametersDigest: proofs.Digest{SHA256: payloadDigest},
		},
		PolicyBoundary: proofs.PolicyBoundary{
			PolicyEngine: "detent/cel",
			PolicyID:     pol.PolicyID,
			DecisionPath: entry.rec.ToolName,
			PolicyDigest: proofs.Digest{SHA256: proofs.ComputePolicyDigest(pol)},
		},
		EvidenceRefs: evRefs,
		Decision: proofs.DecisionOutcome{
			Verdict:     evalRes.Verdict,
			ReasonCodes: evalRes.ReasonCodes,
		},
		Privacy: proofs.PrivacyNotice{
			RawInputsIncluded: false,
			RedactionProfile:  "detent-fin-hmac-v1",
		},
		Validity: proofs.ValidityWindow{
			Audience:  []string{o.ExecSignerID},
			Nonce:     decID,
			ExpiresAt: now.Add(5 * time.Minute).Format(time.RFC3339Nano),
		},
	}

	signed, _ := proofs.SignDecisionReceipt(dr, o.gatePriv)
	if o.pgReceipts != nil {
		_ = o.pgReceipts.Save(context.Background(), entry.rec.TenantID, entry.rec.ExecutionID, nil, signed)
	}
	o.mu.Lock()
	entry.receipts = append(entry.receipts, signed)
	o.mu.Unlock()
	return signed
}

func (o *Orchestrator) signOutcome(
	entry *execEntry,
	decision proofs.SignedReceipt,
	status string,
	upstreamRef string,
	effectSeed string,
) proofs.SignedReceipt {
	or := proofs.OutcomeReceipt{
		SchemaVersion: "0.1.0",
		OutcomeID:     newID("out"),
		RecordedAt:    time.Now().UTC().Format(time.RFC3339Nano),
		Executor:      proofs.ActorRef{ID: o.ExecSignerID},
		DecisionRef:   proofs.Digest{SHA256: decision.ContentSHA256},
		Status:        status,
		UpstreamRef:   upstreamRef,
		EffectDigest:  proofs.Digest{SHA256: proofs.SHA256Hex([]byte(effectSeed))},
	}
	signed, _ := proofs.SignOutcomeReceipt(or, o.execPriv)
	if o.pgReceipts != nil {
		decRef := decision.ContentSHA256
		_ = o.pgReceipts.Save(context.Background(), entry.rec.TenantID, entry.rec.ExecutionID, &decRef, signed)
	}
	o.mu.Lock()
	entry.receipts = append(entry.receipts, signed)
	o.mu.Unlock()
	return signed
}

func (o *Orchestrator) setState(entry *execEntry, next State) error {
	o.mu.Lock()
	prev := entry.rec.State
	o.mu.Unlock()
	if o.pgExec != nil && prev != next {
		if err := o.pgExec.Transition(context.Background(), entry.rec.ExecutionID, prev, next, ""); err != nil {
			return err
		}
	}
	o.mu.Lock()
	if next == StateAwaitingApproval {
		deadline := time.Now().UTC().Add(ApprovalTTL())
		entry.rec.ExpiresAt = &deadline
	}
	entry.rec.State = next
	o.mu.Unlock()
	return nil
}

func (o *Orchestrator) releaseResourceLock(resLockKey string) {
	o.mu.Lock()
	defer o.mu.Unlock()
	delete(o.activeResources, resLockKey)
}

func (o *Orchestrator) finishOutcome(
	entry *execEntry,
	st State,
	verdict policy.Verdict,
	reasons []string,
	upstreamRef string,
	dec *proofs.SignedReceipt,
	out *proofs.SignedReceipt,
) ExecuteOutcome {
	res := ExecuteOutcome{
		ExecutionID:     entry.rec.ExecutionID,
		Tool:            entry.rec.ToolName,
		AmountMinor:     entry.rec.AmountMinor,
		State:           st,
		Verdict:         verdict,
		ReasonCodes:     reasons,
		UpstreamRef:     upstreamRef,
		DecisionReceipt: dec,
		OutcomeReceipt:  out,
	}
	o.mu.Lock()
	res.AgentID = entry.rec.AgentID
	res.PrincipalID = entry.rec.PrincipalID
	res.ApprovalReason = entry.rec.ApprovalReason
	if st == StateAwaitingApproval {
		res.ExpiresAt = entry.rec.ExpiresAt
		res.Input = entry.rec.TokenizedInputJSON
	}
	entry.outcome = res
	o.mu.Unlock()
	return res
}

func (o *Orchestrator) tokenizeInput(in map[string]any) map[string]any {
	out := make(map[string]any, len(in))
	for k, v := range in {
		if k == "recipient" {
			if s, ok := v.(string); ok {
				out["recipient_hmac"] = proofs.KeyedHMAC(o.hmacSecret, s)
				continue
			}
		}
		if k == "amount_minor" {
			out[k] = extractInt64(v)
			continue
		}
		out[k] = v
	}
	return out
}

func extractInt64(v any) int64 {
	switch n := v.(type) {
	case int64:
		return n
	case int:
		return int64(n)
	case float64:
		return int64(n)
	default:
		return 0
	}
}

func newID(prefix string) string {
	var b [6]byte
	_, _ = rand.Read(b[:])
	return fmt.Sprintf("%s_%s", prefix, hex.EncodeToString(b[:]))
}
