package gateway

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"log/slog"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/detent-dev/detent/internal/approvals"
	"github.com/detent-dev/detent/internal/execution/coordinator"
	"github.com/detent-dev/detent/internal/execution/idempotency"
	"github.com/detent-dev/detent/internal/identity"
	"github.com/detent-dev/detent/internal/policy"
	"github.com/detent-dev/detent/internal/proofs"
	"github.com/detent-dev/detent/internal/vault"
)

type Server struct {
	orch *coordinator.Orchestrator
}

// NewHandler wires the HTTP + MCP 2026-07-28 ingress endpoints.
func NewHandler(orch *coordinator.Orchestrator) http.Handler {
	s := &Server{orch: orch}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", s.handleHealth)
	mux.HandleFunc("GET /readyz", s.handleReady)
	mux.HandleFunc("GET /v1/keys", s.handleGetKeys)
	mux.HandleFunc("GET /v1/manifests", s.handleListManifests)
	mux.HandleFunc("GET /v1/executions", s.handleListExecutions)
	mux.HandleFunc("POST /v1/execute", s.handleExecute)
	mux.HandleFunc("GET /v1/executions/{id}", s.handleGetExecution)
	mux.HandleFunc("POST /v1/executions/{id}/compensate", s.handleCompensate)
	mux.HandleFunc("POST /v1/approvals", s.handleApproval)
	mux.HandleFunc("GET /v1/policies/{policy_id}/params", s.handleGetPolicyParams)
	mux.HandleFunc("PUT /v1/policies/{policy_id}/params", s.handleUpdatePolicyParams)
	mux.HandleFunc("GET /v1/receipts/{execution_id}", s.handleGetReceipts)
	mux.HandleFunc("POST /v1/receipts/verify", s.handleVerifyReceipt)
	mux.HandleFunc("POST /mcp", s.handleMCP)
	mux.HandleFunc("POST /v1/policies/simulate", s.handleSimulate)
	mux.HandleFunc("GET /v1/executions/{id}/timeline", s.handleTimeline)
	mux.HandleFunc("GET /v1/receipts/export", s.handleExport)
	mux.HandleFunc("GET /v1/budgets", s.handleBudgets)
	mux.HandleFunc("GET /v1/api-keys", s.handleListAPIKeys)
	mux.HandleFunc("POST /v1/api-keys", s.handleCreateAPIKey)
	mux.HandleFunc("DELETE /v1/api-keys/{key_id}", s.handleRevokeAPIKey)
	mux.HandleFunc("GET /v1/connectors", s.handleListConnectors)
	mux.HandleFunc("PUT /v1/connectors/{connector_id}/credential", s.handleUpsertConnectorCredential)
	mux.HandleFunc("DELETE /v1/connectors/{connector_id}/credential", s.handleRevokeConnectorCredential)
	mux.HandleFunc("POST /v1/connectors/{connector_id}/probe", s.handleProbeConnector)
	return withRequestID(withRecover(withCORS(withRateLimit(withAuth(s.orch, withBodyLimit(1<<20, mux))))))
}

type ctxRequestID struct{}

// withRequestID assigns X-Request-Id and writes one structured access log line per request.
func withRequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := r.Header.Get("X-Request-Id")
		if id == "" {
			var b [8]byte
			_, _ = rand.Read(b[:])
			id = hex.EncodeToString(b[:])
		}
		w.Header().Set("X-Request-Id", id)
		sw := &statusWriter{ResponseWriter: w, status: http.StatusOK}
		start := time.Now()
		next.ServeHTTP(sw, r.WithContext(context.WithValue(r.Context(), ctxRequestID{}, id)))
		if r.URL.Path != "/healthz" && r.URL.Path != "/readyz" {
			slog.Info("request", "request_id", id, "method", r.Method, "path", r.URL.Path, "status", sw.status, "ms", time.Since(start).Milliseconds())
		}
	})
}

type statusWriter struct {
	http.ResponseWriter
	status int
}

func (s *statusWriter) WriteHeader(code int) {
	s.status = code
	s.ResponseWriter.WriteHeader(code)
}

type bucket struct {
	tokens float64
	last   time.Time
}

// withRateLimit applies a per-client token bucket (DETENT_RATE_LIMIT_RPS, default 200, 0 disables).
func withRateLimit(next http.Handler) http.Handler {
	rps := 200.0
	if raw := os.Getenv("DETENT_RATE_LIMIT_RPS"); raw != "" {
		if v, err := strconv.ParseFloat(raw, 64); err == nil {
			rps = v
		}
	}
	if rps <= 0 {
		return next
	}
	burst := rps * 2
	var mu sync.Mutex
	clients := map[string]*bucket{}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodOptions || r.URL.Path == "/healthz" || r.URL.Path == "/readyz" {
			next.ServeHTTP(w, r)
			return
		}
		key := r.Header.Get("Authorization")
		if key == "" {
			key = r.RemoteAddr
			if i := strings.LastIndex(key, ":"); i > 0 {
				key = key[:i]
			}
		}
		now := time.Now()
		mu.Lock()
		b, ok := clients[key]
		if !ok {
			b = &bucket{tokens: burst, last: now}
			clients[key] = b
		}
		b.tokens += now.Sub(b.last).Seconds() * rps
		if b.tokens > burst {
			b.tokens = burst
		}
		b.last = now
		allowed := b.tokens >= 1
		if allowed {
			b.tokens--
		}
		mu.Unlock()
		if !allowed {
			w.Header().Set("Retry-After", "1")
			writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "rate limit exceeded"})
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) handleSimulate(w http.ResponseWriter, r *http.Request) {
	var req coordinator.SimulateRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json body"})
		return
	}
	out, err := s.orch.Simulate(req)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func resolveTenant(r *http.Request, requested string) string {
	if caller, ok := verifiedCallerFromContext(r.Context()); ok && caller.TenantID != "" {
		return caller.TenantID
	}
	if requested != "" {
		return requested
	}
	return "default"
}

func (s *Server) requireExecutionTenant(w http.ResponseWriter, r *http.Request, executionID string) bool {
	caller, ok := verifiedCallerFromContext(r.Context())
	if !ok || caller.TenantID == "" {
		return true
	}
	owner, found := s.orch.ExecutionTenant(r.Context(), executionID)
	if !found || owner != caller.TenantID {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "execution not found"})
		return false
	}
	return true
}

func (s *Server) handleTimeline(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !s.requireExecutionTenant(w, r, id) {
		return
	}
	ev, err := s.orch.Timeline(r.Context(), id)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"execution_id": id, "events": ev})
}

func (s *Server) handleExport(w http.ResponseWriter, r *http.Request) {
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit <= 0 || limit > 500 {
		limit = 100
	}
	tenant := ""
	if caller, ok := verifiedCallerFromContext(r.Context()); ok {
		tenant = caller.TenantID
	}
	w.Header().Set("Content-Disposition", "attachment; filename=detent-audit-bundle.json")
	writeJSON(w, http.StatusOK, s.orch.ExportBundleForTenant(tenant, limit))
}

func (s *Server) handleBudgets(w http.ResponseWriter, r *http.Request) {
	tenant := ""
	if caller, ok := verifiedCallerFromContext(r.Context()); ok {
		tenant = caller.TenantID
	}
	b, err := s.orch.BucketsForTenant(r.Context(), tenant)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"buckets": b})
}

func (s *Server) handleListAPIKeys(w http.ResponseWriter, r *http.Request) {
	if !requireRole(w, r, "admin") {
		return
	}
	tenantID := resolveTenant(r, r.URL.Query().Get("tenant_id"))
	keys, err := s.orch.KeyStore().List(r.Context(), tenantID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"api_keys": keys})
}

func (s *Server) handleCreateAPIKey(w http.ResponseWriter, r *http.Request) {
	if !requireRole(w, r, "admin") {
		return
	}
	var req struct {
		TenantID     string   `json:"tenant_id"`
		Name         string   `json:"name"`
		Role         string   `json:"role"`
		AgentID      string   `json:"agent_id"`
		AllowedTools []string `json:"allowed_tools"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json body"})
		return
	}
	tenantID := resolveTenant(r, req.TenantID)
	created, err := s.orch.KeyStore().CreateScoped(r.Context(), tenantID, req.Name, req.Role, req.AgentID, req.AllowedTools)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusCreated, created)
}

func (s *Server) handleRevokeAPIKey(w http.ResponseWriter, r *http.Request) {
	if !requireRole(w, r, "admin") {
		return
	}
	tenantID := resolveTenant(r, r.URL.Query().Get("tenant_id"))
	keyID := r.PathValue("key_id")
	if err := s.orch.KeyStore().Revoke(r.Context(), tenantID, keyID); err != nil {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"key_id": keyID, "revoked": true})
}

func (s *Server) handleListConnectors(w http.ResponseWriter, r *http.Request) {
	tenantID := resolveTenant(r, r.URL.Query().Get("tenant_id"))
	items, err := s.orch.Vault().List(r.Context(), tenantID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"connectors": items})
}

func (s *Server) handleUpsertConnectorCredential(w http.ResponseWriter, r *http.Request) {
	if !requireRole(w, r, "admin") {
		return
	}
	connectorID := r.PathValue("connector_id")
	var req struct {
		TenantID    string         `json:"tenant_id"`
		DisplayName string         `json:"display_name"`
		BaseURL     string         `json:"base_url"`
		AuthType    vault.AuthType `json:"auth_type"`
		HeaderName  string         `json:"header_name"`
		Secret      string         `json:"secret"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json body"})
		return
	}
	status, err := s.orch.Vault().Upsert(r.Context(), vault.UpsertInput{
		TenantID:    resolveTenant(r, req.TenantID),
		ConnectorID: connectorID,
		DisplayName: req.DisplayName,
		BaseURL:     req.BaseURL,
		AuthType:    req.AuthType,
		HeaderName:  req.HeaderName,
		Plaintext:   req.Secret,
	})
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, status)
}

func (s *Server) handleRevokeConnectorCredential(w http.ResponseWriter, r *http.Request) {
	if !requireRole(w, r, "admin") {
		return
	}
	tenantID := resolveTenant(r, r.URL.Query().Get("tenant_id"))
	connectorID := r.PathValue("connector_id")
	if err := s.orch.Vault().Revoke(r.Context(), tenantID, connectorID); err != nil {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"connector_id": connectorID, "revoked": true})
}

func (s *Server) handleProbeConnector(w http.ResponseWriter, r *http.Request) {
	tenantID := resolveTenant(r, r.URL.Query().Get("tenant_id"))
	connectorID := r.PathValue("connector_id")
	res, err := s.orch.Vault().Probe(r.Context(), tenantID, connectorID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, res)
}

func requireRole(w http.ResponseWriter, r *http.Request, allowed ...string) bool {
	caller, ok := verifiedCallerFromContext(r.Context())
	if !ok || caller.Role == "" {
		return true
	}
	for _, role := range allowed {
		if caller.Role == role {
			return true
		}
	}
	writeJSON(w, http.StatusForbidden, map[string]string{
		"error": fmt.Sprintf("role %q is not permitted for %s %s", caller.Role, r.Method, r.URL.Path),
	})
	return false
}

type callerCtxKey struct{}

func verifiedCallerFromContext(ctx context.Context) (identity.CallerContext, bool) {
	c, ok := ctx.Value(callerCtxKey{}).(identity.CallerContext)
	return c, ok
}

// withAuth enforces scoped API keys (dt_live_...) or HMAC-SHA256 workload bearer tokens.
// Whenever a dt_live_ key is presented, it is always verified and its role is attached to r.Context()
// so RBAC isolation (403 Forbidden) works in both local and production modes.
func withAuth(orch *coordinator.Orchestrator, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodOptions || r.URL.Path == "/healthz" || r.URL.Path == "/readyz" || r.URL.Path == "/v1/keys" {
			next.ServeHTTP(w, r)
			return
		}
		authHeader := r.Header.Get("Authorization")
		if orch != nil && strings.Contains(authHeader, "dt_live_") {
			apiKey, err := orch.KeyStore().LookupBearer(r.Context(), authHeader)
			if err != nil {
				writeJSON(w, http.StatusUnauthorized, map[string]string{"error": err.Error()})
				return
			}
			agentID := apiKey.AgentID
			if agentID == "" {
				agentID = apiKey.KeyID
			}
			ctx := context.WithValue(r.Context(), apiKeyScopeContext{}, apiKey.AllowedTools)
			ctx = context.WithValue(ctx, callerCtxKey{}, identity.CallerContext{
				TenantID:    apiKey.TenantID,
				AgentID:     agentID,
				PrincipalID: apiKey.Name,
				Role:        apiKey.Role,
			})
			next.ServeHTTP(w, r.WithContext(ctx))
			return
		}
		authSecret := os.Getenv("DETENT_AUTH_SECRET")
		if authSecret == "" {
			next.ServeHTTP(w, r)
			return
		}
		verified, err := identity.VerifyWorkloadToken(authHeader, []byte(authSecret), time.Now().UTC())
		if err != nil {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": err.Error()})
			return
		}
		ctx := context.WithValue(r.Context(), callerCtxKey{}, identity.CallerContext{
			TenantID:    verified.TenantID,
			AgentID:     verified.AgentID,
			PrincipalID: verified.PrincipalID,
			Role:        "admin",
		})
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func withRecover(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				log.Printf("panic recovered on %s %s: %v", r.Method, r.URL.Path, rec)
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal server error"})
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func withBodyLimit(maxBytes int64, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Body != nil {
			r.Body = http.MaxBytesReader(w, r.Body, maxBytes)
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) handleReady(w http.ResponseWriter, r *http.Request) {
	if s.orch == nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "not_ready", "reason": "orchestrator_nil"})
		return
	}
	if err := s.orch.Ping(r.Context()); err != nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "not_ready", "reason": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ready"})
}

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		allowed := strings.TrimSpace(os.Getenv("DETENT_CORS_ORIGINS"))
		originHeader := "*"
		if allowed != "" && allowed != "*" {
			reqOrigin := r.Header.Get("Origin")
			originHeader = ""
			for _, candidate := range strings.Split(allowed, ",") {
				if strings.TrimSpace(candidate) == reqOrigin {
					originHeader = reqOrigin
					break
				}
			}
		}
		if originHeader != "" {
			w.Header().Set("Access-Control-Allow-Origin", originHeader)
		}
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, Idempotency-Key")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) handleGetKeys(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"keys": s.orch.PublicKeys(),
	})
}

func (s *Server) handleListManifests(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"manifests": s.orch.Manifests(),
	})
}

func (s *Server) handleGetPolicyParams(w http.ResponseWriter, r *http.Request) {
	policyID := r.PathValue("policy_id")
	tenantID := resolveTenant(r, r.URL.Query().Get("tenant_id"))
	ov, err := s.orch.ParamStore().GetOverride(r.Context(), tenantID, policyID)
	if err == nil && ov != nil {
		writeJSON(w, http.StatusOK, ov)
		return
	}
	// Fall back to base policy defaults if no DB override has been saved yet.
	if base := s.orch.GetPolicy(policyID); base != nil {
		writeJSON(w, http.StatusOK, policy.ParamOverride{
			TenantID:  tenantID,
			PolicyID:  base.PolicyID,
			Mode:      base.Mode,
			Params:    base.Params,
			UpdatedBy: "git-default",
		})
		return
	}
	writeJSON(w, http.StatusNotFound, map[string]string{"error": "policy not found"})
}

func (s *Server) handleCompensate(w http.ResponseWriter, r *http.Request) {
	if !requireRole(w, r, "approve", "admin") {
		return
	}
	id := r.PathValue("id")
	if !s.requireExecutionTenant(w, r, id) {
		return
	}
	var req struct {
		Reason string `json:"reason"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)
	out, err := s.orch.Compensate(r.Context(), id, req.Reason)
	if err != nil {
		if errors.Is(err, coordinator.ErrExecutionNotFound) {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
			return
		}
		if errors.Is(err, coordinator.ErrToolNotCompensatable) || errors.Is(err, coordinator.ErrNotCompensatableState) {
			writeJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleVerifyReceipt(w http.ResponseWriter, r *http.Request) {
	var receipt proofs.SignedReceipt
	if err := json.NewDecoder(r.Body).Decode(&receipt); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"valid": false, "error": "invalid json body"})
		return
	}
	if err := s.orch.VerifyReceipt(receipt); err != nil {
		writeJSON(w, http.StatusOK, map[string]any{
			"valid":      false,
			"receipt_id": receipt.ReceiptID,
			"error":      err.Error(),
		})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"valid":          true,
		"receipt_id":     receipt.ReceiptID,
		"receipt_type":   receipt.ReceiptType,
		"signer_id":      receipt.SignerID,
		"content_sha256": receipt.ContentSHA256,
	})
}

func (s *Server) handleListExecutions(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	offset, _ := strconv.Atoi(q.Get("offset"))
	if limit <= 0 {
		limit = 50
	}
	tenant := q.Get("tenant_id")
	if caller, ok := verifiedCallerFromContext(r.Context()); ok {
		tenant = caller.TenantID
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"executions": s.orch.ListExecutionsFiltered(coordinator.ListFilter{
			State:  q.Get("state"),
			Tool:   q.Get("tool"),
			Tenant: tenant,
			Limit:  limit,
			Offset: offset,
		}),
		"limit":  limit,
		"offset": offset,
	})
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{
		"status":  "ok",
		"service": "detent",
		"mcp":     "2026-07-28",
	})
}

type apiKeyScopeContext struct{}

func toolAllowed(r *http.Request, tool string) bool {
	scopes, _ := r.Context().Value(apiKeyScopeContext{}).([]string)
	if scopes == nil {
		return true
	}
	for _, allowed := range scopes {
		if allowed == tool {
			return true
		}
	}
	return false
}
func (s *Server) handleExecute(w http.ResponseWriter, r *http.Request) {
	if !requireRole(w, r, "execute", "admin") {
		return
	}
	if s.orch == nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "orchestrator not initialized"})
		return
	}
	var cmd coordinator.ExecuteCommand
	if err := json.NewDecoder(r.Body).Decode(&cmd); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json body"})
		return
	}
	if cmd.IdempotencyKey == "" {
		cmd.IdempotencyKey = r.Header.Get("Idempotency-Key")
	}
	if verified, ok := verifiedCallerFromContext(r.Context()); ok {
		cmd.Caller.TenantID = verified.TenantID
		cmd.Caller.AgentID = verified.AgentID
		cmd.Caller.PrincipalID = verified.PrincipalID
	}

	if !toolAllowed(r, cmd.Tool) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "tool outside API key scope"})
		return
	}
	out, err := s.orch.Execute(r.Context(), cmd)
	if err != nil {
		if errors.Is(err, idempotency.ErrPayloadConflict) || errors.Is(err, idempotency.ErrResourceInFlight) {
			writeJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	status := http.StatusOK
	if out.State == coordinator.StateAwaitingApproval {
		status = http.StatusAccepted
	}
	writeJSON(w, status, out)
}

func (s *Server) handleGetExecution(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !s.requireExecutionTenant(w, r, id) {
		return
	}
	out, ok := s.orch.GetExecution(id)
	if !ok {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "execution not found"})
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleApproval(w http.ResponseWriter, r *http.Request) {
	if !requireRole(w, r, "approve", "admin") {
		return
	}
	var cmd coordinator.ApprovalCommand
	if err := json.NewDecoder(r.Body).Decode(&cmd); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json body"})
		return
	}
	if !s.requireExecutionTenant(w, r, cmd.ExecutionID) {
		return
	}
	if verified, ok := verifiedCallerFromContext(r.Context()); ok {
		if verified.PrincipalID != "" {
			cmd.ApproverID = verified.PrincipalID
		} else if verified.AgentID != "" {
			cmd.ApproverID = verified.AgentID
		}
	}
	out, err := s.orch.SubmitApproval(r.Context(), cmd)
	if err != nil {
		if errors.Is(err, approvals.ErrSelfApprovalNotAllowed) || errors.Is(err, approvals.ErrApprovalAlreadyUsed) {
			writeJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleUpdatePolicyParams(w http.ResponseWriter, r *http.Request) {
	if !requireRole(w, r, "admin") {
		return
	}
	policyID := r.PathValue("policy_id")
	var req policy.ParamOverride
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json body"})
		return
	}
	req.TenantID = resolveTenant(r, req.TenantID)
	req.PolicyID = policyID
	if req.Mode == "" {
		req.Mode = policy.ModeEnforce
	}
	if req.UpdatedBy == "" {
		req.UpdatedBy = "risk-admin"
	}
	if err := s.orch.ParamStore().SetOverride(r.Context(), req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, req)
}

func (s *Server) handleGetReceipts(w http.ResponseWriter, r *http.Request) {
	execID := r.PathValue("execution_id")
	if !s.requireExecutionTenant(w, r, execID) {
		return
	}
	receipts, ok := s.orch.GetReceipts(execID)
	if !ok {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "execution receipts not found"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"execution_id": execID,
		"receipts":     receipts,
	})
}

type mcpRequest struct {
	JSONRPC string         `json:"jsonrpc"`
	ID      any            `json:"id"`
	Method  string         `json:"method"`
	Params  map[string]any `json:"params"`
}

// handleMCP implements stateless MCP 2026-07-28 JSON-RPC 2.0 (tools/list and tools/call).
func (s *Server) handleMCP(w http.ResponseWriter, r *http.Request) {
	var req mcpRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"jsonrpc": "2.0", "error": map[string]any{"code": -32700, "message": "parse error"}})
		return
	}

	switch req.Method {
	case "tools/list":
		manifests := s.orch.Manifests()
		tools := make([]map[string]any, 0, len(manifests))
		for _, m := range manifests {
			if !toolAllowed(r, m.Tool) {
				continue
			}
			tools = append(tools, map[string]any{
				"name":          m.Tool,
				"reversibility": m.Reversibility,
				"description":   "Policy-bound tool executed through Detent verification and receipts.",
			})
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"jsonrpc": "2.0",
			"id":      req.ID,
			"result":  map[string]any{"tools": tools},
		})
	case "tools/call":
		if !requireRole(w, r, "execute", "admin") {
			return
		}
		name, _ := req.Params["name"].(string)
		if !toolAllowed(r, name) {
			writeJSON(w, http.StatusOK, map[string]any{"jsonrpc": "2.0", "id": req.ID, "error": map[string]any{"code": -32001, "message": "tool outside API key scope"}})
			return
		}
		args, _ := req.Params["arguments"].(map[string]any)
		idemKey := r.Header.Get("Idempotency-Key")
		if idemKey == "" {
			if k, ok := req.Params["idempotency_key"].(string); ok {
				idemKey = k
			}
		}
		caller := identity.CallerContext{
			TenantID:    "default",
			AgentID:     "mcp_agent",
			PrincipalID: "mcp_principal",
		}
		if verified, ok := verifiedCallerFromContext(r.Context()); ok {
			caller = verified
		}
		out, err := s.orch.Execute(r.Context(), coordinator.ExecuteCommand{
			Caller:         caller,
			Tool:           name,
			IdempotencyKey: idemKey,
			Input:          args,
		})
		if err != nil {
			writeJSON(w, http.StatusOK, map[string]any{
				"jsonrpc": "2.0",
				"id":      req.ID,
				"error":   map[string]any{"code": -32001, "message": err.Error()},
			})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"jsonrpc": "2.0",
			"id":      req.ID,
			"result":  out,
		})
	default:
		writeJSON(w, http.StatusOK, map[string]any{
			"jsonrpc": "2.0",
			"id":      req.ID,
			"error":   map[string]any{"code": -32601, "message": "method not found"},
		})
	}
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
