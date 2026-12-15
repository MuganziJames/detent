export const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined) || 'http://localhost:8080';

export interface SignedReceipt {
  receiptId: string;
  receiptType: string;
  signerId: string;
  canonicalJson: string;
  contentSha256: string;
  signatureB64: string;
  issuedAt: string;
}

export interface ExecutionOutcome {
 agent_id?: string;
 principal_id?: string;
  input?: Record<string, unknown>;
  expires_at?: string;
  approval_reason?: string;
  execution_id: string;
  tool?: string;
  amount_minor?: number;
  state: string;
  verdict: string;
  shadow_verdict?: string;
  reason_codes?: string[];
  upstream_ref?: string;
  decision_receipt?: SignedReceipt;
  outcome_receipt?: SignedReceipt;
  idempotent_hit?: boolean;
}

export interface PolicyParamsResponse {
  tenant_id: string;
  policy_id: string;
  mode: 'shadow' | 'enforce';
  params: Record<string, unknown>;
  updated_by?: string;
}

export interface TimelineEvent {
  from_state: string;
  to_state: string;
  note?: string;
  at: string;
}

export interface BudgetBucket {
  tenant_id: string;
  bucket_key: string;
  window_start: string;
  window_end: string;
  limit_minor: number;
  reserved_minor: number;
}

export interface VerifyReceiptResponse {
  valid: boolean;
  receipt_id?: string;
  receipt_type?: string;
  signer_id?: string;
  content_sha256?: string;
  error?: string;
}

export interface APIKeyRecord {
  key_id: string;
  tenant_id: string;
  name: string;
  prefix: string;
  role: 'execute' | 'approve' | 'admin';
  created_at: string;
  plaintext_key?: string;
}

export async function checkBackendHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/healthz`);
    return res.ok;
  } catch {
    return false;
  }
}

export async function listExecutions(params?: {
  state?: string;
  tool?: string;
  limit?: number;
}): Promise<ExecutionOutcome[]> {
  const q = new URLSearchParams();
  if (params?.state) q.set('state', params.state);
  if (params?.tool) q.set('tool', params.tool);
  if (params?.limit) q.set('limit', String(params.limit));
  const qs = q.toString() ? `?${q.toString()}` : '';
  const res = await fetch(`${API_BASE}/v1/executions${qs}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { executions?: ExecutionOutcome[] };
  return data.executions ?? [];
}

export async function executeTool(params: {
  tool: 'payouts.disburse_invoice' | 'refunds.issue_refund';
  invoice_id: string;
  recipient: string;
  amount_minor: number;
  idempotency_key: string;
}): Promise<ExecutionOutcome> {
  const res = await fetch(`${API_BASE}/v1/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      caller: { tenant_id: 'default', agent_id: 'console_agent', principal_id: 'req_console' },
      tool: params.tool,
      idempotency_key: params.idempotency_key,
      input: {
        invoice_id: params.invoice_id,
        recipient: params.recipient,
        amount_minor: params.amount_minor,
      },
    }),
  });
  const data = await res.json();
  if (!res.ok && res.status !== 202) throw new Error(data.error || `HTTP ${res.status}`);
  return data as ExecutionOutcome;
}

export async function executePayout(params: {
  invoice_id: string;
  recipient: string;
  amount_minor: number;
  idempotency_key: string;
}): Promise<ExecutionOutcome> {
  return executeTool({ ...params, tool: 'payouts.disburse_invoice' });
}

export async function compensateExecution(executionId: string, reason: string): Promise<ExecutionOutcome> {
  const res = await fetch(`${API_BASE}/v1/executions/${encodeURIComponent(executionId)}/compensate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as ExecutionOutcome;
}

export async function submitApproval(params: {
  approval_id: string;
  execution_id: string;
  session_id: string;
  approver_id: string;
  decision: 'APPROVED' | 'REJECTED';
  reason?: string;
}): Promise<ExecutionOutcome> {
  const res = await fetch(`${API_BASE}/v1/approvals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as ExecutionOutcome;
}

export async function verifyReceipt(receipt: SignedReceipt): Promise<VerifyReceiptResponse> {
  const res = await fetch(`${API_BASE}/v1/receipts/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(receipt),
  });
  return (await res.json()) as VerifyReceiptResponse;
}

export async function getTimeline(executionId: string): Promise<TimelineEvent[]> {
  const res = await fetch(`${API_BASE}/v1/executions/${encodeURIComponent(executionId)}/timeline`);
  if (!res.ok) return [];
  const data = (await res.json()) as { events?: TimelineEvent[] };
  return data.events ?? [];
}

export async function getBudgets(): Promise<BudgetBucket[]> {
  const res = await fetch(`${API_BASE}/v1/budgets`);
  if (!res.ok) return [];
  const data = (await res.json()) as { buckets?: BudgetBucket[] };
  return data.buckets ?? [];
}

export async function getPolicyParams(policyId: string): Promise<PolicyParamsResponse> {
  const res = await fetch(`${API_BASE}/v1/policies/${encodeURIComponent(policyId)}/params`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as PolicyParamsResponse;
}

export async function updatePolicyParams(
  policyId: string,
  payload: {
    tenant_id: string;
    mode: 'shadow' | 'enforce';
    updated_by: string;
    params: Record<string, unknown>;
  }
): Promise<void> {
  const res = await fetch(`${API_BASE}/v1/policies/${encodeURIComponent(policyId)}/params`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
}

export async function listApiKeys(): Promise<APIKeyRecord[]> {
  const res = await fetch(`${API_BASE}/v1/api-keys`);
  if (!res.ok) return [];
  const data = (await res.json()) as { api_keys?: APIKeyRecord[] };
  return data.api_keys ?? [];
}

export async function createApiKey(name: string, role: 'execute' | 'approve' | 'admin'): Promise<APIKeyRecord> {
  const res = await fetch(`${API_BASE}/v1/api-keys`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenant_id: 'default', name, role }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as APIKeyRecord;
}

export function exportAuditBundleUrl(limit = 100): string {
  return `${API_BASE}/v1/receipts/export?limit=${limit}`;
}

export async function revokeApiKey(keyId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/v1/api-keys/${encodeURIComponent(keyId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
}

export interface ConnectorStatus {
  connector_id: string;
  display_name: string;
  base_url: string;
  auth_type: 'bearer' | 'basic' | 'custom_header';
  header_name: string;
  masked_preview: string;
  configured: boolean;
  revoked: boolean;
  key_version: number;
  last_probed_at?: string;
  last_probe_ok?: boolean;
  updated_at?: string;
}

export interface ProbeResult {
  connector_id: string;
  ok: boolean;
  status_code: number;
  latency_ms: number;
  message: string;
}

export interface SimulateResult {
  policy_id: string;
  mode: 'enforce' | 'shadow';
  verdict: string;
  shadow_verdict?: string;
  reason_codes: string[];
  rule_traces?: Array<{ rule_id: string; matched: boolean; outcome: string }>;
}

export async function listConnectors(): Promise<ConnectorStatus[]> {
  const res = await fetch(`${API_BASE}/v1/connectors`);
  if (!res.ok) return [];
  const data = (await res.json()) as { connectors?: ConnectorStatus[] };
  return data.connectors ?? [];
}

export async function upsertConnectorCredential(
  connectorId: string,
  payload: {
    display_name?: string;
    base_url?: string;
    auth_type?: 'bearer' | 'basic' | 'custom_header';
    header_name?: string;
    secret: string;
  }
): Promise<ConnectorStatus> {
  const res = await fetch(`${API_BASE}/v1/connectors/${encodeURIComponent(connectorId)}/credential`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenant_id: 'default', ...payload }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as ConnectorStatus;
}

export async function revokeConnectorCredential(connectorId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/v1/connectors/${encodeURIComponent(connectorId)}/credential`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
}

export async function probeConnector(connectorId: string): Promise<ProbeResult> {
  const res = await fetch(`${API_BASE}/v1/connectors/${encodeURIComponent(connectorId)}/probe`, {
    method: 'POST',
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as ProbeResult;
}

export async function simulatePolicy(payload: {
  tool: string;
  input: Record<string, unknown>;
  state?: Record<string, unknown>;
  budgets?: Record<string, unknown>;
  params_override?: Record<string, unknown>;
}): Promise<SimulateResult> {
  const res = await fetch(`${API_BASE}/v1/policies/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as SimulateResult;
}
