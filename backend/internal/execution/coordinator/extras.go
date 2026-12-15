package coordinator

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/detent-dev/detent/internal/execution/budgets"
	"github.com/detent-dev/detent/internal/policy"
	"github.com/detent-dev/detent/internal/proofs"
)

// SimulateRequest evaluates a policy against sample input and state without mutating anything.
type SimulateRequest struct {
	TenantID       string         `json:"tenant_id,omitempty"`
	Tool           string         `json:"tool"`
	Input          map[string]any `json:"input"`
	State          map[string]any `json:"state"`
	Budgets        map[string]any `json:"budgets"`
	ParamsOverride map[string]any `json:"params_override,omitempty"`
}

type SimulateResult struct {
	PolicyID        string             `json:"policy_id"`
	Mode            policy.Mode        `json:"mode"`
	Verdict         policy.Verdict     `json:"verdict"`
	ShadowVerdict   policy.Verdict     `json:"shadow_verdict,omitempty"`
	ReasonCodes     []string           `json:"reason_codes"`
	RuleTraces      []policy.RuleTrace `json:"rule_traces"`
	EffectiveParams map[string]any     `json:"effective_params"`
}

// Simulate is a pure dry run: no execution row, no lock, no budget, no upstream call.
func (o *Orchestrator) Simulate(req SimulateRequest) (SimulateResult, error) {
	_, basePol := o.resolveTool(req.Tool)
	if basePol == nil {
		return SimulateResult{}, errors.New("unknown tool")
	}
	tenantID := req.TenantID
	if tenantID == "" {
		tenantID = "default"
	}

	effectivePol := *basePol
	if ov, err := o.paramStore.GetOverride(context.Background(), tenantID, effectivePol.PolicyID); err == nil && ov != nil {
		effectivePol.Mode = ov.Mode
		if ov.Params != nil {
			effectivePol.Params = ov.Params
		}
	}
	if req.ParamsOverride != nil {
		merged := make(map[string]any, len(effectivePol.Params)+len(req.ParamsOverride))
		for k, v := range effectivePol.Params {
			merged[k] = normalizeJSONInt(v)
		}
		for k, v := range req.ParamsOverride {
			merged[k] = normalizeJSONInt(v)
		}
		effectivePol.Params = merged
	}

	// Build default live state from reference adapter if caller didn't supply mock state,
	// so UI callers can simulate by just passing an amount and toggles!
	stateMap := req.State
	if len(stateMap) == 0 {
		stateMap = map[string]any{
			"erp_invoices": map[string]any{
				"status":                "approved",
				"open_dispute":          false,
				"verified_vendor_hmac":  proofs.KeyedHMAC(o.hmacSecret, "vendor_acme_01"),
				"payable_balance_minor": int64(500000),
			},
			"crm_accounts": map[string]any{
				"payout_hold": false,
			},
		}
	} else if erpRaw, ok := stateMap["erp_invoices"].(map[string]any); ok {
		// Convenience: allow callers to pass verified_vendor plain string and auto-HMAC it!
		if plainVendor, hasPlain := erpRaw["verified_vendor"].(string); hasPlain && erpRaw["verified_vendor_hmac"] == nil {
			erpRaw["verified_vendor_hmac"] = proofs.KeyedHMAC(o.hmacSecret, plainVendor)
		}
		if bal, hasBal := erpRaw["payable_balance_minor"]; hasBal {
			erpRaw["payable_balance_minor"] = normalizeJSONInt(bal)
		}
	}

	budgetsMap := map[string]any{"vendor_30d_reserved_minor": int64(0)}
	for k, v := range req.Budgets {
		budgetsMap[k] = normalizeJSONInt(v)
	}

	eng, err := policy.NewEngine(effectivePol)
	if err != nil {
		return SimulateResult{}, err
	}
	res, err := eng.Evaluate(policy.EvalInput{
		Input:   o.tokenizeInput(req.Input),
		State:   stateMap,
		Budgets: budgetsMap,
	})
	if err != nil {
		return SimulateResult{}, err
	}
	return SimulateResult{
		PolicyID:        effectivePol.PolicyID,
		Mode:            res.Mode,
		Verdict:         res.Verdict,
		ShadowVerdict:   res.ShadowVerdict,
		ReasonCodes:     res.ReasonCodes,
		RuleTraces:      res.RuleTraces,
		EffectiveParams: effectivePol.Params,
	}, nil
}

func normalizeJSONInt(v any) any {
	switch n := v.(type) {
	case float64:
		if n == float64(int64(n)) {
			return int64(n)
		}
		return n
	case int:
		return int64(n)
	default:
		return v
	}
}

// Timeline returns the recorded state transitions of one execution (PostgreSQL only).
func (o *Orchestrator) Timeline(ctx context.Context, executionID string) ([]ExecutionEvent, error) {
	if o.pgExec == nil {
		return []ExecutionEvent{}, nil
	}
	return o.pgExec.ListEvents(ctx, executionID)
}

// Buckets returns live budget utilization for the Console meter (optionally scoped to tenantID).
func (o *Orchestrator) Buckets(ctx context.Context) ([]budgets.BucketUsage, error) {
	return o.BucketsForTenant(ctx, "")
}

func (o *Orchestrator) BucketsForTenant(ctx context.Context, tenantID string) ([]budgets.BucketUsage, error) {
	if o.pgBudgets == nil {
		return []budgets.BucketUsage{}, nil
	}
	all, err := o.pgBudgets.ListBuckets(ctx, 50)
	if err != nil || tenantID == "" {
		return all, err
	}
	filtered := make([]budgets.BucketUsage, 0, len(all))
	for _, b := range all {
		if b.TenantID == tenantID {
			filtered = append(filtered, b)
		}
	}
	return filtered, nil
}

// ExecutionTenant looks up the owning tenant_id for an execution_id to enforce cross-tenant isolation.
func (o *Orchestrator) ExecutionTenant(ctx context.Context, executionID string) (string, bool) {
	o.mu.Lock()
	if entry, ok := o.executionsByID[executionID]; ok {
		tid := entry.rec.TenantID
		o.mu.Unlock()
		return tid, true
	}
	o.mu.Unlock()
	if o.pgExec != nil {
		if rec, err := o.pgExec.Get(ctx, executionID); err == nil {
			return rec.TenantID, true
		}
	}
	return "", false
}

type ExportedExecution struct {
	ExecutionID string                 `json:"execution_id"`
	Tool        string                 `json:"tool"`
	State       State                  `json:"state"`
	Receipts    []proofs.SignedReceipt `json:"receipts"`
}

type AuditBundle struct {
	GeneratedAt string               `json:"generated_at"`
	Keys        []proofs.KeyDescriptor `json:"keys"`
	Executions  []ExportedExecution  `json:"executions"`
}

// ExportBundle packages recent receipts with the public keys needed to verify them offline.
func (o *Orchestrator) ExportBundle(limit int) AuditBundle {
	return o.ExportBundleForTenant("", limit)
}

func (o *Orchestrator) ExportBundleForTenant(tenantID string, limit int) AuditBundle {
	b := AuditBundle{
		GeneratedAt: time.Now().UTC().Format(time.RFC3339),
		Keys:        o.PublicKeys(),
		Executions:  []ExportedExecution{},
	}
	for _, ex := range o.ListExecutionsFiltered(ListFilter{Tenant: tenantID, Limit: limit}) {
		receipts, _ := o.GetReceipts(ex.ExecutionID)
		b.Executions = append(b.Executions, ExportedExecution{
			ExecutionID: ex.ExecutionID,
			Tool:        ex.Tool,
			State:       ex.State,
			Receipts:    receipts,
		})
	}
	return b
}

// StartApprovalSweeper denies escalations that outlived DETENT_APPROVAL_TTL_HOURS.
func (o *Orchestrator) StartApprovalSweeper(ctx context.Context) {
	if o.pgExec == nil {
		return
	}
	go func() {
		t := time.NewTicker(time.Minute)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				if n, err := o.pgExec.ExpireApprovals(ctx); err == nil && n > 0 {
					slog.Info("expired stale approvals", "count", n)
				}
			}
		}
	}()
}
