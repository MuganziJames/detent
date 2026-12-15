package tests

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/detent-dev/detent/internal/approvals"
	"github.com/detent-dev/detent/internal/db"
	"github.com/detent-dev/detent/internal/execution/budgets"
	"github.com/detent-dev/detent/internal/execution/coordinator"
	"github.com/detent-dev/detent/internal/execution/idempotency"
	"github.com/detent-dev/detent/internal/execution/outbox"
	"github.com/detent-dev/detent/internal/identity"
	"github.com/jackc/pgx/v5/pgxpool"
)

func openTestDB(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		t.Skip("DATABASE_URL not set; skipping PostgreSQL integration test")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	pool, err := db.Connect(ctx, dsn)
	if err != nil {
		t.Fatalf("db.Connect failed: %v", err)
	}
	t.Cleanup(pool.Close)

	if err := db.RunMigrations(ctx, pool, filepath.Join("..", "migrations")); err != nil {
		t.Fatalf("db.RunMigrations failed: %v", err)
	}

	// Clean tables for isolated test run.
	_, err = pool.Exec(ctx, `TRUNCATE TABLE receipts, outbox_jobs, approvals, budget_reservations, budget_buckets, executions CASCADE`)
	if err != nil {
		t.Fatalf("truncate tables: %v", err)
	}
	return pool
}

func TestPGIdempotencyAndUniquePartialIndexResourceLock(t *testing.T) {
	pool := openTestDB(t)
	ctx := context.Background()
	store := coordinator.NewPGStore(pool)

	// 5-case idempotency check
	rec := coordinator.ExecutionRecord{
		ExecutionID:        "exec_1",
		TenantID:           "ten_1",
		ExecutionContextID: "ctx_1",
		AgentID:            "agent_a",
		PrincipalID:        "prin_1",
		ToolName:           "payouts.disburse_invoice",
		ManifestVersion:    "1.0.0",
		ResourceKey:        "inv_1001",
		IdempotencyKey:     "idem_A",
		PayloadDigest:      "digest_1",
		State:              coordinator.StateReceived,
	}

	res, err := store.CreateOrResolve(ctx, rec)
	if err != nil || res.Resolution != idempotency.ResolutionNew {
		t.Fatalf("expected NEW, got %+v err=%v", res, err)
	}

	// Same key, same payload, in progress
	res2, err := store.CreateOrResolve(ctx, rec)
	if err != nil || res2.Resolution != idempotency.ResolutionInProgressHit {
		t.Fatalf("expected IN_PROGRESS_HIT, got %+v err=%v", res2, err)
	}

	// Same key, different payload -> ErrPayloadConflict
	conflictRec := rec
	conflictRec.PayloadDigest = "digest_DIFFERENT"
	if _, err := store.CreateOrResolve(ctx, conflictRec); !errors.Is(err, idempotency.ErrPayloadConflict) {
		t.Fatalf("expected ErrPayloadConflict, got %v", err)
	}

	// Scenario 1: Two agents target the same invoice_id with DIFFERENT idempotency keys.
	recB := rec
	recB.ExecutionID = "exec_2"
	recB.IdempotencyKey = "idem_B"
	if _, err := store.CreateOrResolve(ctx, recB); err != nil {
		t.Fatalf("create recB: %v", err)
	}

	// Move exec_1 -> EVALUATING -> SIGNING_DECISION -> EXECUTING (acquires partial-index lock)
	for _, step := range [][2]coordinator.State{
		{coordinator.StateReceived, coordinator.StateEvaluating},
		{coordinator.StateEvaluating, coordinator.StateSigningDecision},
		{coordinator.StateSigningDecision, coordinator.StateExecuting},
	} {
		if err := store.Transition(ctx, "exec_1", step[0], step[1], ""); err != nil {
			t.Fatalf("exec_1 transition %s->%s failed: %v", step[0], step[1], err)
		}
	}

	// Move exec_2 -> EVALUATING -> SIGNING_DECISION (MUST fail immediately with ErrResourceInFlight
	// because idx_executions_active_resource_lock covers SIGNING_DECISION as well as EXECUTING).
	_ = store.Transition(ctx, "exec_2", coordinator.StateReceived, coordinator.StateEvaluating, "")
	err = store.Transition(ctx, "exec_2", coordinator.StateEvaluating, coordinator.StateSigningDecision, "")
	if !errors.Is(err, idempotency.ErrResourceInFlight) {
		t.Fatalf("expected ErrResourceInFlight on concurrent resource_key at SIGNING_DECISION, got %v", err)
	}
}

func TestPGConcurrentAtomicBudgetReservations(t *testing.T) {
	pool := openTestDB(t)
	ctx := context.Background()
	coordStore := coordinator.NewPGStore(pool)
	budgetStore := budgets.NewPGStore(pool)

	windowStart := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	windowEnd := windowStart.Add(30 * 24 * time.Hour)

	// Scenario 2: 10 concurrent agents request $100 each against a $500 shared cap -> exactly 5 pass.
	const totalAgents = 10
	for i := 0; i < totalAgents; i++ {
		_, err := coordStore.CreateOrResolve(ctx, coordinator.ExecutionRecord{
			ExecutionID:        fmt.Sprintf("exec_b_%d", i),
			TenantID:           "ten_1",
			ExecutionContextID: fmt.Sprintf("ctx_%d", i),
			AgentID:            "agent_fleet",
			PrincipalID:        "prin_1",
			ToolName:           "payouts.disburse_invoice",
			ManifestVersion:    "1.0.0",
			ResourceKey:        fmt.Sprintf("inv_%d", i),
			IdempotencyKey:     fmt.Sprintf("idem_b_%d", i),
			PayloadDigest:      "d1",
			State:              coordinator.StateReceived,
		})
		if err != nil {
			t.Fatalf("seed execution %d: %v", i, err)
		}
	}

	var succeeded, exceeded atomic.Int32
	var wg sync.WaitGroup
	wg.Add(totalAgents)
	for i := 0; i < totalAgents; i++ {
		go func(idx int) {
			defer wg.Done()
			err := budgetStore.Reserve(ctx, budgets.ReserveRequest{
				ReservationID: fmt.Sprintf("res_%d", idx),
				ExecutionID:   fmt.Sprintf("exec_b_%d", idx),
				TenantID:      "ten_1",
				BucketKey:     "vendor:acme:30d",
				WindowStart:   windowStart,
				WindowEnd:     windowEnd,
				LimitMinor:    50000, // $500.00
				AmountMinor:   10000, // $100.00
			})
			if err == nil {
				succeeded.Add(1)
			} else if errors.Is(err, budgets.ErrBudgetExceeded) {
				exceeded.Add(1)
			} else {
				t.Errorf("unexpected budget error: %v", err)
			}
		}(i)
	}
	wg.Wait()

	if succeeded.Load() != 5 || exceeded.Load() != 5 {
		t.Fatalf("expected exactly 5 succeeded and 5 exceeded, got succeeded=%d exceeded=%d", succeeded.Load(), exceeded.Load())
	}
}

func TestPGSingleUseApprovalAndOutboxCrashRecovery(t *testing.T) {
	pool := openTestDB(t)
	ctx := context.Background()
	coordStore := coordinator.NewPGStore(pool)
	approvalStore := approvals.NewPGStore(pool)
	outboxStore := outbox.NewPGStore(pool)

	_, err := coordStore.CreateOrResolve(ctx, coordinator.ExecutionRecord{
		ExecutionID:        "exec_appr_1",
		TenantID:           "ten_1",
		ExecutionContextID: "ctx_a1",
		AgentID:            "agent_a",
		PrincipalID:        "requester_1",
		ToolName:           "payouts.disburse_invoice",
		ManifestVersion:    "1.0.0",
		ResourceKey:        "inv_appr_1",
		IdempotencyKey:     "idem_appr_1",
		PayloadDigest:      "digest_a1",
		State:              coordinator.StateReceived,
	})
	if err != nil {
		t.Fatalf("seed exec: %v", err)
	}
	_ = coordStore.Transition(ctx, "exec_appr_1", coordinator.StateReceived, coordinator.StateEvaluating, "")
	_ = coordStore.Transition(ctx, "exec_appr_1", coordinator.StateEvaluating, coordinator.StateAwaitingApproval, "")

	appr := approvals.Approval{
		Key: approvals.ApprovalKey{
			ApprovalID:   "appr_01",
			ActionDigest: "digest_a1",
			SessionID:    "sess_01",
		},
		ExecutionID: "exec_appr_1",
		TenantID:    "ten_1",
		ApproverID:  "approver_2",
		RequesterID: "requester_1",
		Decision:    "APPROVED",
	}

	// First consumption transitions AWAITING_APPROVAL -> RE_EVALUATING
	if err := approvalStore.ConsumeApproval(ctx, appr, true); err != nil {
		t.Fatalf("ConsumeApproval failed: %v", err)
	}
	got, _ := coordStore.Get(ctx, "exec_appr_1")
	if got.State != coordinator.StateReEvaluating {
		t.Fatalf("expected RE_EVALUATING after approval, got %s", got.State)
	}

	// Scenario 9: Replay of same approval must be refused.
	if err := approvalStore.ConsumeApproval(ctx, appr, true); !errors.Is(err, approvals.ErrApprovalAlreadyUsed) {
		t.Fatalf("expected ErrApprovalAlreadyUsed on replay, got %v", err)
	}

	// Scenario 7: Outbox durable lease & crash recovery.
	if err := outboxStore.Enqueue(ctx, outbox.Job{
		JobID:       "job_1",
		ExecutionID: "exec_appr_1",
		TenantID:    "ten_1",
		JobType:     outbox.JobExecute,
		PayloadJSON: []byte(`{"invoice_id":"inv_appr_1"}`),
	}); err != nil {
		t.Fatalf("Enqueue failed: %v", err)
	}

	claimed1, err := outboxStore.ClaimNext(ctx, "worker-1", 100*time.Millisecond)
	if err != nil || claimed1 == nil || claimed1.JobID != "job_1" {
		t.Fatalf("worker-1 claim failed: job=%+v err=%v", claimed1, err)
	}

	// While lease is active, worker-2 gets nil (SKIP LOCKED).
	claimedNone, err := outboxStore.ClaimNext(ctx, "worker-2", time.Second)
	if err != nil || claimedNone != nil {
		t.Fatalf("expected worker-2 to get nil while leased, got %+v err=%v", claimedNone, err)
	}

	// Simulate worker-1 crash -> lease expires -> worker-2 recovers the job!
	time.Sleep(150 * time.Millisecond)
	claimed2, err := outboxStore.ClaimNext(ctx, "worker-2", time.Second)
	if err != nil || claimed2 == nil || claimed2.JobID != "job_1" || claimed2.Attempts != 2 {
		t.Fatalf("worker-2 crash recovery failed: job=%+v err=%v", claimed2, err)
	}
}

func TestPGOrchestratorDurabilityAcrossRestart(t *testing.T) {
	pool := openTestDB(t)
	ctx := context.Background()

	// Instance 1 executes a payout and persists execution + paired receipts to PostgreSQL.
	orch1, _ := newTestOrchestrator(t)
	orch1.AttachPostgres(pool)

	out1, err := orch1.Execute(ctx, coordinator.ExecuteCommand{
		Caller:         identity.CallerContext{TenantID: "ten_1", AgentID: "ap_agent", PrincipalID: "req_1"},
		Tool:           "payouts.disburse_invoice",
		IdempotencyKey: "idem_durable_restart_1",
		Input: map[string]any{
			"invoice_id":   "inv_1001",
			"recipient":    "vendor_acme_01",
			"amount_minor": int64(40000),
		},
	})
	if err != nil || out1.State != coordinator.StateCommitted {
		t.Fatalf("orch1 execute failed: out=%+v err=%v", out1, err)
	}

	// Simulate full server restart: brand new Orchestrator instance backed by the same PostgreSQL pool.
	orch2, _ := newTestOrchestrator(t)
	orch2.AttachPostgres(pool)

	// Querying execution & receipts on orch2 must return the persisted COMMITTED record + 2 receipts!
	gotExec, ok := orch2.GetExecution(out1.ExecutionID)
	if !ok || gotExec.State != coordinator.StateCommitted {
		t.Fatalf("expected persisted COMMITTED execution after restart, got ok=%v exec=%+v", ok, gotExec)
	}
	gotReceipts, ok := orch2.GetReceipts(out1.ExecutionID)
	if !ok || len(gotReceipts) != 2 {
		t.Fatalf("expected 2 persisted receipts after restart, got ok=%v count=%d", ok, len(gotReceipts))
	}

	// Re-sending the same idempotency key to orch2 must return an idempotent hit without re-executing!
	replay, err := orch2.Execute(ctx, coordinator.ExecuteCommand{
		Caller:         identity.CallerContext{TenantID: "ten_1", AgentID: "ap_agent", PrincipalID: "req_1"},
		Tool:           "payouts.disburse_invoice",
		IdempotencyKey: "idem_durable_restart_1",
		Input: map[string]any{
			"invoice_id":   "inv_1001",
			"recipient":    "vendor_acme_01",
			"amount_minor": int64(40000),
		},
	})
	if err != nil || !replay.IdempotentHit || replay.ExecutionID != out1.ExecutionID {
		t.Fatalf("expected durable idempotent hit across restart, got replay=%+v err=%v", replay, err)
	}
}
