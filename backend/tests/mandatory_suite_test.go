package tests

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/detent-dev/detent/internal/connectors"
	"github.com/detent-dev/detent/internal/connectors/reference"
	"github.com/detent-dev/detent/internal/execution/coordinator"
	"github.com/detent-dev/detent/internal/gateway"
	"github.com/detent-dev/detent/internal/identity"
	"github.com/detent-dev/detent/internal/policy"
	"github.com/detent-dev/detent/internal/proofs"
)

func newTestOrchestrator(t *testing.T) (*coordinator.Orchestrator, *reference.Adapter) {
	t.Helper()
	m, err := connectors.LoadManifestFile(filepath.Join("..", "manifests", "payouts-disburse.yaml"))
	if err != nil {
		t.Fatalf("load manifest: %v", err)
	}
	pol, err := policy.LoadPolicyFile(filepath.Join("..", "manifests", "payout-control.yaml"))
	if err != nil {
		t.Fatalf("load policy: %v", err)
	}
	secret := []byte("test-hmac-secret")
	adapter := reference.NewAdapter(secret)
	orch, err := coordinator.NewOrchestrator(m, pol, policy.NewMemoryParamStore(), adapter, secret)
	if err != nil {
		t.Fatalf("new orchestrator: %v", err)
	}
	return orch, adapter
}

// Scenario 3: External system mutates ERP state before RESERVING conditional write lands.
func TestScenario3FencedETagRejectionBeforeSigning(t *testing.T) {
	orch, adapter := newTestOrchestrator(t)
	orch.BeforePreCommitHook = func(invoiceID string) {
		adapter.MutateInvoiceExternally(invoiceID, "cancelled", "etag_mutated_externally")
	}

	out, err := orch.Execute(context.Background(), coordinator.ExecuteCommand{
		Caller:         identity.CallerContext{TenantID: "ten_1", AgentID: "ap_agent", PrincipalID: "req_1"},
		Tool:           "payouts.disburse_invoice",
		IdempotencyKey: "idem_s3",
		Input: map[string]any{
			"invoice_id":   "inv_1001",
			"recipient":    "vendor_acme_01",
			"amount_minor": int64(40000),
		},
	})
	if err != nil {
		t.Fatalf("Execute returned unexpected error: %v", err)
	}
	if out.State != coordinator.StateRefused || out.Verdict != policy.VerdictRefuse {
		t.Fatalf("expected REFUSED/REFUSE on ETag mismatch, got state=%s verdict=%s", out.State, out.Verdict)
	}
	if out.OutcomeReceipt != nil {
		t.Fatal("expected no outcome receipt when pre-commit reservation fails")
	}
}

// Scenario 5: Approval sits in AWAITING_APPROVAL while external ERP state changes -> RE_EVALUATING catches it.
func TestScenario5PostApprovalReEvaluationCatchesDrift(t *testing.T) {
	orch, adapter := newTestOrchestrator(t)

	// Amount > $500 autonomous ceiling -> ESCALATE -> AWAITING_APPROVAL
	out1, err := orch.Execute(context.Background(), coordinator.ExecuteCommand{
		Caller:         identity.CallerContext{TenantID: "ten_1", AgentID: "ap_agent", PrincipalID: "req_1"},
		Tool:           "payouts.disburse_invoice",
		IdempotencyKey: "idem_s5",
		Input: map[string]any{
			"invoice_id":   "inv_1001",
			"recipient":    "vendor_acme_01",
			"amount_minor": int64(120000),
		},
	})
	if err != nil || out1.State != coordinator.StateAwaitingApproval {
		t.Fatalf("expected AWAITING_APPROVAL, got %+v err=%v", out1, err)
	}

	// While waiting for approval, ERP marks invoice disputed/cancelled!
	adapter.MutateInvoiceExternally("inv_1001", "disputed", "etag_v2")

	// Human approves -> transitions to RE_EVALUATING -> fetches fresh ERP state -> DENIED!
	out2, err := orch.SubmitApproval(context.Background(), coordinator.ApprovalCommand{
		ApprovalID:  "appr_s5",
		ExecutionID: out1.ExecutionID,
		SessionID:   "sess_s5",
		ApproverID:  "treasury_lead",
		Decision:    "APPROVED",
	})
	if err != nil {
		t.Fatalf("SubmitApproval error: %v", err)
	}
	if out2.State != coordinator.StateDenied || out2.Verdict != policy.VerdictDeny {
		t.Fatalf("expected RE_EVALUATING to catch mutated ERP state and DENY, got state=%s verdict=%s", out2.State, out2.Verdict)
	}
}

// Scenario 6: Upstream executes payout then HTTP response times out -> UNKNOWN_OUTCOME -> Reconcile -> COMMITTED.
func TestScenario6UpstreamTimeoutReconciliation(t *testing.T) {
	orch, adapter := newTestOrchestrator(t)
	adapter.SimulateTimeoutAfterCommit = true

	out, err := orch.Execute(context.Background(), coordinator.ExecuteCommand{
		Caller:         identity.CallerContext{TenantID: "ten_1", AgentID: "ap_agent", PrincipalID: "req_1"},
		Tool:           "payouts.disburse_invoice",
		IdempotencyKey: "idem_s6",
		Input: map[string]any{
			"invoice_id":   "inv_2002",
			"recipient":    "vendor_acme_01",
			"amount_minor": int64(40000),
		},
	})
	if err != nil {
		t.Fatalf("Execute error: %v", err)
	}
	if out.State != coordinator.StateCommitted || out.UpstreamRef == "" {
		t.Fatalf("expected reconciled COMMITTED with upstream ref, got %+v", out)
	}
	if out.DecisionReceipt == nil || out.OutcomeReceipt == nil {
		t.Fatal("expected paired Decision and Outcome receipts after reconciliation")
	}
	if err := proofs.VerifyPairLayer1(*out.DecisionReceipt, *out.OutcomeReceipt, orch.GatePub, orch.ExecPub); err != nil {
		t.Fatalf("VerifyPairLayer1 failed: %v", err)
	}
}

// End-to-End HTTP + Dynamic Policy Params + MCP 2026-07-28 Gateway test.
func TestGatewayHTTPDynamicParamsAndMCP(t *testing.T) {
	orch, _ := newTestOrchestrator(t)
	h := gateway.NewHandler(orch)

	// 1. Dynamically update policy params (raise autonomous ceiling to $1,500) without redeploying.
	paramBody := `{"tenant_id":"default","mode":"enforce","updated_by":"cfo","params":{"autonomous_ceiling_minor":150000,"vendor_30d_cap_minor":5000000,"approvers":["treasury-ops"]}}`
	req := httptest.NewRequest(http.MethodPut, "/v1/policies/POL-BOUNDED-PAYOUT@v1/params", bytes.NewBufferString(paramBody))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("PUT policy params failed: %d %s", rec.Code, rec.Body.String())
	}

	// 2. Call via MCP 2026-07-28 JSON-RPC tools/call for $1,200 (now under $1,500 ceiling -> COMMITTED!).
	mcpBody := `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"payouts.disburse_invoice","idempotency_key":"idem_mcp_1","arguments":{"invoice_id":"inv_1001","recipient":"vendor_acme_01","amount_minor":120000}}}`
	mcpReq := httptest.NewRequest(http.MethodPost, "/mcp", bytes.NewBufferString(mcpBody))
	mcpRec := httptest.NewRecorder()
	h.ServeHTTP(mcpRec, mcpReq)
	if mcpRec.Code != http.StatusOK {
		t.Fatalf("POST /mcp failed: %d %s", mcpRec.Code, mcpRec.Body.String())
	}

	var rpcResp struct {
		Result coordinator.ExecuteOutcome `json:"result"`
		Error  any                        `json:"error"`
	}
	if err := json.Unmarshal(mcpRec.Body.Bytes(), &rpcResp); err != nil {
		t.Fatalf("decode mcp response: %v", err)
	}
	if rpcResp.Error != nil || rpcResp.Result.State != coordinator.StateCommitted {
		t.Fatalf("expected MCP COMMITTED under dynamic $1,500 ceiling, got err=%v result=%+v", rpcResp.Error, rpcResp.Result)
	}
}
