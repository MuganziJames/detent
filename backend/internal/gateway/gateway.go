package gateway

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/detent-dev/detent/internal/approvals"
	"github.com/detent-dev/detent/internal/execution/coordinator"
	"github.com/detent-dev/detent/internal/execution/idempotency"
	"github.com/detent-dev/detent/internal/identity"
	"github.com/detent-dev/detent/internal/policy"
	"github.com/detent-dev/detent/internal/proofs"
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
	return withRecover(withCORS(withAuth(withBodyLimit(1<<20, mux))))
}

type callerCtxKey struct{}

func verifiedCallerFromContext(ctx context.Context) (identity.CallerContext, bool) {
	c, ok := ctx.Value(callerCtxKey{}).(identity.CallerContext)
	return c, ok
}

// withAuth enforces HMAC-SHA256 workload bearer tokens across all /v1/* (except /v1/keys)
// and /mcp routes whenever DETENT_AUTH_SECRET is configured, storing the verified caller in r.Context().
func withAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		authSecret := os.Getenv("DETENT_AUTH_SECRET")
		if authSecret == "" || r.Method == http.MethodOptions {
			next.ServeHTTP(w, r)
			return
		}
		if r.URL.Path == "/healthz" || r.URL.Path == "/readyz" || r.URL.Path == "/v1/keys" {
			next.ServeHTTP(w, r)
			return
		}
		verified, err := identity.VerifyWorkloadToken(r.Header.Get("Authorization"), []byte(authSecret), time.Now().UTC())
		if err != nil {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": err.Error()})
			return
		}
		ctx := context.WithValue(r.Context(), callerCtxKey{}, identity.CallerContext{
			TenantID:    verified.TenantID,
			AgentID:     verified.AgentID,
			PrincipalID: verified.PrincipalID,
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
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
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
	tenantID := r.URL.Query().Get("tenant_id")
	if tenantID == "" {
		tenantID = "default"
	}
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
	id := r.PathValue("id")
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

func (s *Server) handleListExecutions(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"executions": s.orch.ListExecutions(50),
	})
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{
		"status":  "ok",
		"service": "detent",
		"mcp":     "2026-07-28",
	})
}

func (s *Server) handleExecute(w http.ResponseWriter, r *http.Request) {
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
	out, ok := s.orch.GetExecution(id)
	if !ok {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "execution not found"})
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleApproval(w http.ResponseWriter, r *http.Request) {
	var cmd coordinator.ApprovalCommand
	if err := json.NewDecoder(r.Body).Decode(&cmd); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json body"})
		return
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
	policyID := r.PathValue("policy_id")
	var req policy.ParamOverride
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json body"})
		return
	}
	if req.TenantID == "" {
		req.TenantID = "default"
	}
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
		name, _ := req.Params["name"].(string)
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
