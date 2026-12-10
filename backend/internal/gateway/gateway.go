package gateway

import (
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"time"

	"github.com/detent-dev/detent/internal/approvals"
	"github.com/detent-dev/detent/internal/execution/coordinator"
	"github.com/detent-dev/detent/internal/execution/idempotency"
	"github.com/detent-dev/detent/internal/identity"
	"github.com/detent-dev/detent/internal/policy"
)

type Server struct {
	orch *coordinator.Orchestrator
}

// NewHandler wires the HTTP + MCP 2026-07-28 ingress endpoints.
func NewHandler(orch *coordinator.Orchestrator) http.Handler {
	s := &Server{orch: orch}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", s.handleHealth)
	mux.HandleFunc("GET /v1/executions", s.handleListExecutions)
	mux.HandleFunc("POST /v1/execute", s.handleExecute)
	mux.HandleFunc("GET /v1/executions/{id}", s.handleGetExecution)
	mux.HandleFunc("POST /v1/approvals", s.handleApproval)
	mux.HandleFunc("PUT /v1/policies/{policy_id}/params", s.handleUpdatePolicyParams)
	mux.HandleFunc("GET /v1/receipts/{execution_id}", s.handleGetReceipts)
	mux.HandleFunc("POST /mcp", s.handleMCP)
	return withCORS(mux)
}

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, Idempotency-Key")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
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
	if authSecret := os.Getenv("DETENT_AUTH_SECRET"); authSecret != "" {
		verified, err := identity.VerifyWorkloadToken(r.Header.Get("Authorization"), []byte(authSecret), time.Now().UTC())
		if err != nil {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": err.Error()})
			return
		}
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
		writeJSON(w, http.StatusOK, map[string]any{
			"jsonrpc": "2.0",
			"id":      req.ID,
			"result": map[string]any{
				"tools": []map[string]any{
					{
						"name":        "payouts.disburse_invoice",
						"description": "Disburse an approved vendor invoice through Detent policy and ETag fencing.",
					},
				},
			},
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
		out, err := s.orch.Execute(r.Context(), coordinator.ExecuteCommand{
			Caller: identity.CallerContext{
				TenantID:    "default",
				AgentID:     "mcp_agent",
				PrincipalID: "mcp_principal",
			},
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
