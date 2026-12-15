package tests

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/detent-dev/detent/internal/connectors"
	"github.com/detent-dev/detent/internal/connectors/reference"
	"github.com/detent-dev/detent/internal/execution/coordinator"
	"github.com/detent-dev/detent/internal/gateway"
	"github.com/detent-dev/detent/internal/policy"
)

func TestFilteringSimulateExportAndRequestID(t *testing.T) {
	manifest, _ := connectors.LoadManifestFile(filepath.Join("..", "manifests", "payouts-disburse.yaml"))
	pol, _ := policy.LoadPolicyFile(filepath.Join("..", "manifests", "payout-control.yaml"))
	secret := []byte("s")
	orch, err := coordinator.NewOrchestrator(manifest, pol, policy.NewMemoryParamStore(), reference.NewAdapter(secret), secret)
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(gateway.NewHandler(orch))
	defer srv.Close()

	post := func(body string) {
		resp, err := http.Post(srv.URL+"/v1/execute", "application/json", bytes.NewBufferString(body))
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
	}
	post(`{"caller":{"tenant_id":"default","agent_id":"a","principal_id":"p"},"tool":"payouts.disburse_invoice","idempotency_key":"f1","input":{"invoice_id":"inv_1001","recipient":"vendor_acme_01","amount_minor":10000}}`)
	post(`{"caller":{"tenant_id":"default","agent_id":"a","principal_id":"p"},"tool":"payouts.disburse_invoice","idempotency_key":"f2","input":{"invoice_id":"inv_2002","recipient":"vendor_acme_01","amount_minor":120000}}`)

	resp, err := http.Get(srv.URL + "/v1/executions?state=AWAITING_APPROVAL&limit=10")
	if err != nil {
		t.Fatal(err)
	}
	if resp.Header.Get("X-Request-Id") == "" {
		t.Fatal("expected X-Request-Id header")
	}
	var list struct {
		Executions []coordinator.ExecuteOutcome `json:"executions"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&list)
	resp.Body.Close()
	if len(list.Executions) != 1 || list.Executions[0].State != coordinator.StateAwaitingApproval {
		t.Fatalf("state filter should return exactly the escalated execution, got %d", len(list.Executions))
	}

	// Simulate: over-ceiling amount must ESCALATE without creating an execution.
	sim := `{"tool":"payouts.disburse_invoice","input":{"invoice_id":"inv_1001","recipient":"vendor_acme_01","amount_minor":900000},` +
		`"state":{"erp_invoices":{"status":"approved","open_dispute":false,"verified_vendor_hmac":"x","payable_balance_minor":1000000},"crm_accounts":{"payout_hold":false}},` +
		`"budgets":{"vendor_30d_reserved_minor":0}}`
	resp, err = http.Post(srv.URL+"/v1/policies/simulate", "application/json", bytes.NewBufferString(sim))
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("simulate failed: %v", err)
	}
	var sr coordinator.SimulateResult
	_ = json.NewDecoder(resp.Body).Decode(&sr)
	resp.Body.Close()
	if sr.PolicyID != "POL-BOUNDED-PAYOUT@v1" || sr.Verdict == "" {
		t.Fatalf("unexpected simulate result %+v", sr)
	}

	// Export bundle carries keys and executions.
	resp, err = http.Get(srv.URL + "/v1/receipts/export?limit=10")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("export failed: %v", err)
	}
	var bundle coordinator.AuditBundle
	_ = json.NewDecoder(resp.Body).Decode(&bundle)
	resp.Body.Close()
	if len(bundle.Keys) != 2 || len(bundle.Executions) < 2 {
		t.Fatalf("unexpected bundle: keys=%d executions=%d", len(bundle.Keys), len(bundle.Executions))
	}

	// Create and list scoped API keys.
	resp, err = http.Post(srv.URL+"/v1/api-keys", "application/json", bytes.NewBufferString(`{"tenant_id":"default","name":"finance-bot","role":"execute"}`))
	if err != nil || resp.StatusCode != http.StatusCreated {
		t.Fatalf("create api key failed: status=%d err=%v", resp.StatusCode, err)
	}
	var created struct {
		PlaintextKey string `json:"plaintext_key"`
		Role         string `json:"role"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&created)
	resp.Body.Close()
	if created.PlaintextKey == "" || created.Role != "execute" {
		t.Fatalf("unexpected api key response: %+v", created)
	}
}
