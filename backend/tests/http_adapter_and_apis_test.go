package tests

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"github.com/detent-dev/detent/internal/vault"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strconv"
	"testing"

	"github.com/detent-dev/detent/internal/connectors"
	"github.com/detent-dev/detent/internal/connectors/httpadapter"
	"github.com/detent-dev/detent/internal/connectors/reference"
	"github.com/detent-dev/detent/internal/execution/coordinator"
	"github.com/detent-dev/detent/internal/gateway"
	"github.com/detent-dev/detent/internal/policy"
	"github.com/detent-dev/detent/internal/proofs"
)

func TestHTTPAdapterFetchExecuteReconcileAndETagFence(t *testing.T) {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1/invoices/{id}", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("ETag", `"etag_v7"`)
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"invoice_id":            r.PathValue("id"),
			"status":                "approved",
			"payable_balance_minor": 120000,
		})
	})
	mux.HandleFunc("PUT /v1/invoices/{id}/lock", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("If-Match") != "etag_v7" {
			w.WriteHeader(http.StatusPreconditionFailed)
			return
		}
		w.Header().Set("ETag", `"etag_v8"`)
		w.WriteHeader(http.StatusOK)
	})
	mux.HandleFunc("POST /v1/payouts", func(w http.ResponseWriter, r *http.Request) {
		switch r.Header.Get("Idempotency-Key") {
		case "idem_422":
			w.WriteHeader(http.StatusUnprocessableEntity)
			_, _ = w.Write([]byte(`{"error":"invalid_iban"}`))
		case "idem_503":
			w.WriteHeader(http.StatusServiceUnavailable)
		default:
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "pay_live_99", "status": "executed"})
		}
	})
	mux.HandleFunc("GET /v1/payouts/by-key/{key}", func(w http.ResponseWriter, r *http.Request) {
		if r.PathValue("key") == "idem_503" {
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "pay_reconciled_503", "status": "executed"})
			return
		}
		w.WriteHeader(http.StatusNotFound)
	})

	upstream := httptest.NewServer(mux)
	defer upstream.Close()

	adapter := httpadapter.New(httpadapter.Config{
		BaseURL: upstream.URL,
		StateURLTemplates: map[string]string{
			"erp_invoices": "/v1/invoices/{resource_id}",
		},
		ExecutePath:       "/v1/payouts",
		ReconcileTemplate: "/v1/payouts/by-key/{idempotency_key}",
	})

	ctx := context.Background()
	st, err := adapter.FetchState(ctx, connectors.FetchStateRequest{
		TenantID:   "t1",
		SourceID:   "erp_invoices",
		ResourceID: "inv_9",
	})
	if err != nil {
		t.Fatalf("FetchState failed: %v", err)
	}
	if st.Version != "etag_v7" {
		t.Fatalf("expected etag_v7, got %s", st.Version)
	}

	// Conditional ETag lock succeeds with matching ETag and fails with stale ETag.
	newETag, err := adapter.LockConditional(ctx, "t1", "/v1/invoices/inv_9/lock", "etag_v7", map[string]any{"status": "payout_locked"})
	if err != nil || newETag != "etag_v8" {
		t.Fatalf("expected etag_v8 lock, got %q err=%v", newETag, err)
	}
	if _, err := adapter.LockConditional(ctx, "t1", "/v1/invoices/inv_9/lock", "etag_old", nil); !errors.Is(err, httpadapter.ErrPreconditionFailed) {
		t.Fatalf("expected ErrPreconditionFailed, got %v", err)
	}

	// Deterministic 422 vs uncertain 503 classification.
	_, err = adapter.Execute(ctx, connectors.ExecuteRequest{TenantID: "t1", ExecutionID: "e1", IdempotencyKey: "idem_422", Params: map[string]any{"amount": 100}})
	if !errors.Is(err, httpadapter.ErrDeterministicReject) {
		t.Fatalf("expected ErrDeterministicReject for 422, got %v", err)
	}
	_, err = adapter.Execute(ctx, connectors.ExecuteRequest{TenantID: "t1", ExecutionID: "e2", IdempotencyKey: "idem_503", Params: map[string]any{"amount": 100}})
	if !errors.Is(err, httpadapter.ErrUncertainOutcome) {
		t.Fatalf("expected ErrUncertainOutcome for 503, got %v", err)
	}

	// Reconcile recovers the 503 payout without double-paying.
	rec, err := adapter.Reconcile(ctx, "t1", "idem_503")
	if err != nil || !rec.Found || rec.UpstreamRef != "pay_reconciled_503" {
		t.Fatalf("expected reconciled payout, got %+v err=%v", rec, err)
	}

	// Happy path Execute.
	okRes, err := adapter.Execute(ctx, connectors.ExecuteRequest{TenantID: "t1", ExecutionID: "e3", IdempotencyKey: "idem_ok", Params: map[string]any{"amount": 100}})
	if err != nil || okRes.UpstreamRef != "pay_live_99" {
		t.Fatalf("expected pay_live_99, got %+v err=%v", okRes, err)
	}
}

func TestGatewayKeysManifestsPolicyGetAndReceiptVerify(t *testing.T) {
	manifest, err := connectors.LoadManifestFile(filepath.Join("..", "manifests", "payouts-disburse.yaml"))
	if err != nil {
		t.Fatalf("load manifest: %v", err)
	}
	pol, err := policy.LoadPolicyFile(filepath.Join("..", "manifests", "payout-control.yaml"))
	if err != nil {
		t.Fatalf("load policy: %v", err)
	}
	secret := []byte("test-secret")
	orch, err := coordinator.NewOrchestrator(manifest, pol, policy.NewMemoryParamStore(), reference.NewAdapter(secret), secret)
	if err != nil {
		t.Fatalf("new orch: %v", err)
	}

	// Test persistent key loading via base64 seed.
	_, gatePriv, _ := ed25519.GenerateKey(rand.Reader)
	_, execPriv, _ := ed25519.GenerateKey(rand.Reader)
	pub, parsedPriv, err := proofs.ParseEd25519PrivateKeyB64(base64.StdEncoding.EncodeToString(gatePriv.Seed()))
	if err != nil || !bytes.Equal(pub, gatePriv.Public().(ed25519.PublicKey)) {
		t.Fatalf("ParseEd25519PrivateKeyB64 failed: %v", err)
	}
	orch.SetSigningKeys(parsedPriv, execPriv)

	srv := httptest.NewServer(gateway.NewHandler(orch))
	defer srv.Close()

	// 1. GET /v1/keys returns both separated public keys.
	resp, err := http.Get(srv.URL + "/v1/keys")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /v1/keys failed: %v", err)
	}
	var keysPayload struct {
		Keys []proofs.KeyDescriptor `json:"keys"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&keysPayload)
	resp.Body.Close()
	if len(keysPayload.Keys) != 2 {
		t.Fatalf("expected 2 signing keys, got %d", len(keysPayload.Keys))
	}

	// 2. GET /v1/manifests returns active manifest.
	resp, err = http.Get(srv.URL + "/v1/manifests")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /v1/manifests failed: %v", err)
	}
	resp.Body.Close()

	// 3. GET /v1/policies/POL-BOUNDED-PAYOUT@v1/params returns defaults before any override.
	resp, err = http.Get(srv.URL + "/v1/policies/POL-BOUNDED-PAYOUT@v1/params")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("GET policy params failed: %v", err)
	}
	var ov policy.ParamOverride
	_ = json.NewDecoder(resp.Body).Decode(&ov)
	resp.Body.Close()
	if ov.PolicyID != "POL-BOUNDED-PAYOUT@v1" {
		t.Fatalf("unexpected policy override: %+v", ov)
	}

	// 4. Execute a payout and verify its DecisionReceipt via POST /v1/receipts/verify.
	execBody := `{"caller":{"tenant_id":"default","agent_id":"ap_1","principal_id":"req_1"},"tool":"payouts.disburse_invoice","idempotency_key":"verify_test_1","input":{"invoice_id":"inv_1001","recipient":"vendor_acme_01","amount_minor":30000}}`
	resp, err = http.Post(srv.URL+"/v1/execute", "application/json", bytes.NewBufferString(execBody))
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("POST /v1/execute failed: %v", err)
	}
	var out coordinator.ExecuteOutcome
	_ = json.NewDecoder(resp.Body).Decode(&out)
	resp.Body.Close()
	if out.DecisionReceipt == nil {
		t.Fatalf("expected decision receipt")
	}

	rawReceipt, _ := json.Marshal(out.DecisionReceipt)
	resp, err = http.Post(srv.URL+"/v1/receipts/verify", "application/json", bytes.NewReader(rawReceipt))
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("POST /v1/receipts/verify failed: %v", err)
	}
	var ver struct {
		Valid bool `json:"valid"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&ver)
	resp.Body.Close()
	if !ver.Valid {
		t.Fatalf("expected valid=true from /v1/receipts/verify")
	}

	// Tamper 1 byte -> verify returns valid=false.
	tampered := *out.DecisionReceipt
	tampered.CanonicalJSON = append(append([]byte{}, tampered.CanonicalJSON...), ' ')
	rawTampered, _ := json.Marshal(tampered)
	resp, err = http.Post(srv.URL+"/v1/receipts/verify", "application/json", bytes.NewReader(rawTampered))
	if err != nil {
		t.Fatalf("POST /v1/receipts/verify tampered failed: %v", err)
	}
	_ = json.NewDecoder(resp.Body).Decode(&ver)
	resp.Body.Close()
	if ver.Valid {
		t.Fatalf("expected tampered receipt to fail verification")
	}
}

func TestGatewayHTTPPayoutAfterApproval(t *testing.T) {
	secret := []byte("test-secret")
	manifest, err := connectors.LoadManifestFile("../manifests/payouts-disburse.yaml")
	if err != nil {
		t.Fatal(err)
	}
	pol, err := policy.LoadPolicyFile("../manifests/payout-control.yaml")
	if err != nil {
		t.Fatal(err)
	}
	store, err := vault.NewStore(nil, make([]byte, 32))
	if err != nil {
		t.Fatal(err)
	}
	_, err = store.Upsert(context.Background(), vault.UpsertInput{TenantID: "default", ConnectorID: manifest.Adapter, AuthType: vault.AuthBearer, Plaintext: "test-payment-key"})
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /invoices/inv_1", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("ETag", strconv.Quote("v1"))
		json.NewEncoder(w).Encode(map[string]any{"status": "approved", "open_dispute": false, "verified_vendor_hmac": proofs.KeyedHMAC(secret, "vendor"), "payable_balance_minor": 100000})
	})
	mux.HandleFunc("GET /accounts/acct_acme_01", func(w http.ResponseWriter, r *http.Request) {
		json.NewEncoder(w).Encode(map[string]bool{"payout_hold": false})
	})
	mux.HandleFunc("PUT /invoices/inv_1/lock", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("If-Match") != strconv.Quote("v1") {
			w.WriteHeader(412)
			return
		}
		w.Header().Set("ETag", strconv.Quote("v2"))
	})
	mux.HandleFunc("POST /payouts", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Idempotency-Key") != "request-1" {
			t.Error("missing payout idempotency key")
		}
		json.NewEncoder(w).Encode(map[string]string{"id": "upstream-payment"})
	})
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer test-payment-key" {
			w.WriteHeader(401)
			return
		}
		mux.ServeHTTP(w, r)
	}))
	defer upstream.Close()
	adapter := httpadapter.New(httpadapter.Config{BaseURL: upstream.URL, ConnectorID: manifest.Adapter, Vault: store, ExecutePath: "/payouts", LockTemplate: "/invoices/{resource_id}/lock", StateURLTemplates: map[string]string{"erp_invoices": "/invoices/{resource_id}", "crm_accounts": "/accounts/{resource_id}"}})
	orch, err := coordinator.NewOrchestrator(manifest, pol, nil, adapter, secret)
	if err != nil {
		t.Fatal(err)
	}
	handler := gateway.NewHandler(orch)
	post := func(path string, payload any) coordinator.ExecuteOutcome {
		t.Helper()
		body, err := json.Marshal(payload)
		if err != nil {
			t.Fatal(err)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, httptest.NewRequest("POST", path, bytes.NewReader(body)))
		var out coordinator.ExecuteOutcome
		if w.Code >= 300 {
			t.Fatalf("%s: %s", path, w.Body.String())
		}
		if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		return out
	}
	pending := post("/v1/execute", map[string]any{"tool": manifest.Tool, "idempotency_key": "request-1", "input": map[string]any{"invoice_id": "inv_1", "amount_minor": 80000, "recipient": "vendor"}})
	if pending.State != coordinator.StateAwaitingApproval || pending.ExpiresAt == nil || !bytes.Contains(pending.Input, []byte("recipient_hmac")) {
		t.Fatalf("unexpected pending payout: %+v", pending)
	}
	out := post("/v1/approvals", coordinator.ApprovalCommand{ExecutionID: pending.ExecutionID, ApprovalID: "approval-1", SessionID: "session-1", ApproverID: "reviewer", Decision: "APPROVED", Reason: "Matched invoice"})
	if out.State != coordinator.StateCommitted || out.UpstreamRef != "upstream-payment" || out.ApprovalReason != "Matched invoice" {
		t.Fatalf("unexpected approved payout: %+v", out)
	}
}
