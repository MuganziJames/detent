package main

import (
	"bufio"
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"flag"
	"fmt"
	"github.com/detent-dev/detent/internal/connectors/httpadapter"
	"log"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/detent-dev/detent/internal/connectors"
	"github.com/detent-dev/detent/internal/connectors/reference"
	"github.com/detent-dev/detent/internal/db"
	"github.com/detent-dev/detent/internal/execution/coordinator"
	"github.com/detent-dev/detent/internal/execution/outbox"
	"github.com/detent-dev/detent/internal/gateway"
	"github.com/detent-dev/detent/internal/notifications"
	"github.com/detent-dev/detent/internal/policy"
	"github.com/detent-dev/detent/internal/proofs"
	"github.com/detent-dev/detent/internal/vault"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	loadDotEnv(".env")

	// Support offline receipt verification CLI: `detent verify -receipt <file> -pubkey <base64>`
	if len(os.Args) > 1 && os.Args[1] == "verify" {
		runVerifyCLI(os.Args[2:])
		return
	}
	// Support Ed25519 key generation helper: `detent keygen`
	if len(os.Args) > 1 && os.Args[1] == "keygen" {
		runKeygenCLI()
		return
	}

	defaultAddr := os.Getenv("DETENT_ADDR")
	if defaultAddr == "" {
		defaultAddr = ":8080"
	}
	addr := flag.String("addr", defaultAddr, "HTTP listen address")
	manifestPath := flag.String("manifest", filepath.Join("manifests", "payouts-disburse.yaml"), "Tool manifest path")
	policyPath := flag.String("policy", filepath.Join("manifests", "payout-control.yaml"), "CEL policy path")
	migrationsDir := flag.String("migrations", "migrations", "PostgreSQL migrations directory")
	flag.Parse()

	manifest, err := connectors.LoadManifestFile(*manifestPath)
	if err != nil {
		log.Fatalf("load manifest: %v", err)
	}
	pol, err := policy.LoadPolicyFile(*policyPath)
	if err != nil {
		log.Fatalf("load policy: %v", err)
	}

	hmacSecret := []byte(os.Getenv("DETENT_HMAC_SECRET"))
	if len(hmacSecret) == 0 {
		hmacSecret = []byte("dev-hmac-secret-change-me")
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	var pool *pgxpool.Pool
	var paramStore policy.ParamStore = policy.NewMemoryParamStore()
	if databaseURL := os.Getenv("DATABASE_URL"); databaseURL != "" {
		dbCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
		var err error
		pool, err = db.Connect(dbCtx, databaseURL)
		cancel()
		if err != nil {
			log.Fatalf("connect postgres: %v", err)
		}
		defer pool.Close()

		migCtx, migCancel := context.WithTimeout(ctx, 15*time.Second)
		if err := db.RunMigrations(migCtx, pool, *migrationsDir); err != nil {
			migCancel()
			log.Fatalf("run migrations: %v", err)
		}
		migCancel()

		paramStore = policy.NewPGParamStore(pool)
		log.Printf("connected to PostgreSQL and verified migrations in %s", *migrationsDir)
	} else {
		log.Printf("DATABASE_URL not set; running with in-memory dev stores")
	}

	vaultKey, vaultPersist, err := vault.LoadOrGenerateMasterKey("DETENT_VAULT_MASTER_KEY_B64")
	if err != nil {
		log.Fatalf("load vault master key: %v", err)
	}
	vaultStore, err := vault.NewStore(pool, vaultKey)
	if err != nil {
		log.Fatalf("init vault store: %v", err)
	}
	mode := os.Getenv("DETENT_CONNECTOR_MODE")
	var adapter connectors.Adapter
	switch mode {
	case "", "reference":
		adapter = reference.NewAdapter(hmacSecret)
	case "http":
		baseURL := os.Getenv("DETENT_HTTP_BASE_URL")
		u, err := url.Parse(baseURL)
		if err != nil || u.Host == "" || (u.Scheme != "https" && u.Scheme != "http") {
			log.Fatal("DETENT_HTTP_BASE_URL must be an HTTP(S) URL")
		}
		setting := func(name, fallback string) string {
			if v := os.Getenv(name); v != "" {
				return v
			}
			return fallback
		}
		adapter = httpadapter.New(httpadapter.Config{
			BaseURL:     baseURL,
			ConnectorID: setting("DETENT_HTTP_CONNECTOR_ID", manifest.Adapter),
			Vault:       vaultStore,
			Client:      &http.Client{Timeout: 10 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }},
			StateURLTemplates: map[string]string{
				"erp_invoices": setting("DETENT_HTTP_INVOICE_PATH", "/v1/invoices/{resource_id}"),
				"crm_accounts": setting("DETENT_HTTP_ACCOUNT_PATH", "/v1/accounts/{resource_id}"),
			},
			LockTemplate:      setting("DETENT_HTTP_LOCK_PATH", "/v1/invoices/{resource_id}/lock"),
			UnlockTemplate:    setting("DETENT_HTTP_UNLOCK_PATH", "/v1/invoices/{resource_id}/unlock"),
			ExecutePath:       setting("DETENT_HTTP_EXECUTE_PATH", "/v1/payouts"),
			ReconcileTemplate: setting("DETENT_HTTP_RECONCILE_PATH", "/v1/payouts/by-key/{idempotency_key}"),
			IdempotencyHeader: manifest.ExecutionCapabilities.Idempotency.Header,
			Capabilities:      manifest.ExecutionCapabilities,
		})
	default:
		log.Fatalf("unknown DETENT_CONNECTOR_MODE %q", mode)
	}
	orch, err := coordinator.NewOrchestrator(manifest, pol, paramStore, adapter, hmacSecret)
	if err != nil {
		log.Fatalf("init orchestrator: %v", err)
	}
	// Register additional built-in workflows when present in manifests/.
	if mode != "http" {
		if refundManifest, err := connectors.LoadManifestFile(filepath.Join("manifests", "refunds-issue.yaml")); err == nil {
			if refundPol, err := policy.LoadPolicyFile(filepath.Join("manifests", "refund-control.yaml")); err == nil {
				orch.RegisterTool(refundManifest, refundPol)
				log.Printf("registered additional workflow tool=%s policy=%s (reversibility=%s)", refundManifest.Tool, refundPol.PolicyID, refundManifest.Reversibility)
			}
		}
	}
	if webhookURL := os.Getenv("DETENT_WEBHOOK_URL"); webhookURL != "" {
		orch.SetNotifier(notifications.NewWebhookNotifier(webhookURL, []byte(os.Getenv("DETENT_WEBHOOK_SECRET"))))
		log.Printf("enabled signed webhook notifications -> %s", webhookURL)
	}
	if pool != nil {
		orch.AttachPostgres(pool)
		worker := outbox.NewWorker(orch.OutboxStore(), "detent-worker-1", 30*time.Second, 250*time.Millisecond, orch.HandleOutboxJob)
		go worker.Start(ctx)
		orch.StartApprovalSweeper(ctx)
		log.Printf("started background outbox worker (FOR UPDATE SKIP LOCKED)")
	}
	if gateID := os.Getenv("DETENT_GATE_SIGNER_ID"); gateID != "" {
		orch.GateSignerID = gateID
	}
	if execID := os.Getenv("DETENT_EXECUTOR_SIGNER_ID"); execID != "" {
		orch.ExecSignerID = execID
	}
	_, gatePriv, gatePersist, err := proofs.LoadOrGenerateKeyPair("DETENT_GATE_PRIVATE_KEY_B64")
	if err != nil {
		log.Fatalf("load gate signing key: %v", err)
	}
	_, execPriv, execPersist, err := proofs.LoadOrGenerateKeyPair("DETENT_EXEC_PRIVATE_KEY_B64")
	if err != nil {
		log.Fatalf("load executor signing key: %v", err)
	}
	orch.SetSigningKeys(gatePriv, execPriv)
	if gatePersist && execPersist {
		log.Printf("loaded persistent separated Gate & Executor Ed25519 signing keys")
	} else {
		log.Printf("using ephemeral dev Ed25519 keys (run `detent keygen` to generate persistent keys for .env)")
	}
	orch.SetVault(vaultStore)
	if vaultPersist {
		log.Printf("loaded persistent AES-256-GCM vault master key")
	}

	srv := &http.Server{
		Addr:              *addr,
		Handler:           gateway.NewHandler(orch),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		log.Printf("detent server listening on %s (tool=%s policy=%s)", *addr, manifest.Tool, pol.PolicyID)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("server error: %v", err)
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		fmt.Fprintf(os.Stderr, "graceful shutdown failed: %v\n", err)
		os.Exit(1)
	}
}

func runVerifyCLI(args []string) {
	fs := flag.NewFlagSet("verify", flag.ExitOnError)
	receiptPath := fs.String("receipt", "", "Path to SignedReceipt JSON file")
	pubKeyB64 := fs.String("pubkey", "", "Base64-encoded Ed25519 public key")
	_ = fs.Parse(args)

	if *receiptPath == "" || *pubKeyB64 == "" {
		fmt.Fprintln(os.Stderr, "usage: detent verify -receipt <file.json> -pubkey <base64-ed25519-pub>")
		os.Exit(2)
	}
	raw, err := os.ReadFile(*receiptPath)
	if err != nil {
		log.Fatalf("read receipt: %v", err)
	}
	var receipt proofs.SignedReceipt
	if err := json.Unmarshal(raw, &receipt); err != nil {
		log.Fatalf("decode receipt: %v", err)
	}
	pubBytes, err := base64.StdEncoding.DecodeString(*pubKeyB64)
	if err != nil || len(pubBytes) != ed25519.PublicKeySize {
		log.Fatalf("invalid base64 ed25519 public key")
	}
	if err := proofs.VerifyLayer1(receipt, ed25519.PublicKey(pubBytes)); err != nil {
		log.Fatalf("Layer 1 verification FAILED: %v", err)
	}
	fmt.Printf("Layer 1 verification PASSED (receipt=%s signer=%s sha256=%s)\n", receipt.ReceiptID, receipt.SignerID, receipt.ContentSHA256)
}

func runKeygenCLI() {
	_, gatePriv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		log.Fatalf("generate gate key: %v", err)
	}
	_, execPriv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		log.Fatalf("generate executor key: %v", err)
	}
	vaultKey := make([]byte, 32)
	_, _ = rand.Read(vaultKey)
	fmt.Printf("DETENT_GATE_PRIVATE_KEY_B64=%s\n", base64.StdEncoding.EncodeToString(gatePriv.Seed()))
	fmt.Printf("DETENT_EXEC_PRIVATE_KEY_B64=%s\n", base64.StdEncoding.EncodeToString(execPriv.Seed()))
	fmt.Printf("DETENT_VAULT_MASTER_KEY_B64=%s\n", base64.StdEncoding.EncodeToString(vaultKey))
}

func loadDotEnv(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		k, v, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		k = strings.TrimSpace(k)
		v = strings.TrimSpace(v)
		if os.Getenv(k) == "" {
			_ = os.Setenv(k, v)
		}
	}
}
