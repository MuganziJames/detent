package identity

// CallerContext binds an authenticated caller to a server-managed execution_context_id.
type CallerContext struct {
	TenantID           string `json:"tenant_id"`
	AgentID            string `json:"agent_id"`
	PrincipalID        string `json:"principal_id"`
	Role               string `json:"role,omitempty"`
	ExecutionContextID string `json:"execution_context_id"`
}
