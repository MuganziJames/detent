package tests

import (
	"bytes"
	"context"
	"github.com/detent-dev/detent/internal/gateway"
	"net/http/httptest"
	"testing"
)

func TestAPIKeyToolScopeAcrossIngress(t *testing.T) {
	orch, _ := newTestOrchestrator(t)
	key, err := orch.KeyStore().CreateScoped(context.Background(), "default", "refund agent", "execute", "refund-agent", []string{"refunds.issue_refund"})
	if err != nil {
		t.Fatal(err)
	}
	stored, err := orch.KeyStore().LookupBearer(context.Background(), "Bearer "+key.PlaintextKey)
	if err != nil || stored.AgentID != "refund-agent" {
		t.Fatalf("agent binding lost: %+v %v", stored, err)
	}
	handler := gateway.NewHandler(orch)
	for _, tc := range []struct {
		path, body string
		status     int
	}{
		{"/v1/execute", `{"tool":"payouts.disburse_invoice","idempotency_key":"scope-test","input":{"invoice_id":"inv_1001"}}`, 403},
		{"/mcp", `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"payouts.disburse_invoice","arguments":{"invoice_id":"inv_1001"}}}`, 200},
	} {
		req := httptest.NewRequest("POST", tc.path, bytes.NewBufferString(tc.body))
		req.Header.Set("Authorization", "Bearer "+key.PlaintextKey)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req)
		if w.Code != tc.status || !bytes.Contains(w.Body.Bytes(), []byte("tool outside API key scope")) {
			t.Fatalf("%s: %d %s", tc.path, w.Code, w.Body.String())
		}
	}
	if len(orch.ListExecutions(10)) != 0 {
		t.Fatal("denied call created an execution")
	}
	empty, err := orch.KeyStore().CreateScoped(context.Background(), "default", "empty", "execute", "", []string{})
	if err != nil || empty.AllowedTools == nil {
		t.Fatal("empty allowlist became unrestricted")
	}
}
