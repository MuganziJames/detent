package tests

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/detent-dev/detent/internal/connectors"
	"github.com/detent-dev/detent/internal/connectors/reference"
	"github.com/detent-dev/detent/internal/execution/coordinator"
	"github.com/detent-dev/detent/internal/gateway"
	"github.com/detent-dev/detent/internal/notifications"
	"github.com/detent-dev/detent/internal/policy"
)

func TestMultiToolRoutingCompensationAndSignedWebhooks(t *testing.T) {
	payoutManifest, err := connectors.LoadManifestFile(filepath.Join("..", "manifests", "payouts-disburse.yaml"))
	if err != nil {
		t.Fatalf("load payout manifest: %v", err)
	}
	payoutPol, err := policy.LoadPolicyFile(filepath.Join("..", "manifests", "payout-control.yaml"))
	if err != nil {
		t.Fatalf("load payout policy: %v", err)
	}
	refundManifest, err := connectors.LoadManifestFile(filepath.Join("..", "manifests", "refunds-issue.yaml"))
	if err != nil {
		t.Fatalf("load refund manifest: %v", err)
	}
	refundPol, err := policy.LoadPolicyFile(filepath.Join("..", "manifests", "refund-control.yaml"))
	if err != nil {
		t.Fatalf("load refund policy: %v", err)
	}

	webhookSecret := []byte("whsec_test_123")
	var mu sync.Mutex
	var received []notifications.Event
	var sigVerified int

	webhookSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		sig := r.Header.Get("X-Detent-Signature")
		if notifications.VerifySignature(webhookSecret, body, sig) {
			mu.Lock()
			sigVerified++
			mu.Unlock()
		}
		var ev notifications.Event
		_ = json.Unmarshal(body, &ev)
		mu.Lock()
		received = append(received, ev)
		mu.Unlock()
		w.WriteHeader(http.StatusOK)
	}))
	defer webhookSrv.Close()

	secret := []byte("test-hmac-secret")
	adapter := reference.NewAdapter(secret)
	orch, err := coordinator.NewOrchestrator(payoutManifest, payoutPol, policy.NewMemoryParamStore(), adapter, secret)
	if err != nil {
		t.Fatalf("new orchestrator: %v", err)
	}
	orch.RegisterTool(refundManifest, refundPol)
	orch.SetNotifier(notifications.NewWebhookNotifier(webhookSrv.URL, webhookSecret))

	srv := httptest.NewServer(gateway.NewHandler(orch))
	defer srv.Close()

	// 1. GET /v1/manifests lists both tools.
	resp, err := http.Get(srv.URL + "/v1/manifests")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /v1/manifests failed: %v", err)
	}
	var manResp struct {
		Manifests []connectors.ToolManifest `json:"manifests"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&manResp)
	resp.Body.Close()
	if len(manResp.Manifests) != 2 {
		t.Fatalf("expected 2 manifests, got %d", len(manResp.Manifests))
	}

	// 2. Execute compensatable refund ($100 <= $250 refund ceiling -> COMMITTED).
	refundBody := `{"caller":{"tenant_id":"default","agent_id":"support_agent","principal_id":"req_1"},"tool":"refunds.issue_refund","idempotency_key":"ref_1","input":{"invoice_id":"inv_1001","recipient":"vendor_acme_01","amount_minor":10000}}`
	resp, err = http.Post(srv.URL+"/v1/execute", "application/json", bytes.NewBufferString(refundBody))
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("refund execute failed: %v", err)
	}
	var refundOut coordinator.ExecuteOutcome
	_ = json.NewDecoder(resp.Body).Decode(&refundOut)
	resp.Body.Close()
	if refundOut.State != coordinator.StateCommitted {
		t.Fatalf("expected COMMITTED refund, got %s", refundOut.State)
	}

	// 3. Compensate the committed refund -> COMPENSATED + signed webhook emitted.
	resp, err = http.Post(srv.URL+"/v1/executions/"+refundOut.ExecutionID+"/compensate", "application/json", bytes.NewBufferString(`{"reason":"customer_cancelled"}`))
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("compensate refund failed: status=%d err=%v", resp.StatusCode, err)
	}
	var compOut coordinator.ExecuteOutcome
	_ = json.NewDecoder(resp.Body).Decode(&compOut)
	resp.Body.Close()
	if compOut.State != coordinator.StateCompensated {
		t.Fatalf("expected COMPENSATED, got %s", compOut.State)
	}

	// 4. Execute irreversible payout ($400 -> COMMITTED) and verify compensation is rejected (409 Conflict).
	payoutBody := `{"caller":{"tenant_id":"default","agent_id":"ap_agent","principal_id":"req_1"},"tool":"payouts.disburse_invoice","idempotency_key":"pay_irrev_1","input":{"invoice_id":"inv_2002","recipient":"vendor_acme_01","amount_minor":40000}}`
	resp, err = http.Post(srv.URL+"/v1/execute", "application/json", bytes.NewBufferString(payoutBody))
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("payout execute failed: %v", err)
	}
	var payoutOut coordinator.ExecuteOutcome
	_ = json.NewDecoder(resp.Body).Decode(&payoutOut)
	resp.Body.Close()

	resp, err = http.Post(srv.URL+"/v1/executions/"+payoutOut.ExecutionID+"/compensate", "application/json", bytes.NewBufferString(`{"reason":"oops"}`))
	if err != nil {
		t.Fatalf("compensate irreversible call failed: %v", err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 Conflict when compensating irreversible payout, got %d", resp.StatusCode)
	}

	// 5. Trigger an escalation ($300 refund > $250 ceiling) and verify signed webhook delivery.
	escBody := `{"caller":{"tenant_id":"default","agent_id":"support_agent","principal_id":"req_1"},"tool":"refunds.issue_refund","idempotency_key":"ref_esc_1","input":{"invoice_id":"inv_1001","recipient":"vendor_acme_01","amount_minor":30000}}`
	resp, err = http.Post(srv.URL+"/v1/execute", "application/json", bytes.NewBufferString(escBody))
	if err != nil || resp.StatusCode != http.StatusAccepted {
		t.Fatalf("expected 202 Accepted for escalated refund, got status=%d err=%v", resp.StatusCode, err)
	}
	resp.Body.Close()

	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		mu.Lock()
		ok := len(received) >= 2 && sigVerified >= 2
		mu.Unlock()
		if ok {
			break
		}
		time.Sleep(15 * time.Millisecond)
	}

	mu.Lock()
	defer mu.Unlock()
	if len(received) < 2 || sigVerified < 2 {
		t.Fatalf("expected >=2 HMAC-verified webhook events (compensated + awaiting_approval), got received=%d verified=%d", len(received), sigVerified)
	}
}
