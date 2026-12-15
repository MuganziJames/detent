export interface DetentClientOptions {
  baseUrl: string;
  apiKey?: string;
  tenantId?: string;
}

export interface ExecuteParams {
  tool: string;
  idempotencyKey: string;
  input: Record<string, unknown>;
  agentId?: string;
  onBehalfOf?: string;
  resourceKey?: string;
}

export interface SignedReceipt {
  receiptId: string;
  receiptType: 'DECISION' | 'OUTCOME';
  signerId: string;
  canonicalJson: string;
  contentSha256: string;
  signatureB64: string;
  issuedAt: string;
}

export interface ExecuteResult {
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

export interface ApprovalParams {
  approvalId: string;
  executionId: string;
  sessionId: string;
  approverId: string;
  decision: 'APPROVED' | 'REJECTED';
}

export class DetentClient {
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly tenantId: string;

  constructor(opts: DetentClientOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, '');
    this.apiKey = opts.apiKey;
    this.tenantId = opts.tenantId ?? 'default';
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.apiKey) h['Authorization'] = `Bearer ${this.apiKey}`;
    return h;
  }

  async execute(params: ExecuteParams): Promise<ExecuteResult> {
    const res = await fetch(`${this.baseUrl}/v1/execute`, {
      method: 'POST',
      headers: { ...this.headers(), 'Idempotency-Key': params.idempotencyKey },
      body: JSON.stringify({
        caller: {
          tenant_id: this.tenantId,
          agent_id: params.agentId ?? 'sdk_agent',
          principal_id: params.onBehalfOf ?? 'sdk_principal',
        },
        tool: params.tool,
        idempotency_key: params.idempotencyKey,
        resource_key: params.resourceKey,
        input: params.input,
      }),
    });
    const data = await res.json();
    if (!res.ok && res.status !== 202) {
      throw new Error(data.error || `Detent execute failed with HTTP ${res.status}`);
    }
    return data as ExecuteResult;
  }

  async approve(params: ApprovalParams): Promise<ExecuteResult> {
    const res = await fetch(`${this.baseUrl}/v1/approvals`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        approval_id: params.approvalId,
        execution_id: params.executionId,
        session_id: params.sessionId,
        approver_id: params.approverId,
        decision: params.decision,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Detent approve failed with HTTP ${res.status}`);
    return data as ExecuteResult;
  }

  async compensate(executionId: string, reason: string): Promise<ExecuteResult> {
    const res = await fetch(`${this.baseUrl}/v1/executions/${encodeURIComponent(executionId)}/compensate`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Detent compensate failed with HTTP ${res.status}`);
    return data as ExecuteResult;
  }

  async verifyReceipt(receipt: SignedReceipt): Promise<{ valid: boolean; signer_id?: string; error?: string }> {
    const res = await fetch(`${this.baseUrl}/v1/receipts/verify`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(receipt),
    });
    return (await res.json()) as { valid: boolean; signer_id?: string; error?: string };
  }
}
