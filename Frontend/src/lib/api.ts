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

export async function checkBackendHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/healthz`);
    return res.ok;
  } catch {
    return false;
  }
}

export async function listExecutions(): Promise<ExecutionOutcome[]> {
  const res = await fetch(`${API_BASE}/v1/executions`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { executions?: ExecutionOutcome[] };
  return data.executions ?? [];
}

export async function executePayout(params: {
  invoice_id: string;
  recipient: string;
  amount_minor: number;
  idempotency_key: string;
}): Promise<ExecutionOutcome> {
  const res = await fetch(`${API_BASE}/v1/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      caller: { tenant_id: 'default', agent_id: 'ap_payout_agent', principal_id: 'req_console' },
      tool: 'payouts.disburse_invoice',
      idempotency_key: params.idempotency_key,
      input: {
        invoice_id: params.invoice_id,
        recipient: params.recipient,
        amount_minor: params.amount_minor,
      },
    }),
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
