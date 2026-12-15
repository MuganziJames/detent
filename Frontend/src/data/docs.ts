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

export const DOC_PAGES: DocPage[] = [
  {
    slug: 'introduction',
    group: 'Get started',
    title: 'Introduction',
    description: 'What Detent is and how a tool call flows through it.',
    blocks: [
      {
        type: 'p',
        text: 'Detent is a transaction execution layer for autonomous AI. It sits between your agents and consequential APIs (payments, payroll, ERPs, databases) to verify fresh business state, enforce deterministic policies, coordinate durable execution, and record cryptographically verifiable proofs.',
      },
      {
        type: 'callout',
        tone: 'note',
        title: 'Developer Preview',
        text: 'The MCP proxy and SDK are launching soon. These docs describe the intended interface so you can plan an integration. Request early access to get a pilot key.',
      },
      { type: 'h2', id: 'how-it-works', text: 'How it works' },
      {
        type: 'p',
        text: 'Every consequential tool call passes through a deterministic execution lifecycle before committing upstream.',
      },
      {
        type: 'table',
        head: ['Layer', 'What happens'],
        rows: [
          ['Identity & Manifest', 'Authenticate the agent and resolve the declarative tool manifest and reversibility class'],
          ['State Snapshot', 'Join versioned state across databases, ERPs, and rails within max_age_ms freshness bounds'],
          ['Policy Evaluation', 'Evaluate deterministic CEL invariants to emit ALLOW, REQUIRE_APPROVAL, or DENY'],
          ['Durable Coordination', 'Enforce idempotency, reconcile upstream timeouts, and run compensation contracts'],
          ['Decision Record', 'Persist redacted state evidence and policy version inside an Ed25519-signed record'],
        ],
      },
      { type: 'h2', id: 'verdicts', text: 'Verdicts' },
      {
        type: 'list',
        items: [
          '`ALLOW`: the call is forwarded to the downstream API unchanged.',
          '`HOLD`: the call is paused and a human approver is notified. The agent waits.',
          '`BLOCK`: the call is rejected and the agent receives a structured error.',
        ],
      },
      { type: 'h2', id: 'connection-modes', text: 'Choose a connection mode' },
      {
        type: 'table',
        head: ['Mode', 'Use when', 'Setup'],
        rows: [
          ['MCP reverse proxy', 'Your agent talks to MCP servers', 'Change one URL'],
          ['SDK middleware', 'You own the tool code in TypeScript or Python', 'Wrap functions with `detent.guard()`'],
          ['HTTP egress proxy', 'Third-party agents you cannot modify', 'Route outbound traffic through the proxy'],
        ],
      },
    ],
  },
  {
    slug: 'quickstart',
    group: 'Get started',
    title: 'Quickstart',
    description: 'Guard your first tool call in about ten minutes.',
    blocks: [
      {
        type: 'p',
        text: 'This guide puts Detent in front of a Stripe refund tool, adds one spending rule, tests it against recent traffic, and then turns enforcement on.',
      },
      { type: 'h2', id: 'install', text: '1. Install the CLI' },
      {
        type: 'code',
        tabs: [
          { label: 'npm', lang: 'bash', code: 'npm install -g @detent/cli\ndetent login' },
          { label: 'pip', lang: 'bash', code: 'pip install detent-cli\ndetent login' },
        ],
      },
      { type: 'h2', id: 'point-client', text: '2. Point your agent at the proxy' },
      {
        type: 'p',
        text: 'For an MCP client, replace the server URL with your Detent proxy URL and name the policy to apply.',
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'mcp-config.json',
            lang: 'json',
            code: `{
  "mcpServers": {
    "stripe": {
      "url": "https://proxy.detent.internal/mcp/stripe",
      "headers": { "X-Detent-Policy": "POL-FIN-REFUNDS" }
    }
  }
}`,
          },
        ],
      },
      { type: 'h2', id: 'first-policy', text: '3. Write your first policy' },
      {
        type: 'code',
        tabs: [
          {
            label: 'policies/refunds.yaml',
            lang: 'yaml',
            code: `version: "1.0"
policy_id: POL-FIN-REFUNDS
target_tool: "stripe.create_refund"

rules:
  - id: autonomous_limit
    condition: "payload.amount_usd > 1000"
    verdict: HOLD
    approvers: ["finance-ops@company.com"]`,
          },
        ],
      },
      { type: 'h2', id: 'simulate', text: '4. Test against past traffic' },
      {
        type: 'p',
        text: 'Replay a trace file of real tool calls to see what the policy would have done. Nothing is enforced and nothing is sent downstream.',
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'Terminal',
            lang: 'bash',
            code: 'detent sim --policy policies/refunds.yaml --trace traces/last-7-days.jsonl',
          },
        ],
      },
      { type: 'h2', id: 'enforce', text: '5. Turn on enforcement' },
      {
        type: 'p',
        text: 'Policies start in shadow mode. When the simulation matches what you expect, switch the mode to enforce.',
      },
      {
        type: 'code',
        tabs: [{ label: 'Terminal', lang: 'bash', code: 'detent policy mode POL-FIN-REFUNDS --set enforce' }],
      },
    ],
  },
  {
    slug: 'mcp-proxy',
    group: 'Connect',
    title: 'MCP reverse proxy',
    description: 'Guard any MCP server by changing one URL.',
    blocks: [
      {
        type: 'p',
        text: 'The Model Context Protocol sends tool calls as JSON-RPC over HTTP. Detent speaks the same protocol, so it can sit in front of an MCP server without changes to your agent or your prompts.',
      },
      { type: 'h2', id: 'configure', text: 'Configure the client' },
      {
        type: 'code',
        tabs: [
          {
            label: 'mcp-config.json',
            lang: 'json',
            code: `{
  "mcpServers": {
    "stripe": {
      "url": "https://proxy.detent.internal/mcp/stripe",
      "headers": { "X-Detent-Policy": "POL-FIN-REFUNDS" }
    }
  }
}`,
          },
        ],
      },
      { type: 'h2', id: 'headers', text: 'Request headers' },
      {
        type: 'table',
        head: ['Header', 'Required', 'Purpose'],
        rows: [
          ['`X-Detent-Policy`', 'Yes', 'Policy ID to evaluate for this server'],
          ['`X-Detent-Agent`', 'No', 'Agent identity used in velocity limits and receipts'],
          ['`X-Detent-Mode`', 'No', '`shadow` or `enforce`. Overrides the policy default'],
        ],
      },
      { type: 'h2', id: 'responses', text: 'What the agent sees' },
      {
        type: 'p',
        text: 'An allowed call returns the downstream response untouched. A blocked call returns a JSON-RPC error the agent can read and explain to the user.',
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'Blocked response',
            lang: 'json',
            code: `{
  "jsonrpc": "2.0",
  "id": 42,
  "error": {
    "code": -32001,
    "message": "Blocked by policy POL-FIN-REFUNDS: Exceeds hard autonomous ceiling ($10,000)",
    "data": {
      "verdict": "BLOCK",
      "rule": "hard_amount_ceiling",
      "policy": "POL-FIN-REFUNDS@v4",
      "tx_id": "tx_9f82a10c"
    }
  }
}`,
          },
        ],
      },
      {
        type: 'callout',
        tone: 'note',
        title: 'Held calls',
        text: 'A HOLD keeps the HTTP request open until a human decides, or until the hold timeout passes. See Approvals and rollback for details.',
      },
    ],
  },
  {
    slug: 'sdk',
    group: 'Connect',
    title: 'SDK middleware',
    description: 'Wrap your own tool functions in TypeScript or Python.',
    blocks: [
      {
        type: 'p',
        text: 'Use the SDK when you own the tool code. `detent.guard()` wraps a function so that every call is checked before the function body runs.',
      },
      { type: 'h2', id: 'wrap', text: 'Wrap a tool' },
      {
        type: 'code',
        tabs: [
          {
            label: 'TypeScript',
            lang: 'ts',
            code: `import { detent } from "@detent/sdk";

export const issueRefund = detent.guard(
  { policy: "POL-FIN-REFUNDS", tool: "stripe.create_refund" },
  async (params: { charge_id: string; amount_usd: number }) =>
    stripe.refunds.create({
      charge: params.charge_id,
      amount: Math.round(params.amount_usd * 100),
    })
);`,
          },
          {
            label: 'Python',
            lang: 'python',
            code: `import detent

@detent.guard(policy="POL-FIN-REFUNDS", tool="stripe.create_refund")
def issue_refund(charge_id: str, amount_usd: float):
    return stripe.Refund.create(
        charge=charge_id,
        amount=round(amount_usd * 100),
    )`,
          },
        ],
      },
      { type: 'h2', id: 'options', text: 'Options' },
      {
        type: 'table',
        head: ['Option', 'Type', 'Description'],
        rows: [
          ['`policy`', 'string', 'Policy ID to evaluate'],
          ['`tool`', 'string', 'Tool name used in rules and receipts'],
          ['`onHold`', '`"wait"` or `"throw"`', 'Wait for the approver, or throw a `DetentHoldError`'],
          ['`timeoutMs`', 'number', 'Maximum time to wait on a HOLD. Defaults to 900000'],
        ],
      },
      { type: 'h2', id: 'errors', text: 'Handle blocked calls' },
      {
        type: 'code',
        tabs: [
          {
            label: 'TypeScript',
            lang: 'ts',
            code: `try {
  await issueRefund({ charge_id: "ch_8921", amount_usd: 15000 });
} catch (err) {
  if (err instanceof DetentBlockedError) {
    // err.rule === "hard_amount_ceiling", err.txId === "tx_9f82a10c"
    return "This refund exceeds our $10,000 autonomous limit.";
  }
  throw err;
}`,
          },
        ],
      },
    ],
  },
  {
    slug: 'http-proxy',
    group: 'Connect',
    title: 'HTTP egress proxy',
    description: 'Guard agents you cannot modify at the network layer.',
    blocks: [
      {
        type: 'p',
        text: 'Some agents run inside third-party products where you cannot change the code. Route their outbound HTTPS traffic through the Detent egress proxy and apply policies by destination and path.',
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'Environment',
            lang: 'bash',
            code: `export HTTPS_PROXY=https://egress.detent.internal:8443
export DETENT_POLICY=POL-EGRESS-DEFAULT`,
          },
        ],
      },
      { type: 'h2', id: 'matching', text: 'Matching requests to rules' },
      {
        type: 'p',
        text: 'In this mode a rule targets an HTTP method and URL pattern instead of a named tool.',
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'policies/egress.yaml',
            lang: 'yaml',
            code: `version: "1.0"
policy_id: POL-EGRESS-DEFAULT
target_http:
  - method: POST
    url: "https://api.stripe.com/v1/refunds"

rules:
  - id: refund_cap_cents
    # Stripe's raw HTTP endpoint takes cents: 100000 = $1,000.00
    condition: "int(payload.amount) > 100000"
    verdict: HOLD
    approvers: ["finance-ops@company.com"]`,
          },
        ],
      },
      {
        type: 'callout',
        tone: 'warning',
        title: 'Encrypted payloads',
        text: 'The proxy can only read request bodies it terminates TLS for. Install the Detent CA certificate on the host running the agent.',
      },
    ],
  },
  {
    slug: 'policies',
    group: 'Verify',
    title: 'Policy-as-code',
    description: 'Write deterministic rules in YAML and test them before shipping.',
    blocks: [
      {
        type: 'p',
        text: 'A policy is a YAML file that targets one tool and lists rules. Keep policies in Git, review them like code, and promote them through environments.',
      },
      { type: 'h2', id: 'example', text: 'Full example' },
      {
        type: 'code',
        tabs: [
          {
            label: 'policies/stripe-refunds.yaml',
            lang: 'yaml',
            code: `version: "1.0"
policy_id: POL-FIN-REFUNDS
target_tool: "stripe.create_refund"

rules:
  - id: hard_amount_ceiling
    condition: "payload.amount_usd > 10000"
    verdict: BLOCK
    reason: "Exceeds hard autonomous ceiling ($10,000)"

  - id: high_value_human_escalation
    condition: "payload.amount_usd > 1000"
    verdict: HOLD
    approvers: ["finance-ops@company.com"]
    channel: "slack:#payout-approvals"

  - id: velocity_circuit_breaker
    condition: "state.agent_spend_24h_usd + payload.amount_usd > 25000"
    verdict: BLOCK
    reason: "24h agent velocity limit ($25,000) reached"

  - id: semantic_injection_block
    provenance_check: "recipient_hmac == state.erp_invoices.verified_vendor_hmac"
    threshold: 0.88
    verdict: BLOCK`,
          },
        ],
      },
      { type: 'h2', id: 'fields', text: 'Rule fields' },
      {
        type: 'table',
        head: ['Field', 'Description'],
        rows: [
          ['`id`', 'Unique name shown in receipts and error messages'],
          ['`condition`', 'CEL expression. True means the rule fires'],
          ['`verdict`', '`ALLOW`, `HOLD` or `BLOCK`'],
          ['`reason`', 'Plain-English message returned to the agent'],
          ['`approvers`', 'Who can approve a HOLD'],
          ['`channel`', 'Where the approval card is posted'],
          ['`provenance_check`', 'Field-level provenance expression verified against system-of-record state'],
          ['`threshold`', 'Score at or above which the classifier rule fires'],
        ],
      },
      { type: 'h2', id: 'variables', text: 'Variables in conditions' },
      {
        type: 'list',
        items: [
          '`payload.*`: the arguments of the tool call.',
          '`state.agent_spend_24h_usd`: rolling 24-hour USD spend for the calling agent.',
          '`agent.id`: the agent identity from the request.',
          '`context.source`: where the triggering input came from (for example `email`, `ticket`, `pdf`).',
        ],
      },
      { type: 'h2', id: 'evaluation', text: 'Evaluation order' },
      {
        type: 'p',
        text: 'All rules are evaluated. If any rule returns `BLOCK` the call is blocked. Otherwise, if any rule returns `HOLD` the call is held. If no rule fires the call is allowed.',
      },
    ],
  },
  {
    slug: 'injection-firewall',
    group: 'Verify',
    title: 'Field-level provenance',
    description: 'Verify critical arguments against trusted system-of-record state.',
    blocks: [
      {
        type: 'p',
        text: 'Agents often read untrusted text such as support tickets, invoices, and emails. Even if an attacker tricks a model into altering a payout recipient or amount, Detent verifies every critical argument deterministically against fresh system-of-record fields before execution.',
      },
      { type: 'h2', id: 'how', text: 'How provenance verification works' },
      {
        type: 'list',
        items: [
          'All policy and provenance checks run in-process inside your VPC. Customer data is never sent to an external model.',
          'Sensitive identifiers (such as vendor accounts or emails) are compared using consistently keyed-HMAC tokens so raw PII never appears in receipts.',
          'If a required system-of-record source is stale or missing, Detent fails closed with REFUSE.',
        ],
      },
      { type: 'h2', id: 'configure-rule', text: 'Add the rule' },
      {
        type: 'code',
        tabs: [
          {
            label: 'policies/payout-control.yaml',
            lang: 'yaml',
            code: `rules:
  - id: cross_system_and_provenance_check
    expr: >
      state.erp_invoices.status == "approved" &&
      input.recipient_hmac == state.erp_invoices.verified_vendor_hmac &&
      input.amount_minor <= state.erp_invoices.payable_balance_minor
    on_fail: DENY`,
          },
        ],
      },
      { type: 'h2', id: 'tuning', text: 'Rolling out safely' },
      {
        type: 'p',
        text: 'Start in shadow mode to observe every provenance check against live traffic without blocking calls, then switch to enforce mode once your manifests and state freshness windows are validated.',
      },
      {
        type: 'callout',
        tone: 'note',
        title: 'Defense in depth',
        text: 'The classifier is a probabilistic check. Keep hard limits such as dollar ceilings in the policy as well, so a missed attack still cannot move more than your limit.',
      },
    ],
  },
  {
    slug: 'approvals-rollback',
    group: 'Control',
    title: 'Approvals and rollback',
    description: 'Pause risky actions for a human and undo committed ones.',
    blocks: [
      { type: 'h2', id: 'hold', text: 'How a HOLD works' },
      {
        type: 'p',
        text: 'When a rule returns `HOLD`, Detent pauses the call and posts an approval card to the configured channel. The card shows the agent, the tool, the amount and the rule that fired.',
      },
      {
        type: 'list',
        items: [
          'An approver clicks `Approve Payout` and the call is forwarded.',
          'An approver clicks `Block` and the agent receives a blocked response.',
          'If nobody responds before the timeout, the call is blocked.',
        ],
      },
      { type: 'h2', id: 'rollback', text: 'Compensating rollback' },
      {
        type: 'p',
        text: 'Some actions are already committed by the time someone spots a problem. Pair each write tool with an undo tool and Detent can reverse it with one click.',
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'rollback-hooks.yaml',
            lang: 'yaml',
            code: `compensating_actions:
  stripe.create_refund:
    undo_tool: "stripe.cancel_refund"
    map_args:
      refund_id: "response.id"
    window_seconds: 3600`,
          },
        ],
      },
      {
        type: 'callout',
        tone: 'warning',
        title: 'Undo windows',
        text: 'Rollback only works while the downstream system still allows reversal. Set `window_seconds` to match your payment rail.',
      },
    ],
  },
  {
    slug: 'audit-receipts',
    group: 'Prove',
    title: 'Audit receipts',
    description: 'Signed, hash-chained records of every decision.',
    blocks: [
      {
        type: 'p',
        text: 'Every verdict produces a receipt. Receipts are signed with Ed25519 and each one includes the hash of the previous receipt, so any edit or deletion breaks the chain.',
      },
      { type: 'h2', id: 'format', text: 'Receipt format' },
      {
        type: 'code',
        tabs: [
          {
            label: 'receipt.json',
            lang: 'json',
            code: `{
  "tx_id": "tx_9f82a10c",
  "timestamp": "2026-12-08T10:14:22.412Z",
  "agent_id": "support_refund_agent",
  "tool": "stripe.create_refund",
  "verdict": "BLOCK",
  "rule": "hard_amount_ceiling",
  "policy": "POL-FIN-REFUNDS@v4",
  "latency_ms": 24,
  "prev_hash": "8c14b20f9e3a41d7...91e0",
  "receipt_sha256": "9f82a10c4e8b71d3...f49a",
  "signature": "ed25519:4d71c9a0e2b8...7c12"
}`,
          },
        ],
      },
      { type: 'h2', id: 'verify', text: 'Verify a receipt' },
      {
        type: 'code',
        tabs: [
          {
            label: 'Terminal',
            lang: 'bash',
            code: `detent verify --receipt tx_9f82a10c
detent export --from 2026-01-01 --to 2026-03-31 --out q1-audit.zip`,
          },
        ],
      },
      {
        type: 'p',
        text: 'Exports include the receipts, the policy versions that were active, and the public key needed to check signatures offline.',
      },
    ],
  },
  {
    slug: 'deployment',
    group: 'Prove',
    title: 'Deployment and privacy',
    description: 'Run Detent in the cloud, in your VPC, or fully offline.',
    blocks: [
      { type: 'h2', id: 'topologies', text: 'Deployment options' },
      {
        type: 'table',
        head: ['Option', 'Where it runs', 'Typical latency'],
        rows: [
          ['Managed cloud', 'Detent-hosted, dedicated tenant keys', 'Under 25ms'],
          ['VPC sidecar', 'Inside your AWS, GCP or Azure network', 'Under 15ms'],
          ['Air-gapped', 'On-prem with local models, no external traffic', 'Under 10ms'],
        ],
      },
      { type: 'h2', id: 'sidecar', text: 'Run the sidecar' },
      {
        type: 'code',
        tabs: [
          {
            label: 'Docker',
            lang: 'bash',
            code: `docker run -d --name detent \\
  -p 8443:8443 \\
  -v $(pwd)/policies:/etc/detent/policies:ro \\
  detent/proxy:preview`,
          },
          {
            label: 'Helm',
            lang: 'bash',
            code: `helm repo add detent https://charts.detent.dev
helm install detent detent/proxy -f values.yaml`,
          },
        ],
      },
      { type: 'h2', id: 'fail-closed', text: 'Failure behavior' },
      {
        type: 'p',
        text: 'If the policy engine or state store cannot be reached, write tools default to `BLOCK`. Read-only tools can be set to fail open.',
      },
      {
        type: 'code',
        tabs: [
          {
            label: 'detent.yaml',
            lang: 'yaml',
            code: `failure_mode:
  default: fail_closed
  overrides:
    - tool_pattern: "*.read_*"
      mode: fail_open`,
          },
        ],
      },
      { type: 'h2', id: 'privacy', text: 'Data and privacy' },
      {
        type: 'list',
        items: [
          'Customer payloads are never used to train models.',
          'Sensitive fields such as card numbers and SSNs are redacted before logs are indexed.',
          'Audit logs can be encrypted with your own KMS key.',
        ],
      },
    ],
  },
];

export const DOC_GROUPS: string[] = Array.from(new Set(DOC_PAGES.map((p) => p.group)));

export function getDocPage(slug: string | undefined): DocPage | undefined {
  return DOC_PAGES.find((p) => p.slug === slug);
}
