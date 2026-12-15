package tests

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/detent-dev/detent/internal/connectors"
	"github.com/detent-dev/detent/internal/connectors/reference"
	"github.com/detent-dev/detent/internal/db"
	"github.com/detent-dev/detent/internal/execution/coordinator"
	"github.com/detent-dev/detent/internal/gateway"
	"github.com/detent-dev/detent/internal/policy"
	"github.com/detent-dev/detent/internal/proofs"
)

// TestConcurrency64ParallelActivities proves Detent handles 64 simultaneous activities
// cleanly without deadlocks, races, or connection pool exhaustion.
func TestConcurrency64ParallelActivities(t *testing.T) {
	manifest, err := connectors.LoadManifestFile(filepath.Join("..", "manifests", "payouts-disburse.yaml"))
	if err != nil {
		t.Fatalf("load manifest: %v", err)
	}
	pol, err := policy.LoadPolicyFile(filepath.Join("..", "manifests", "payout-control.yaml"))
	if err != nil {
		t.Fatalf("load policy: %v", err)
	}
	refundManifest, err := connectors.LoadManifestFile(filepath.Join("..", "manifests", "refunds-issue.yaml"))
	if err != nil {
		t.Fatalf("load refund manifest: %v", err)
	}
	refundPol, err := policy.LoadPolicyFile(filepath.Join("..", "manifests", "refund-control.yaml"))
	if err != nil {
		t.Fatalf("load refund policy: %v", err)
	}

	secret := []byte("load-test-secret")
	adapter := reference.NewAdapter(secret)

	const totalActivities = 64
	vendorHMAC := proofs.KeyedHMAC(secret, "vendor_acme_01")
	now := time.Now().UTC()
	for i := 0; i < totalActivities; i++ {
		adapter.SetInvoice(&reference.ERPInvoice{
			InvoiceID:           fmt.Sprintf("inv_load_%03d", i),
			Status:              "approved",
			OpenDispute:         false,
			VerifiedVendorHMAC:  vendorHMAC,
			PayableBalanceMinor: 100000,
			ETag:                "etag_v1",
			UpdatedAt:           now,
		})
	}

	var paramStore policy.ParamStore = policy.NewMemoryParamStore()
	orch, err := coordinator.NewOrchestrator(manifest, pol, paramStore, adapter, secret)
	if err != nil {
		t.Fatalf("new orch: %v", err)
	}
	orch.RegisterTool(refundManifest, refundPol)

	// When DATABASE_URL is available, run the full 64-way load test directly against PostgreSQL!
	if dbURL := os.Getenv("DATABASE_URL"); dbURL != "" {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		pool, err := db.Connect(ctx, dbURL)
		if err != nil {
			t.Fatalf("connect pg: %v", err)
		}
		defer pool.Close()
		if err := db.RunMigrations(ctx, pool, filepath.Join("..", "migrations")); err != nil {
			t.Fatalf("run migrations: %v", err)
		}
		orch.AttachPostgres(pool)
	}

	srv := httptest.NewServer(gateway.NewHandler(orch))
	defer srv.Close()

	// Verify /readyz returns 200 OK.
	readyResp, err := http.Get(srv.URL + "/readyz")
	if err != nil || readyResp.StatusCode != http.StatusOK {
		t.Fatalf("expected /readyz 200 OK, got err=%v", err)
	}
	readyResp.Body.Close()

	runID := time.Now().UnixNano()
	client := &http.Client{
		Timeout: 15 * time.Second,
		Transport: &http.Transport{
			MaxIdleConnsPerHost: 100,
			MaxConnsPerHost:     100,
		},
	}

	start := time.Now()
	var wg sync.WaitGroup
	var committed int64
	var escalated int64
	var failures int64

	for i := 0; i < totalActivities; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			tool := "payouts.disburse_invoice"
			amount := 10000 // $100 -> COMMITTED
			if idx%4 == 0 {
				tool = "refunds.issue_refund"
				amount = 30000 // $300 > $250 refund ceiling -> AWAITING_APPROVAL (202)
			} else if idx%2 == 0 {
				tool = "refunds.issue_refund"
				amount = 5000 // $50 -> COMMITTED
			}

			payload := map[string]any{
				"caller": map[string]any{
					"tenant_id":    "load_tenant",
					"agent_id":     fmt.Sprintf("agent_%02d", idx),
					"principal_id": fmt.Sprintf("user_%02d", idx),
				},
				"tool":            tool,
				"idempotency_key": fmt.Sprintf("load_%d_%03d", runID, idx),
				"input": map[string]any{
					"invoice_id":   fmt.Sprintf("inv_load_%03d", idx),
					"recipient":    "vendor_acme_01",
					"amount_minor": amount,
				},
			}
			raw, _ := json.Marshal(payload)
			resp, err := client.Post(srv.URL+"/v1/execute", "application/json", bytes.NewReader(raw))
			if err != nil {
				atomic.AddInt64(&failures, 1)
				return
			}
			defer resp.Body.Close()

			var out coordinator.ExecuteOutcome
			if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
				atomic.AddInt64(&failures, 1)
				return
			}
			switch out.State {
			case coordinator.StateCommitted:
				atomic.AddInt64(&committed, 1)
			case coordinator.StateAwaitingApproval:
				atomic.AddInt64(&escalated, 1)
			default:
				atomic.AddInt64(&failures, 1)
			}
		}(i)
	}

	wg.Wait()
	elapsed := time.Since(start)
	t.Logf("64 concurrent activities finished in %v (committed=%d escalated=%d failures=%d)", elapsed, committed, escalated, failures)

	if failures > 0 {
		t.Fatalf("expected 0 failures across 64 concurrent activities, got %d", failures)
	}
	if committed != 48 || escalated != 16 {
		t.Fatalf("expected 48 committed and 16 escalated, got committed=%d escalated=%d", committed, escalated)
	}
}
