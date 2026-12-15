export interface CodeTab {
  label: string;
  lang: string;
  code: string;
}

export type DocBlock =
  | { type: 'h2'; id: string; text: string }
  | { type: 'h3'; id: string; text: string }
  | { type: 'p'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'code'; tabs: CodeTab[] }
  | { type: 'callout'; tone: 'note' | 'warning'; title: string; text: string }
  | { type: 'table'; head: string[]; rows: string[][] };

export interface DocPage {
  slug: string;
  group: string;
  title: string;
  description: string;
  blocks: DocBlock[];
}

const PAYOUT_MANIFEST = `tool: payouts.disburse_invoice
manifest_version: "1.0.0"
adapter: customer-payout-adapter
resource_key_expr: "input.invoice_id"
reversibility: irreversible

execution_capabilities:
  idempotency:
    supported: true
    strategy: provider_key
    header: Idempotency-Key
    retention_seconds: 86400
  reconciliation:
    supported: true
    strategy: lookup_by_idempotency_key
  concurrency:
    strategy: detent_serialized
  compensation:
    supported: false
  outcome_verification:
    strategy: provider_resource_lookup

pre_commit_reservation:
  source: erp_invoices
  action: erp.lock_invoice_for_payout
  release_on_deterministic_reject: erp.unlock_invoice

state_requirements:
  consistency:
    max_source_skew_ms: 5000
    require_all_sources: true
    fail_closed: true
  sources:
    - source: erp_invoices
      max_age_ms: 30000
      required_consistency: FENCED
    - source: crm_accounts
      max_age_ms: 60000
      required_consistency: OBSERVED`;

const PAYOUT_POLICY = `policy_id: POL-BOUNDED-PAYOUT@v1
target_tool: payouts.disburse_invoice
mode: enforce
fail_closed_on_stale_state: true

params:
  autonomous_ceiling_minor: 50000      # $500.00
  vendor_30d_cap_minor: 5000000        # $50,000.00
  approvers: ["treasury-ops"]

rules:
  - id: cross_system_and_provenance_check
    expr: >
      state.erp_invoices.status == "approved" &&
      state.erp_invoices.open_dispute == false &&
      state.crm_accounts.payout_hold == false &&
      input.recipient_hmac == state.erp_invoices.verified_vendor_hmac &&
      input.amount_minor <= state.erp_invoices.payable_balance_minor &&
      (budgets.vendor_30d_reserved_minor + input.amount_minor) <= params.vendor_30d_cap_minor
    on_fail: DENY

  - id: bounded_autonomy_ceiling
    expr: input.amount_minor > params.autonomous_ceiling_minor
    on_match: ESCALATE
    approvers_ref: params.approvers
    segregation_of_duties:
      disallow_requester: true`;

export const DOC_PAGES: DocPage[] = [
  {
    slug: 'introduction',
    group: 'Get started',
    title: 'Introduction',
    description: 'What Detent is and when to use it.',
    blocks: [
      {
        type: 'p',
        text: 'Detent is policy-bound transaction execution infrastructure for autonomous AI. AI agents decide what to do. Detent sits between those agents and consequential APIs such as payouts, refunds, ERPs, and CRMs. It checks fresh business state, evaluates deterministic policies, coordinates the write, and signs a verifiable receipt of what happened.',
      },
      { type: 'h2', id: 'pipeline', text: 'The five stage pipeline' },
      {
        type: 'table',
        head: ['Stage', 'What happens'],
        rows: [
          ['1. Ingress and identity', 'Authenticate the caller, bind tenant, agent, and principal, and resolve the pinned tool manifest.'],
          ['2. State snapshot', 'Fetch versioned state from each source, enforcing max_age_ms freshness and max_source_skew_ms skew.'],
          ['3. Policy gate', 'Evaluate Git-versioned CEL rules with Risk-owned parameters. Emit ALLOW, ESCALATE, DENY, or REFUSE.'],
          ['4. Lock and execute', 'Reserve the resource, reserve budget atomically, sign the decision, call the upstream API, reconcile on timeout.'],
          ['5. Signed receipts', 'Emit a Decision Receipt and an Outcome Receipt under separate Ed25519 keys, verifiable offline.'],
        ],
      },
      { type: 'h2', id: 'verdicts', text: 'Verdicts' },
      {
        type: 'list',
        items: [
          '`ALLOW`: every rule passed, execution continues.',
          '`ESCALATE`: a rule requires a human. The execution moves to `AWAITING_APPROVAL`.',
          '`DENY`: a rule failed. Nothing is sent upstream.',
          '`REFUSE`: Detent could not assess safely (stale state, skew, missing source, or an evaluation error). It fails closed.',
        ],
      },
      { type: 'h2', id: 'when', text: 'When to use Detent' },
      {
        type: 'p',
        text: 'Use Detent when an agent can move money or change records in systems that cannot share one database transaction. If you have a single service with a single database, a local ACID transaction is the right answer. Detent complements IAM, API gateways, and workflow engines such as Temporal. It does not replace them.',
      },
      {
        type: 'callout',
        tone: 'note',
        title: 'Runs on your infrastructure',
        text: 'Detent is a single Go binary backed by your own PostgreSQL. Outbound requests go to the upstream URLs configured by the operator.',
      },
    ],
  },
  {
    slug: 'how-it-works',
    group: 'Get started',
    title: 'How it works',
    description: 'The Gate and Executor trust boundary and the execution state machine.',
    blocks: [
      {
        type: 'p',
        text: 'With DATABASE_URL configured, executions are persisted in PostgreSQL. The coordinator restricts state transitions. A committed compensatable execution can explicitly enter COMPENSATING.',
      },
      { type: 'h2', id: 'states', text: 'Execution states' },
      {
        type: 'code',
        tabs: [
          {
            label: 'Lifecycle',
            lang: 'text',
            code: `RECEIVED -> EVALUATING -> AWAITING_APPROVAL (optional)
         -> RE_EVALUATING -> RESERVING -> SIGNING_DECISION -> EXECUTING
         -> COMMITTED | DENIED | REFUSED | UNKNOWN_OUTCOME
UNKNOWN_OUTCOME -> COMMITTED | ESCALATED
COMMITTED -> COMPENSATING -> COMPENSATED | ESCALATED`,
          },
        ],
      },
      { type: 'h2', id: 'gate-executor', text: 'Gate and Executor' },
      {
        type: 'p',
        text: 'Detent signs two kinds of receipts with two different Ed25519 keys. The Gate signs the Decision Receipt after pre-commit reservations succeed. The Executor signs the Outcome Receipt after the upstream call. The current server runs both signing roles in one process with separate keys.',
      },
      { type: 'h2', id: 'approval', text: 'Approvals always re-evaluate' },
      {
        type: 'p',
        text: 'An approved execution never jumps straight to `EXECUTING`. It moves to `RE_EVALUATING`, fetches a fresh snapshot, and checks the currently active policy again. An approval granted hours ago cannot push through a payment against stale state.',
      },
      { type: 'h2', id: 'crash', text: 'Crash safety' },
      {
        type: 'list',
        items: [
          'State transitions are conditional SQL updates, so two workers cannot move the same row.',
          'Timeouts after an upstream write move to `UNKNOWN_OUTCOME`. Detent never unlocks or retries blindly. A reconcile job in the transactional outbox queries the upstream by idempotency key.',
          'The outbox uses `FOR UPDATE SKIP LOCKED` with durable leases, so a crashed worker releases its job automatically.',
        ],
      },
    ],
  },
  {
    slug: 'quickstart',
    group: 'Get started',
    title: 'Quickstart',
    description: 'Run Detent locally and make your first execution in ten minutes.',
    blocks: [
      {
        type: 'p',
        text: 'Use the Go version in backend/go.mod. PostgreSQL enables durable stores. Leave DATABASE_URL unset for an in-memory reference demo.',
      },
      { type: 'h2', id: 'configure', text: '1. Configure' },
      {
        type: 'code',
        tabs: [
          {
            label: 'Terminal',
            lang: 'bash',
            code: `cd backend
cp .env.example .env
go run ./cmd/detent keygen
# paste all three printed key lines into .env
# set DATABASE_URL=postgresql://user:pass@localhost:5432/detent`,
          },
        ],
      },
      { type: 'h2', id: 'run', text: '2. Start the server' },
      {
        type: 'code',
        tabs: [
          {
            label: 'Terminal',
            lang: 'bash',
            code: `go run ./cmd/detent
# connected to PostgreSQL and verified migrations
# detent server listening on :8080`,
          },
        ],
      },
      { type: 'h2', id: 'auto', text: '3. An allowed payout' },
      {
        type: 'code',
        tabs: [
          {
            label: 'Request',
            lang: 'bash',
            code: `curl -X POST http://localhost:8080/v1/execute \\
  -H "Content-Type: application/json" \\
  -d '{
    "caller": {"tenant_id":"default","agent_id":"ap_agent","principal_id":"req_1"},
    "tool": "payouts.disburse_invoice",
    "idempotency_key": "quickstart-1",
    "input": {"invoice_id":"inv_1001","recipient":"vendor_acme_01","amount_minor":40000}
  }'`,
          },
          {
            label: 'Response',
            lang: 'json',
            code: `{
  "execution_id": "exec_44d0c0dc043d",
  "state": "COMMITTED",
  "verdict": "ALLOW",
  "reason_codes": ["policy_passed"],
  "upstream_ref": "pay_exec_44d0c0dc043d"
}`,
          },
        ],
      },
      { type: 'h2', id: 'escalate', text: '4. An escalated payout' },
      {
        type: 'p',
        text: 'Send `amount_minor: 120000` for `inv_2002`. It is above the autonomous ceiling, so you get `202 Accepted` with `state: AWAITING_APPROVAL`.',
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'Approve',
            lang: 'bash',
            code: `curl -X POST http://localhost:8080/v1/approvals \\
  -H "Content-Type: application/json" \\
  -d '{
    "approval_id": "appr_1",
    "execution_id": "<execution_id from the 202 response>",
    "session_id": "sess_1",
    "approver_id": "treasury_officer_1",
    "decision": "APPROVED"
  }'`,
          },
        ],
      },
      { type: 'h2', id: 'verify', text: '5. Verify the receipt' },
      {
        type: 'p',
        text: 'Post any `decision_receipt` or `outcome_receipt` from a response to `/v1/receipts/verify`. Change one byte and it returns `valid: false`.',
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'Request',
            lang: 'bash',
            code: `curl -X POST http://localhost:8080/v1/receipts/verify \\
  -H "Content-Type: application/json" \\
  -d @decision-receipt.json`,
          },
          {
            label: 'Response',
            lang: 'json',
            code: `{
  "valid": true,
  "receipt_type": "DECISION",
  "signer_id": "detent-gate-1"
}`,
          },
        ],
      },
    ],
  },
  {
    slug: 'manifests',
    group: 'Core concepts',
    title: 'Tool manifests',
    description: 'Declare what a tool does, how it reverses, and which state it needs.',
    blocks: [
      {
        type: 'p',
        text: 'A manifest is a YAML file that pins a tool to its adapter, resource key, reversibility class, upstream capabilities, and required state sources. The current coordinator fetches erp_invoices and crm_accounts, with acct_acme_01 as the account resource. Custom source layouts require coordinator changes.',
      },
      {
        type: 'code',
        tabs: [{ label: 'manifests/payouts-disburse.yaml', lang: 'yaml', code: PAYOUT_MANIFEST }],
      },
      { type: 'h2', id: 'reversibility', text: 'Reversibility' },
      {
        type: 'table',
        head: ['Class', 'Meaning'],
        rows: [
          ['irreversible', 'Cannot be undone through Detent. A compensation request returns 409 Conflict.'],
          ['compensatable', 'Has a declared inverse. `POST /v1/executions/{id}/compensate` runs it and releases reserved budget.'],
          ['reversible', 'Can be rolled back without side effects.'],
        ],
      },
      { type: 'h2', id: 'capabilities', text: 'Execution capabilities' },
      {
        type: 'p',
        text: 'The execution_capabilities block declares the integration contract. Validate it against the upstream implementation. The coordinator requires a locking interface when pre_commit_reservation is configured, and unknown outcomes use reconciliation when the adapter declares support.',
      },
    ],
  },
  {
    slug: 'consistency',
    group: 'Core concepts',
    title: 'Consistency guarantees',
    description: 'OBSERVED, SERIALIZED, and FENCED, scoped honestly per source.',
    blocks: [
      {
        type: 'p',
        text: 'Separate vendors cannot share an atomic commit. Detent does not pretend otherwise. It records the consistency level it actually achieved for each source in the receipt.',
      },
      {
        type: 'table',
        head: ['Level', 'Guarantee', 'Mechanism'],
        rows: [
          ['OBSERVED', 'The read was fresh and skew bounded. The upstream may still change afterwards.', 'StateSnapshot with max_age_ms and max_source_skew_ms'],
          ['SERIALIZED', 'No two conflicting executions routed through Detent run at once, even with different idempotency keys.', 'PostgreSQL unique partial index on (tenant_id, resource_key) plus atomic budget counters'],
          ['FENCED', 'The upstream itself rejects the write if the state changed.', 'Conditional reservation with ETag and If-Match before the decision is signed'],
        ],
      },
      { type: 'h2', id: 'resource-lock', text: 'Resource lock' },
      {
        type: 'p',
        text: 'The partial index covers `RESERVING`, `SIGNING_DECISION`, `EXECUTING`, `UNKNOWN_OUTCOME`, and `COMPENSATING`. A second request for the same invoice fails with `409 Conflict` until the first finishes.',
      },
      { type: 'h2', id: 'budgets', text: 'Budget reservations' },
      {
        type: 'p',
        text: 'The current PostgreSQL budget uses a UTC calendar-month window and a tenant-level vendor_30d bucket. Reservation is one conditional `UPDATE ... WHERE reserved_minor + amount <= limit_minor`, so ten concurrent agents cannot jointly exceed a vendor cap. A reservation is released only on deterministic rejection or compensation, never on a timeout.',
      },
      { type: 'h2', id: 'refuse', text: 'Fail closed' },
      {
        type: 'p',
        text: 'If a source is older than `max_age_ms`, or sources disagree by more than `max_source_skew_ms`, the verdict is `REFUSE` with a `not_assessable` reason. That is deliberately different from `DENY`, because Detent could not tell whether the action was valid.',
      },
      {
        type: 'callout',
        tone: 'warning',
        title: 'Pre-commit requirement',
        text: 'A configured pre_commit_reservation requires an adapter implementing PreCommitLocker. Missing support or a rejected lock refuses execution. The coordinator currently uses fixed ERP and CRM source requirements.',
      },
    ],
  },
  {
    slug: 'policies',
    group: 'Core concepts',
    title: 'Policies',
    description: 'CEL rules in Git, thresholds edited at runtime.',
    blocks: [
      {
        type: 'p',
        text: 'Engineers own the CEL rules in Git. Risk and Finance teams own the numbers. Rules reference thresholds through `params.*`, so changing a limit never needs a deploy.',
      },
      {
        type: 'code',
        tabs: [{ label: 'manifests/payout-control.yaml', lang: 'yaml', code: PAYOUT_POLICY }],
      },
      { type: 'h2', id: 'variables', text: 'CEL variables' },
      {
        type: 'table',
        head: ['Variable', 'Contents'],
        rows: [
          ['input.*', 'The tokenized tool arguments. Sensitive identifiers such as `recipient` become `recipient_hmac`. Amounts are integer minor units.'],
          ['state.<source>.*', 'Fields from each fresh state snapshot, for example `state.erp_invoices.status`.'],
          ['budgets.*', 'Current tenant-level UTC calendar-month budget counters in PostgreSQL.'],
          ['params.*', 'Runtime parameters set through the API or the Console.'],
        ],
      },
      { type: 'h2', id: 'provenance', text: 'Field level provenance' },
      {
        type: 'p',
        text: 'The rule `input.recipient_hmac == state.erp_invoices.verified_vendor_hmac` proves the payee came from the system of record, not from text an attacker planted in a ticket. This is precise, and it needs no classifier.',
      },
      { type: 'h2', id: 'runtime', text: 'Runtime parameters' },
      {
        type: 'code',
        tabs: [
          {
            label: 'Update',
            lang: 'bash',
            code: `curl -X PUT http://localhost:8080/v1/policies/POL-BOUNDED-PAYOUT@v1/params \\
  -H "Content-Type: application/json" \\
  -d '{
    "tenant_id": "default",
    "mode": "enforce",
    "updated_by": "risk-lead",
    "params": {
      "autonomous_ceiling_minor": 75000,
      "vendor_30d_cap_minor": 5000000,
      "approvers": ["treasury-ops"]
    }
  }'`,
          },
        ],
      },
      { type: 'h2', id: 'modes', text: 'Shadow and enforce' },
      {
        type: 'p',
        text: 'In `shadow` mode the engine evaluates every rule and records what would have happened, but non-ALLOW verdicts do not block. Start there, review the results, then switch to `enforce`.',
      },
    ],
  },
  {
    slug: 'approvals-rollback',
    group: 'Core concepts',
    title: 'Approvals and recovery',
    description: 'Human escalation, timeouts, and compensation.',
    blocks: [
      { type: 'h2', id: 'approvals', text: 'Approvals' },
      {
        type: 'list',
        items: [
          'A rule with `on_match: ESCALATE` parks the execution in `AWAITING_APPROVAL` and returns `202 Accepted`.',
          'An approval is keyed by approval id, action digest, and session. It is consumed once, so replaying it fails with `409`.',
          'Segregation of duties: the requester cannot approve their own request.',
          'After approval the execution re-evaluates against fresh state before anything executes.',
          'Pending responses include expires_at and the tokenized input. Approval and rejection accept an optional reason, persisted as approval_reason.',
        ],
      },
      { type: 'h2', id: 'timeouts', text: 'Timeouts and UNKNOWN_OUTCOME' },
      {
        type: 'p',
        text: 'If the upstream write may have succeeded but the response never arrived, the execution enters `UNKNOWN_OUTCOME`. The ERP lock and budget reservation stay in place. A reconcile job asks the upstream for the result by idempotency key. A found result commits the execution. A missing result escalates it to a person.',
      },
      { type: 'h2', id: 'compensation', text: 'Compensation' },
      {
        type: 'code',
        tabs: [
          {
            label: 'Request',
            lang: 'bash',
            code: `curl -X POST http://localhost:8080/v1/executions/exec_44d0c0dc043d/compensate \\
  -H "Content-Type: application/json" \\
  -d '{"reason":"customer_cancelled"}'`,
          },
          {
            label: 'Response',
            lang: 'json',
            code: `{
  "execution_id": "exec_44d0c0dc043d",
  "state": "COMPENSATED",
  "reason_codes": ["compensated"],
  "upstream_ref": "comp_pay_exec_44d0c0dc043d"
}`,
          },
        ],
      },
      {
        type: 'p',
        text: 'Only `COMMITTED` executions of `compensatable` tools qualify. Budget is released and a new Outcome Receipt is signed. If the inverse call fails, the execution moves to `ESCALATED`.',
      },
    ],
  },
  {
    slug: 'audit-receipts',
    group: 'Core concepts',
    title: 'Receipts and verification',
    description: 'Paired Ed25519 receipts that anyone can verify offline.',
    blocks: [
      {
        type: 'p',
        text: 'Every decision produces a Decision Receipt. Every completed action produces an Outcome Receipt that points back to the decision by hash. Both are serialized as RFC 8785 canonical JSON and signed with Ed25519.',
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'Decision Receipt',
            lang: 'json',
            code: `{
  "schemaVersion": "0.1.0",
  "decisionId": "dec_01JFD9A4C2",
  "decisionType": "preActionAuthorization",
  "decisionMaker": { "id": "detent-gate-1" },
  "proposedAction": {
    "actionType": "payouts.disburse_invoice",
    "parametersDigest": { "sha256": "9165c850b7e0..." }
  },
  "policyBoundary": {
    "policyId": "POL-BOUNDED-PAYOUT@v1",
    "policyDigest": { "sha256": "43789b41915a..." }
  },
  "evidenceRefs": [
    { "relation": "state:erp_invoices:etag_v1", "consistency": "FENCED",
      "digest": { "sha256": "7b21e409a8c1..." } }
  ],
  "decision": { "verdict": "ALLOW", "reasonCodes": ["policy_passed"] },
  "privacy": { "rawInputsIncluded": false, "redactionProfile": "detent-fin-hmac-v1" }
}`,
          },
          {
            label: 'Outcome Receipt',
            lang: 'json',
            code: `{
  "schemaVersion": "0.1.0",
  "outcomeId": "out_8a31c0e9",
  "executor": { "id": "detent-executor-1" },
  "decisionRef": { "sha256": "<content hash of the Decision Receipt>" },
  "status": "executed",
  "upstreamRef": "pay_exec_44d0c0dc043d",
  "effectDigest": { "sha256": "5f0c2e..." }
}`,
          },
        ],
      },
      { type: 'h2', id: 'layers', text: 'Two layer verification' },
      {
        type: 'table',
        head: ['Layer', 'Checks'],
        rows: [
          ['Pair verification in Go', 'Ed25519 signatures under separate Gate and Executor keys, canonical bytes, SHA-256 content hash, and the decisionRef link.'],
          ['Evidence replay in Go', 'The state snapshot digest and policy digest match the receipt, freshness and skew hold, and the exact CEL policy replayed on the tokenized inputs gives the same verdict.'],
        ],
      },
      { type: 'h2', id: 'keys', text: 'Public keys' },
      {
        type: 'p',
        text: '`GET /v1/keys` returns the Gate and Executor public keys so auditors can verify without trusting your server. The CLI verifies one signed receipt against a supplied public key. Pair binding and evidence replay are available through the Go verification functions.',
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'Offline CLI',
            lang: 'bash',
            code: `cd backend
go run ./cmd/detent verify -receipt decision.json -pubkey <base64-ed25519-public-key>`,
          },
        ],
      },
    ],
  },
  {
    slug: 'mcp-proxy',
    group: 'Connect',
    title: 'MCP endpoint',
    description: 'JSON-RPC tools/list and tools/call over HTTP.',
    blocks: [
      {
        type: 'p',
        text: 'POST /mcp implements JSON-RPC tools/list and tools/call. Check client compatibility with this limited method set. Detent manages execution context and idempotency.',
      },
      { type: 'h2', id: 'list', text: 'tools/list' },
      {
        type: 'code',
        tabs: [
          {
            label: 'Request',
            lang: 'json',
            code: `{ "jsonrpc": "2.0", "id": 1, "method": "tools/list" }`,
          },
          {
            label: 'Response',
            lang: 'json',
            code: `{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "tools": [
      { "name": "payouts.disburse_invoice", "reversibility": "irreversible" },
      { "name": "refunds.issue_refund", "reversibility": "compensatable" }
    ]
  }
}`,
          },
        ],
      },
      { type: 'h2', id: 'call', text: 'tools/call' },
      {
        type: 'code',
        tabs: [
          {
            label: 'Request',
            lang: 'json',
            code: `{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "refunds.issue_refund",
    "idempotency_key": "refund-8821",
    "arguments": { "invoice_id": "inv_1001", "recipient": "vendor_acme_01", "amount_minor": 12000 }
  }
}`,
          },
        ],
      },
      {
        type: 'p',
        text: 'The result carries the same execution outcome as `/v1/execute`. Check `result.state` for `COMMITTED`, `AWAITING_APPROVAL`, `DENIED`, or `REFUSED`. Failures that happen before an execution exists come back as a JSON-RPC `error` object.',
      },
      {
        type: 'callout',
        tone: 'note',
        title: 'Authentication',
        text: 'When `DETENT_AUTH_SECRET` is set, send `Authorization: Bearer <workload token>`. The verified tenant, agent, and principal replace any values in the body.',
      },
    ],
  },
  {
    slug: 'connectors',
    group: 'Connect',
    title: 'Connectors',
    description: 'Wire Detent to real upstream APIs.',
    blocks: [
      {
        type: 'p',
        text: 'A connector implements three methods: `FetchState`, `Execute`, and `Reconcile`. Detent ships a reference adapter for local development and a generic HTTP adapter for real upstream APIs.',
      },
      {
        type: 'table',
        head: ['Method', 'Responsibility'],
        rows: [
          ['FetchState', 'GET the source resource. Version comes from the ETag header, with Last-Modified or updated_at as the source timestamp.'],
          ['Execute', 'POST the write with the Idempotency-Key header. Timeouts, 5xx, 408, and 429 are uncertain outcomes. Other unsuccessful HTTP responses are deterministic rejections.'],
          ['Reconcile', 'GET the result by idempotency key to settle `UNKNOWN_OUTCOME` without a second write.'],
        ],
      },
      { type: 'h2', id: 'http-mode', text: 'Enable HTTP execution' },
      { type: 'p', text: 'Set DETENT_CONNECTOR_MODE=http, DETENT_HTTP_BASE_URL, and DETENT_HTTP_CONNECTOR_ID. Configure DETENT_HTTP_INVOICE_PATH, DETENT_HTTP_ACCOUNT_PATH, DETENT_HTTP_EXECUTE_PATH, DETENT_HTTP_RECONCILE_PATH, DETENT_HTTP_LOCK_PATH, and DETENT_HTTP_UNLOCK_PATH as shown in backend/.env.example. HTTP mode serves the selected manifest. It uses the same vault store as the credential API. The connector receives tokenized input including recipient_hmac.' },
      { type: 'h2', id: 'fencing', text: 'Pre-commit fencing' },
      {
        type: 'p',
        text: 'For FENCED sources the adapter sends a conditional write with `If-Match: <etag>` before the decision is signed. A `412 Precondition Failed` means someone changed the record, and the execution is refused.',
      },
      {
        type: 'callout',
        tone: 'note',
        title: 'Local development',
        text: 'The reference adapter holds sample invoices `inv_1001` and `inv_2002` in memory for local execution. Their source timestamps are set at startup. Run the example promptly after starting the backend, or restart it to refresh the fixtures.',
      },
    ],
  },
  {
    slug: 'credential-vault',
    group: 'Connect',
    title: 'Credential vault',
    description: 'AES-256-GCM encrypted upstream secrets injected only at flight time.',
    blocks: [
      {
        type: 'p',
        text: 'AI agents should never hold your Stripe, NetSuite, or ERP API keys. Detent encrypts upstream connector credentials with AES-256-GCM inside PostgreSQL using `DETENT_VAULT_MASTER_KEY_B64` and decrypts them only in memory when httpadapter attaches authentication to an outbound request.',
      },
      {
        type: 'list',
        items: [
          'Plaintext secrets are never returned by any API endpoint after saving. Only a masked preview such as `sk_live_••••7f2c` is shown.',
          'Revoking a credential blocks subsequent credential resolutions. Requests already sent upstream can still complete.',
          'Use `POST /v1/connectors/{id}/probe` or the Test connection button in the Console to verify live upstream connectivity.',
        ],
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'Store or rotate key',
            lang: 'bash',
            code: `curl -X PUT http://localhost:8080/v1/connectors/payments-rail/credential \\
  -H "Content-Type: application/json" \\
  -d '{
    "display_name": "Payments Rail",
    "base_url": "https://api.payments.internal/health",
    "auth_type": "bearer",
    "secret": "sk_live_your_real_secret_7f2c"
  }'`,
          },
          {
            label: 'Response',
            lang: 'json',
            code: `{
  "connector_id": "payments-rail",
  "masked_preview": "sk_live_••••7f2c",
  "configured": true,
  "key_version": 1
}`,
          },
        ],
      },
    ],
  },
  {
    slug: 'sdk',
    group: 'Connect',
    title: 'TypeScript SDK',
    description: 'Zero-dependency TypeScript client for governed tool execution.',
    blocks: [
      {
        type: 'p',
        text: 'Use the local SDK source or link the sdk directory in your workspace. Registry publication is unverified. The `@detent/sdk` client in `sdk/src/index.ts` wraps `/v1/execute`, `/v1/approvals`, `/v1/executions/{id}/compensate`, and `/v1/receipts/verify` with zero external dependencies.',
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'execute.ts',
            lang: 'typescript',
            code: `import { DetentClient } from '@detent/sdk';

const detent = new DetentClient({
  baseUrl: process.env.DETENT_URL!,
  apiKey: process.env.DETENT_AGENT_KEY!, // scoped execute-role dt_live_... key
});

const result = await detent.execute({
  tool: 'payouts.disburse_invoice',
  idempotencyKey: 'inv-1001-attempt-1',
  onBehalfOf: 'treasury-ops', // authenticated credentials determine the effective principal
  input: { invoice_id: 'inv_1001', recipient: 'vendor_acme_01', amount_minor: 40000 },
});`,
          },
        ],
      },
    ],
  },
  {
    slug: 'webhooks',
    group: 'Connect',
    title: 'Webhooks',
    description: 'Signed event notifications for approvals and alerts.',
    blocks: [
      {
        type: 'p',
        text: 'Set `DETENT_WEBHOOK_URL` and `DETENT_WEBHOOK_SECRET`. Detent posts JSON events and signs each body with HMAC-SHA256.',
      },
      {
        type: 'table',
        head: ['Event', 'Sent when'],
        rows: [
          ['execution.awaiting_approval', 'A rule escalates and a person must decide.'],
          ['execution.blocked', 'The verdict is DENY or REFUSE.'],
          ['execution.compensated', 'A compensation completed.'],
          ['execution.compensation_failed', 'A compensation failed and needs attention.'],
        ],
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'Payload',
            lang: 'json',
            code: `{
  "event_type": "execution.awaiting_approval",
  "execution_id": "exec_9f82a10c4e8b",
  "tenant_id": "default",
  "tool": "payouts.disburse_invoice",
  "state": "AWAITING_APPROVAL",
  "verdict": "ESCALATE",
  "reason_codes": ["rule_matched:bounded_autonomy_ceiling"],
  "occurred_at": "2026-12-15T08:14:22.412Z"
}`,
          },
          {
            label: 'Verify (Node)',
            lang: 'javascript',
            code: `import { createHmac, timingSafeEqual } from 'node:crypto';

export function isValid(secret, rawBody, header) {
  const expected = 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(header || '');
  return a.length === b.length && timingSafeEqual(a, b);
}`,
          },
        ],
      },
      {
        type: 'p',
        text: 'The signature is in the `X-Detent-Signature` header and the event name is in `X-Detent-Event`. Delivery is asynchronous, so a slow endpoint never delays an execution.',
      },
    ],
  },
  {
    slug: 'guide-bounded-payouts',
    group: 'Guides',
    title: 'Guide: bounded payouts',
    description: 'Autonomous up to a ceiling, human approval above it.',
    blocks: [
      {
        type: 'p',
        text: 'This guide follows `payouts.disburse_invoice`. Payouts up to $500 go through on their own. Larger ones wait for treasury. The default PostgreSQL budget limits the tenant-level vendor_30d bucket to $50,000 per UTC calendar month.',
      },
      { type: 'h2', id: 'small', text: '1. A $400 payout' },
      {
        type: 'p',
        text: 'The provenance rule passes, the amount is below the ceiling, and the ERP invoice is locked with an ETag. The execution commits and returns an Outcome Receipt.',
      },
      { type: 'h2', id: 'large', text: '2. A $1,200 payout' },
      {
        type: 'p',
        text: '`bounded_autonomy_ceiling` matches, so the verdict is `ESCALATE` and the response is `202`. A webhook fires. A treasury approver who is not the requester calls `/v1/approvals`.',
      },
      { type: 'h2', id: 'drift', text: '3. State changes while waiting' },
      {
        type: 'p',
        text: 'If the invoice was disputed during the wait, the re-evaluation after approval returns `DENY`. The approval does not override a changed fact.',
      },
      { type: 'h2', id: 'cap', text: '4. The vendor cap' },
      {
        type: 'p',
        text: 'Once the tenant-level monthly reserved total reaches $50,000, the next reservation fails atomically and the verdict is `DENY` with `budget_exceeded`.',
      },
    ],
  },
  {
    slug: 'guide-autonomous-refunds',
    group: 'Guides',
    title: 'Guide: autonomous refunds',
    description: 'Compensatable refunds with one click rollback.',
    blocks: [
      {
        type: 'p',
        text: 'This guide follows `refunds.issue_refund` under `POL-BOUNDED-REFUND@v1`. Refunds up to $250 are autonomous, and the tool is declared `compensatable`.',
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'manifests/refunds-issue.yaml',
            lang: 'yaml',
            code: `tool: refunds.issue_refund
manifest_version: "1.0.0"
resource_key_expr: "input.invoice_id"
reversibility: compensatable

execution_capabilities:
  compensation:
    supported: true`,
          },
          {
            label: 'Refund request',
            lang: 'bash',
            code: `curl -X POST http://localhost:8080/v1/execute \\
  -H "Content-Type: application/json" \\
  -d '{
    "caller": {"tenant_id":"default","agent_id":"support_agent","principal_id":"req_2"},
    "tool": "refunds.issue_refund",
    "idempotency_key": "refund-1",
    "input": {"invoice_id":"inv_1001","recipient":"vendor_acme_01","amount_minor":12000}
  }'`,
          },
        ],
      },
      {
        type: 'p',
        text: 'A $120 refund commits. If the customer cancels, call `POST /v1/executions/{id}/compensate`. The state moves to `COMPENSATED`, budget is released, and a second Outcome Receipt records the reversal. The same call on a payout returns `409`, because payouts are irreversible.',
      },
    ],
  },
  {
    slug: 'api-reference',
    group: 'Reference',
    title: 'API reference',
    description: 'Every HTTP route the backend exposes.',
    blocks: [
      {
        type: 'p',
        text: 'All routes return JSON. When `DETENT_AUTH_SECRET` is set, every route except `/healthz`, `/readyz`, and `/v1/keys` requires `Authorization: Bearer <token>`.',
      },
      {
        type: 'table',
        head: ['Method and path', 'Purpose'],
        rows: [
          ['GET /healthz', 'Liveness probe.'],
          ['GET /readyz', 'Readiness probe. Pings PostgreSQL and returns 503 if unreachable.'],
          ['GET /v1/keys', 'Gate and Executor Ed25519 public keys.'],
          ['GET /v1/manifests', 'Registered tool manifests and capabilities.'],
          ['POST /v1/execute', 'Run a tool through the full pipeline. 200 for a finished outcome, 202 when awaiting approval, 409 on conflict.'],
          ['GET /v1/executions', 'Recent executions with optional ?state=, ?tool=, ?tenant_id=, ?limit=, ?offset= filters.'],
          ['GET /v1/executions/{id}', 'One execution with its receipts.'],
          ['GET /v1/executions/{id}/timeline', 'Ordered state-transition history for one execution.'],
          ['POST /v1/executions/{id}/compensate', 'Reverse a committed, compensatable execution (approve or admin role).'],
          ['POST /v1/approvals', 'Approve or reject an escalated execution (approve or admin role).'],
          ['GET /v1/policies/{policy_id}/params', 'Active runtime parameters and mode.'],
          ['PUT /v1/policies/{policy_id}/params', 'Update runtime parameters and mode (admin role).'],
          ['POST /v1/policies/simulate', 'Dry-run CEL policy evaluation returning verdict and per-rule traces.'],
          ['GET /v1/budgets', 'Live monthly budget bucket utilization.'],
          ['GET /v1/receipts/{execution_id}', 'Receipts for an execution.'],
          ['POST /v1/receipts/verify', 'Layer 1 signature verification of a receipt.'],
          ['GET /v1/receipts/export', 'Downloadable JSON audit bundle with receipts and public keys.'],
          ['GET / POST /v1/api-keys; DELETE /v1/api-keys/{key_id}', 'List, mint, and revoke API keys with role, optional agent_id, and allowed_tools scopes (admin role).'],
          ['GET / PUT / DELETE / POST /v1/connectors/*', 'Manage AES-256-GCM vaulted connector credentials and run connection probes.'],
          ['POST /mcp', 'Stateless MCP JSON-RPC (tools/list, tools/call).'],
        ],
      },
      { type: 'h2', id: 'key-scopes', text: 'API key scopes' },
      { type: 'p', text: 'POST /v1/api-keys accepts tenant_id, name, role, agent_id, and allowed_tools. Bind a refund agent with allowed_tools set to ["refunds.issue_refund"]. Exact tool restrictions apply to HTTP execution and MCP tools/call. An empty array denies every tool. Omitting the array preserves unrestricted tool access within the role, including older keys. The authenticated agent_id replaces the caller field. MCP scope failures return a JSON-RPC error.' },
      { type: 'h2', id: 'execute', text: 'POST /v1/execute' },
      {
        type: 'table',
        head: ['Field', 'Description'],
        rows: [
          ['caller', 'tenant_id, agent_id, principal_id. Overridden by the verified token when auth is on.'],
          ['tool', 'A registered tool name such as `payouts.disburse_invoice`.'],
          ['idempotency_key', 'Required. Also accepted as the `Idempotency-Key` header.'],
          ['input', 'Tool arguments. `invoice_id` is the default resource key.'],
        ],
      },
      { type: 'h2', id: 'errors', text: 'Status codes' },
      {
        type: 'table',
        head: ['Code', 'Meaning'],
        rows: [
          ['400', 'Malformed body or an invalid request.'],
          ['401', 'Missing, invalid, or revoked bearer token / API key.'],
          ['403', 'The key role is forbidden or the requested HTTP tool falls outside allowed_tools.'],
          ['409', 'Same key with a different payload, resource already in flight, replayed approval, or tool not compensatable.'],
          ['429', 'Per-client token bucket rate limit exceeded (check Retry-After header).'],
          ['202', 'Accepted and awaiting human approval.'],
        ],
      },
    ],
  },
  {
    slug: 'deployment',
    group: 'Reference',
    title: 'Self-hosting',
    description: 'Environment variables, migrations, keys, and deployment options.',
    blocks: [
      {
        type: 'p',
        text: 'Deploy the Go binary with PostgreSQL and configure the upstream network destinations. HTTP mode sends the tokenized execution payload to the selected upstream.',
      },
      { type: 'h2', id: 'env', text: 'Environment variables' },
      {
        type: 'table',
        head: ['Variable', 'Purpose'],
        rows: [
          ['DATABASE_URL', 'PostgreSQL connection string. If empty, Detent uses in-memory stores for local testing.'],
          ['DETENT_ADDR', 'Listen address. Default `:8080`.'],
          ['DETENT_HMAC_SECRET', 'Secret for keyed HMAC tokenization of identifiers. Use 32 random bytes or more.'],
          ['DETENT_GATE_PRIVATE_KEY_B64', 'Gate Ed25519 key from `detent keygen`.'],
          ['DETENT_EXEC_PRIVATE_KEY_B64', 'Executor Ed25519 key from `detent keygen`.'],
          ['DETENT_VAULT_MASTER_KEY_B64', '32-byte AES-256-GCM master key for encrypted connector credentials from `detent keygen`.'],
          ['DETENT_AUTH_SECRET', 'Requires authentication except OPTIONS, /healthz, /readyz, and /v1/keys. API keys and signed workload tokens are accepted.'],
          ['DETENT_RATE_LIMIT_RPS', 'Per-client rate limit in requests/sec (default 200, 0 disables).'],
          ['DETENT_APPROVAL_TTL_HOURS', 'Approval deadline in hours (default 24). PostgreSQL sweeper runs each minute. Submission checks expiry directly.'],
          ['DETENT_CORS_ORIGINS', 'Comma separated allowed origins. `*` by default.'],
          ['DETENT_WEBHOOK_URL / DETENT_WEBHOOK_SECRET', 'Signed event notifications.'],
          ['DETENT_DB_MAX_CONNS', 'Connection pool size. Default 64.'],
        ],
      },
      { type: 'h2', id: 'migrations', text: 'Migrations' },
      {
        type: 'p',
        text: 'Migrations in `migrations/` run in order at startup and are idempotent. They create executions, budget buckets and reservations, approvals, the outbox, receipts, and policy parameters.',
      },
      { type: 'h2', id: 'keys', text: 'Persistent keys' },
      {
        type: 'code',
        tabs: [
          {
            label: 'Generate',
            lang: 'bash',
            code: `cd backend
go run ./cmd/detent keygen
# DETENT_GATE_PRIVATE_KEY_B64=...
# DETENT_EXEC_PRIVATE_KEY_B64=...
# DETENT_VAULT_MASTER_KEY_B64=...`,
          },
        ],
      },
      {
        type: 'callout',
        tone: 'warning',
        title: 'Production keys',
        text: 'Persist all three keys. Changing the signing keys changes the public keys used for receipt verification. Losing the vault master key prevents decryption of saved credentials.',
      },
      { type: 'h2', id: 'hosted-console', text: 'Hosted frontend connection' },
      { type: 'p', text: 'Set VITE_API_URL before building the frontend and DETENT_CORS_ORIGINS to the frontend origin on the backend. The current console helper needs Bearer credential support to access an authenticated deployment. Hosted deployment remains unverified.' },
      { type: 'h2', id: 'deploy', text: 'Deploying' },
      {
        type: 'list',
        items: [
          'Linux VPS: cross-compile with `GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build ./cmd/detent`, upload it with `migrations/` and `manifests/`, and run it under systemd.',
          'Container platforms: the included Dockerfile builds on the platform, so you do not need Docker locally.',
          'Database pool defaults to 64 connections. Configure DETENT_DB_MAX_CONNS for your database connection allowance.',
        ],
      },
    ],
  },
];

export const DOC_GROUPS: string[] = Array.from(new Set(DOC_PAGES.map((p) => p.group)));

export function getDocPage(slug: string | undefined): DocPage | undefined {
  return DOC_PAGES.find((p) => p.slug === slug);
}


