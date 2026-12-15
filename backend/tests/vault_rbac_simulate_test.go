package tests

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/detent-dev/detent/internal/connectors"
	"github.com/detent-dev/detent/internal/connectors/httpadapter"
	"github.com/detent-dev/detent/internal/connectors/reference"
	"github.com/detent-dev/detent/internal/execution/coordinator"
	"github.com/detent-dev/detent/internal/gateway"
	"github.com/detent-dev/detent/internal/policy"
	"github.com/detent-dev/detent/internal/vault"
)

func TestVaultAES256GCMInjectionProbeAndRevocationFailClosed(t *testing.T) {
	masterKey, _, err := vault.LoadOrGenerateMasterKey("UNSET_TEST_VAULT_KEY")
	if err != nil {
		t.Fatalf("keygen: %v", err)
	}
	vStore, err := vault.NewStore(nil, masterKey)
	if err != nil {
		t.Fatalf("new vault store: %v", err)
	}

	var gotAuthHeader string
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuthHeader = r.Header.Get("Authorization")
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"id":"pay_vault_1","status":"executed"}`))
	}))
	defer upstream.Close()

	ctx := context.Background()
	status, err := vStore.Upsert(ctx, vault.UpsertInput{
		TenantID:    "default",
		ConnectorID: "payments-rail",
		DisplayName: "Payments Rail",
		BaseURL:     upstream.URL,
		AuthType:    vault.AuthBearer,
		Plaintext:   "sk_live_super_secret_7f2c",
	})
	if err != nil {
		t.Fatalf("upsert credential: %v", err)
	}
	if status.MaskedPreview != "sk_live_••••7f2c" || status.KeyVersion != 1 {
		t.Fatalf("unexpected masked preview/version: %+v", status)
	}

	// Probe injects decrypted bearer token and succeeds.
	probeRes, err := vStore.Probe(ctx, "default", "payments-rail")
	if err != nil || !probeRes.OK || probeRes.StatusCode != 200 {
		t.Fatalf("expected healthy probe, got %+v err=%v", probeRes, err)
	}
	if gotAuthHeader != "Bearer sk_live_super_secret_7f2c" {
		t.Fatalf("expected injected bearer header, got %q", gotAuthHeader)
	}

	// httpadapter injects vault credential at flight time.
	adapter := httpadapter.New(httpadapter.Config{
		BaseURL:     upstream.URL,
		ConnectorID: "payments-rail",
		Vault:       vStore,
		ExecutePath: "/v1/payouts",
	})
	execRes, err := adapter.Execute(ctx, connectors.ExecuteRequest{
		TenantID:       "default",
		ExecutionID:    "exec_v1",
		IdempotencyKey: "idem_v1",
		Params:         map[string]any{"amount_minor": 1000},
	})
	if err != nil || execRes.UpstreamRef != "pay_vault_1" {
		t.Fatalf("vault-backed execute failed: %+v err=%v", execRes, err)
	}

	// Revoke credential -> httpadapter MUST fail closed before calling upstream.
	if err := vStore.Revoke(ctx, "default", "payments-rail"); err != nil {
		t.Fatalf("revoke failed: %v", err)
	}
	gotAuthHeader = ""
	_, err = adapter.Execute(ctx, connectors.ExecuteRequest{
		TenantID:       "default",
		ExecutionID:    "exec_v2",
		IdempotencyKey: "idem_v2",
		Params:         map[string]any{"amount_minor": 1000},
	})
	if !errors.Is(err, httpadapter.ErrCredentialUnavailable) {
		t.Fatalf("expected ErrCredentialUnavailable after revoke, got %v", err)
	}
	if gotAuthHeader != "" {
		t.Fatalf("revoked credential should never reach upstream")
	}
}

func TestRBACRoleIsolationRevocationAndRuleTraceSimulate(t *testing.T) {
	manifest, _ := connectors.LoadManifestFile(filepath.Join("..", "manifests", "payouts-disburse.yaml"))
	pol, _ := policy.LoadPolicyFile(filepath.Join("..", "manifests", "payout-control.yaml"))
	secret := []byte("rbac-test-secret")
	orch, err := coordinator.NewOrchestrator(manifest, pol, policy.NewMemoryParamStore(), reference.NewAdapter(secret), secret)
	if err != nil {
		t.Fatalf("new orch: %v", err)
	}
	srv := httptest.NewServer(gateway.NewHandler(orch))
	defer srv.Close()

	// Mint an execute-only key and an approve-only key.
	execKey, err := orch.KeyStore().Create(context.Background(), "default", "ap-bot", "execute")
	if err != nil {
		t.Fatalf("create execute key: %v", err)
	}
	apprKey, err := orch.KeyStore().Create(context.Background(), "default", "treasury-approver", "approve")
	if err != nil {
		t.Fatalf("create approve key: %v", err)
	}

	doReq := func(method, path, token, body string) *http.Response {
		req, _ := http.NewRequest(method, srv.URL+path, bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatalf("%s %s failed: %v", method, path, err)
		}
		return resp
	}

	// 1. execute-role key CAN call /v1/execute, but gets 403 on /v1/approvals and /v1/connectors/*/credential.
	r := doReq(http.MethodPost, "/v1/execute", execKey.PlaintextKey, `{"tool":"payouts.disburse_invoice","idempotency_key":"rbac_1","input":{"invoice_id":"inv_1001","recipient":"vendor_acme_01","amount_minor":10000}}`)
	r.Body.Close()
	if r.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for execute key on /v1/execute, got %d", r.StatusCode)
	}

	r = doReq(http.MethodPost, "/v1/approvals", execKey.PlaintextKey, `{"approval_id":"a1","execution_id":"e1","session_id":"s1","approver_id":"bot","decision":"APPROVED"}`)
	r.Body.Close()
	if r.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for execute key on /v1/approvals, got %d", r.StatusCode)
	}

	r = doReq(http.MethodPut, "/v1/connectors/payments-rail/credential", execKey.PlaintextKey, `{"secret":"sk_live_123456789"}`)
	r.Body.Close()
	if r.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for execute key on connector vault write, got %d", r.StatusCode)
	}

	// 2. approve-role key gets 403 on /v1/execute.
	r = doReq(http.MethodPost, "/v1/execute", apprKey.PlaintextKey, `{"tool":"payouts.disburse_invoice","idempotency_key":"rbac_2","input":{"invoice_id":"inv_1001","recipient":"vendor_acme_01","amount_minor":10000}}`)
	r.Body.Close()
	if r.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for approve key on /v1/execute, got %d", r.StatusCode)
	}

	// 3. Revoke execute key via DELETE /v1/api-keys/{id} -> next request fails with 401 Unauthorized.
	r = doReq(http.MethodDelete, "/v1/api-keys/"+execKey.KeyID, "", "")
	r.Body.Close()
	if r.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on DELETE /v1/api-keys, got %d", r.StatusCode)
	}
	r = doReq(http.MethodPost, "/v1/execute", execKey.PlaintextKey, `{"tool":"payouts.disburse_invoice","idempotency_key":"rbac_3","input":{"invoice_id":"inv_1001","recipient":"vendor_acme_01","amount_minor":10000}}`)
	r.Body.Close()
	if r.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 after key revocation, got %d", r.StatusCode)
	}

	// 4. Policy simulation with params_override returns rule_traces.
	r = doReq(http.MethodPost, "/v1/policies/simulate", "", `{"tool":"payouts.disburse_invoice","input":{"invoice_id":"inv_1001","recipient":"vendor_acme_01","amount_minor":60000},"params_override":{"autonomous_ceiling_minor":50000}}`)
	var simOut coordinator.SimulateResult
	_ = json.NewDecoder(r.Body).Decode(&simOut)
	r.Body.Close()
	if simOut.Verdict != policy.VerdictEscalate || len(simOut.RuleTraces) != 2 {
		t.Fatalf("expected ESCALATE with 2 rule traces, got %+v", simOut)
	}
}
