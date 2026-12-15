package tests

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/detent-dev/detent/internal/connectors"
	"github.com/detent-dev/detent/internal/connectors/httpadapter"
	"github.com/detent-dev/detent/internal/connectors/reference"
	"github.com/detent-dev/detent/internal/db"
	"github.com/detent-dev/detent/internal/execution/coordinator"
	"github.com/detent-dev/detent/internal/gateway"
	"github.com/detent-dev/detent/internal/policy"
	"github.com/detent-dev/detent/internal/vault"
)

func TestSecurityMCPRBACApproverBindingAndCrossTenantIDOR(t *testing.T) {
	payoutMan, _ := connectors.LoadManifestFile(filepath.Join("..", "manifests", "payouts-disburse.yaml"))
	payoutPol, _ := policy.LoadPolicyFile(filepath.Join("..", "manifests", "payout-control.yaml"))
	refundMan, _ := connectors.LoadManifestFile(filepath.Join("..", "manifests", "refunds-issue.yaml"))
	refundPol, _ := policy.LoadPolicyFile(filepath.Join("..", "manifests", "refund-control.yaml"))

	secret := []byte("sec-isolation-secret")
	orch, err := coordinator.NewOrchestrator(payoutMan, payoutPol, policy.NewMemoryParamStore(), reference.NewAdapter(secret), secret)
	if err != nil {
		t.Fatalf("new orch: %v", err)
	}
	orch.RegisterTool(refundMan, refundPol)

	srv := httptest.NewServer(gateway.NewHandler(orch))
	defer srv.Close()

	ctx := context.Background()
	// Tenant A keys
	tenantAAdmin, _ := orch.KeyStore().CreateScoped(ctx, "tenant_a", "alice-admin", "admin", "alice", nil)
	tenantAExecScoped, _ := orch.KeyStore().CreateScoped(ctx, "tenant_a", "refund-bot", "execute", "bot-a", []string{"refunds.issue_refund"})
	tenantAApprover, _ := orch.KeyStore().CreateScoped(ctx, "tenant_a", "bob-approver", "approve", "bob", nil)
	// Tenant B admin key (must NEVER read or mutate tenant_a resources)
	tenantBAdmin, _ := orch.KeyStore().CreateScoped(ctx, "tenant_b", "mallory-admin", "admin", "mallory", nil)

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

	// 1. MCP tools/call rejects approve-only key with 403 Forbidden.
	r := doReq(http.MethodPost, "/mcp", tenantAApprover.PlaintextKey, `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"refunds.issue_refund","idempotency_key":"mcp_forbid_1","arguments":{"invoice_id":"inv_1001","recipient":"vendor_acme_01","amount_minor":5000}}}`)
	r.Body.Close()
	if r.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for approve-only key on POST /mcp tools/call, got %d", r.StatusCode)
	}

	// 2. MCP tools/list filters by allowed_tools for scoped execute key.
	r = doReq(http.MethodPost, "/mcp", tenantAExecScoped.PlaintextKey, `{"jsonrpc":"2.0","id":2,"method":"tools/list"}`)
	var mcpList struct {
		Result struct {
			Tools []map[string]any `json:"tools"`
		} `json:"result"`
	}
	_ = json.NewDecoder(r.Body).Decode(&mcpList)
	r.Body.Close()
	if len(mcpList.Result.Tools) != 1 || mcpList.Result.Tools[0]["name"] != "refunds.issue_refund" {
		t.Fatalf("expected MCP tools/list filtered to refunds.issue_refund only, got %+v", mcpList.Result.Tools)
	}

	// 3. ApproverID spoofing blocked: alice-admin executes an escalated payout, then tries to self-approve by spoofing approver_id="someone_else".
	r = doReq(http.MethodPost, "/v1/execute", tenantAAdmin.PlaintextKey, `{"tool":"payouts.disburse_invoice","idempotency_key":"spoof_1","input":{"invoice_id":"inv_2002","recipient":"vendor_acme_01","amount_minor":120000}}`)
	var escOut coordinator.ExecuteOutcome
	_ = json.NewDecoder(r.Body).Decode(&escOut)
	r.Body.Close()
	if r.StatusCode != http.StatusAccepted || escOut.State != coordinator.StateAwaitingApproval {
		t.Fatalf("expected 202 AWAITING_APPROVAL, got status=%d state=%s", r.StatusCode, escOut.State)
	}

	r = doReq(http.MethodPost, "/v1/approvals", tenantAAdmin.PlaintextKey, `{"approval_id":"appr_spoof","execution_id":"`+escOut.ExecutionID+`","session_id":"s1","approver_id":"fake_other_person","decision":"APPROVED"}`)
	r.Body.Close()
	if r.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 Conflict (self-approval blocked even with spoofed approver_id), got %d", r.StatusCode)
	}

	// 4. Cross-tenant IDOR checks: tenant_b admin gets 404 on tenant_a execution/receipts/timeline/approval/compensate.
	for _, tc := range []struct {
		method string
		path   string
		body   string
	}{
		{http.MethodGet, "/v1/executions/" + escOut.ExecutionID, ""},
		{http.MethodGet, "/v1/receipts/" + escOut.ExecutionID, ""},
		{http.MethodGet, "/v1/executions/" + escOut.ExecutionID + "/timeline", ""},
		{http.MethodPost, "/v1/executions/" + escOut.ExecutionID + "/compensate", `{"reason":"idor"}`},
		{http.MethodPost, "/v1/approvals", `{"approval_id":"appr_idor","execution_id":"` + escOut.ExecutionID + `","session_id":"s1","approver_id":"mallory","decision":"APPROVED"}`},
	} {
		resp := doReq(tc.method, tc.path, tenantBAdmin.PlaintextKey, tc.body)
		resp.Body.Close()
		if resp.StatusCode != http.StatusNotFound {
			t.Fatalf("cross-tenant IDOR %s %s expected 404, got %d", tc.method, tc.path, resp.StatusCode)
		}
	}

	// 5. handleListAPIKeys enforces admin role (403 for execute key) and pins tenant_id (tenant_b cannot list tenant_a keys).
	r = doReq(http.MethodGet, "/v1/api-keys?tenant_id=tenant_a", tenantAExecScoped.PlaintextKey, "")
	r.Body.Close()
	if r.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for execute key on GET /v1/api-keys, got %d", r.StatusCode)
	}

	r = doReq(http.MethodGet, "/v1/api-keys?tenant_id=tenant_a", tenantBAdmin.PlaintextKey, "")
	var listKeys struct {
		APIKeys []map[string]any `json:"api_keys"`
	}
	_ = json.NewDecoder(r.Body).Decode(&listKeys)
	r.Body.Close()
	for _, k := range listKeys.APIKeys {
		if k["tenant_id"] != "tenant_b" {
			t.Fatalf("tenant_b admin leaked key from another tenant: %+v", k)
		}
	}
}

func TestHTTPAdapterWeakETagStripping(t *testing.T) {
	var seenIfMatch string
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case http.MethodGet:
			w.Header().Set("ETag", `W/"v42"`)
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"status":"approved"}`))
		case http.MethodPut:
			seenIfMatch = r.Header.Get("If-Match")
			w.Header().Set("ETag", `W/"v43"`)
			w.WriteHeader(http.StatusOK)
		}
	}))
	defer upstream.Close()

	adapter := httpadapter.New(httpadapter.Config{
		BaseURL:           upstream.URL,
		StateURLTemplates: map[string]string{"erp_invoices": "/v1/invoices/{resource_id}"},
		LockTemplate:      "/v1/invoices/{resource_id}/lock",
	})

	st, err := adapter.FetchState(context.Background(), connectors.FetchStateRequest{
		TenantID: "default", SourceID: "erp_invoices", ResourceID: "inv_1",
	})
	if err != nil {
		t.Fatalf("FetchState: %v", err)
	}
	if st.Version != "v42" {
		t.Fatalf("expected stripped weak ETag v42, got %q", st.Version)
	}

	newTag, err := adapter.Lock(context.Background(), "default", "inv_1", st.Version)
	if err != nil {
		t.Fatalf("Lock: %v", err)
	}
	if seenIfMatch != `"v42"` {
		t.Fatalf("expected clean quoted If-Match \"v42\", got %q", seenIfMatch)
	}
	if newTag != "v43" {
		t.Fatalf("expected stripped returned ETag v43, got %q", newTag)
	}
}

func TestPostgresMigrations006To009RoundTrip(t *testing.T) {
	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" {
		t.Skip("DATABASE_URL not set; skipping live Postgres round-trip test")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	pool, err := db.Connect(ctx, dbURL)
	if err != nil {
		t.Fatalf("connect pg: %v", err)
	}
	defer pool.Close()

	if err := db.RunMigrations(ctx, pool, filepath.Join("..", "migrations")); err != nil {
		t.Fatalf("run migrations 001-009: %v", err)
	}

	manifest, _ := connectors.LoadManifestFile(filepath.Join("..", "manifests", "payouts-disburse.yaml"))
	pol, _ := policy.LoadPolicyFile(filepath.Join("..", "manifests", "payout-control.yaml"))
	secret := []byte("pg-roundtrip-secret")
	orch, err := coordinator.NewOrchestrator(manifest, pol, policy.NewPGParamStore(pool), reference.NewAdapter(secret), secret)
	if err != nil {
		t.Fatalf("new orch: %v", err)
	}
	orch.AttachPostgres(pool)

	// 1. Test api_keys NULL vs empty TEXT[] ('{}') vs populated TEXT[] scanning via pgx.
	tenant := "pg_rt_" + time.Now().Format("150405.000")
	kNull, err := orch.KeyStore().CreateScoped(ctx, tenant, "null-scope", "execute", "a1", nil)
	if err != nil {
		t.Fatalf("create nil-scope key: %v", err)
	}
	kEmpty, err := orch.KeyStore().CreateScoped(ctx, tenant, "empty-scope", "execute", "a2", []string{})
	if err != nil {
		t.Fatalf("create empty-scope key: %v", err)
	}
	kPop, err := orch.KeyStore().CreateScoped(ctx, tenant, "pop-scope", "execute", "a3", []string{"refunds.issue_refund"})
	if err != nil {
		t.Fatalf("create populated-scope key: %v", err)
	}

	gotNull, err := orch.KeyStore().LookupBearer(ctx, "Bearer "+kNull.PlaintextKey)
	if err != nil || gotNull.AllowedTools != nil {
		t.Fatalf("expected nil AllowedTools for SQL NULL, got %#v err=%v", gotNull.AllowedTools, err)
	}
	gotEmpty, err := orch.KeyStore().LookupBearer(ctx, "Bearer "+kEmpty.PlaintextKey)
	if err != nil || gotEmpty.AllowedTools == nil || len(gotEmpty.AllowedTools) != 0 {
		t.Fatalf("expected non-nil empty AllowedTools for SQL '{}', got %#v err=%v", gotEmpty.AllowedTools, err)
	}
	gotPop, err := orch.KeyStore().LookupBearer(ctx, "Bearer "+kPop.PlaintextKey)
	if err != nil || len(gotPop.AllowedTools) != 1 || gotPop.AllowedTools[0] != "refunds.issue_refund" {
		t.Fatalf("expected [refunds.issue_refund], got %#v err=%v", gotPop.AllowedTools, err)
	}

	// 2. Test vault_credentials AES-256-GCM Postgres round-trip (Upsert -> Resolve -> Revoke).
	masterKey, _, _ := vault.LoadOrGenerateMasterKey("UNSET_PG_TEST_KEY")
	vStore, err := vault.NewStore(pool, masterKey)
	if err != nil {
		t.Fatalf("new vault store: %v", err)
	}
	st, err := vStore.Upsert(ctx, vault.UpsertInput{
		TenantID:    tenant,
		ConnectorID: "erp-invoices",
		DisplayName: "ERP",
		AuthType:    vault.AuthBearer,
		Plaintext:   "sk_pg_roundtrip_9988",
	})
	if err != nil || !st.Configured || st.MaskedPreview != "sk_pg_••••9988" {
		t.Fatalf("pg vault upsert failed: %+v err=%v", st, err)
	}
	resolved, err := vStore.Resolve(ctx, tenant, "erp-invoices")
	if err != nil || resolved.HeaderValue != "Bearer sk_pg_roundtrip_9988" {
		t.Fatalf("pg vault resolve failed: %+v err=%v", resolved, err)
	}
	if err := vStore.Revoke(ctx, tenant, "erp-invoices"); err != nil {
		t.Fatalf("pg vault revoke failed: %v", err)
	}

	// 3. Verify approval_reason column exists and reads/writes cleanly in Postgres.
	var colName string
	if err := pool.QueryRow(ctx, `
		SELECT column_name FROM information_schema.columns
		WHERE table_name = 'executions' AND column_name = 'approval_reason'
	`).Scan(&colName); err != nil || colName != "approval_reason" {
		t.Fatalf("expected executions.approval_reason column, got %q err=%v", colName, err)
	}
}
