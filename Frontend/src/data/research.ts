export type ArticleCategory = 'report' | 'architecture' | 'compliance';

export interface ResearchArticle {
  slug: string;
  category: ArticleCategory;
  meta: string;
  title: string;
  summary: string;
  cta: string;
  publishedAt: string;
  takeaways: string[];
  sections: {
    heading: string;
    paragraphs: string[];
    codeSnippet?: { label: string; content: string };
  }[];
}

export const RESEARCH_ARTICLES: ResearchArticle[] = [
  {
    slug: 'agent-liability-gap',
    category: 'report',
    meta: 'REPORT · 8 MIN READ',
    title: 'Why Stateless Agent Gateways Break on Financial Workflows',
    summary:
      'Why checking tool permissions is not enough when business state changes across databases, ERPs, and payment rails.',
    cta: 'Read report',
    publishedAt: 'December 2026',
    takeaways: [
      'Static role permissions and request-only payload checks miss live cross-system invariants.',
      'An agent with valid credentials can still double-refund an order or exceed a 30-day rolling balance.',
      'Pre-flight execution must join fresh, versioned state snapshots before any consequential write commits.',
    ],
    sections: [
      {
        heading: 'Access control asks who; execution control asks whether it is valid right now',
        paragraphs: [
          'Most early agent security tools focus on authentication, tool allowlists, or inspecting an isolated JSON payload. On real financial workflows, that is rarely where failures happen. An agent with valid credentials to call payments.issue_refund can still refund an undelivered order, exceed a remaining invoice balance, or breach a cross-rail 30-day velocity limit.',
          'Because business truth lives across multiple systems of record (order databases, billing ledgers, ERPs, and global payment rails), a stateless gateway cannot prove whether an action is valid at the moment of execution.',
        ],
      },
      {
        heading: 'Evaluating deterministic CEL invariants over versioned state',
        paragraphs: [
          'Detent evaluates deterministic CEL policies against fresh, versioned snapshots pulled from declared state sources. If an invariant fails, or if a required source exceeds its freshness window, execution halts fail-closed before the upstream API is ever called.',
        ],
        codeSnippet: {
          label: 'policies/refund-control.cel',
          content: `policy_id: POL-GLOBAL-REFUNDS@v4
target_tool: payments.issue_refund
fail_closed_on_stale_state: true

invariants:
  - id: delivery_and_margin_check
    expr: >
      state.order.status == "delivered" &&
      input.amount <= state.invoice.refundable_balance &&
      (state.customer.refunds_30d_total + input.amount) <= 2500
    on_fail: DENY`,
        },
      },
      {
        heading: 'Durable coordination beyond the first HTTP request',
        paragraphs: [
          'Financial APIs time out, return ambiguous network errors, and require explicit compensation when business conditions change. Wrapping every consequential tool in a declarative manifest with idempotency keys, reconcile endpoints, and compensation contracts eliminates duplicate payouts.',
        ],
      },
    ],
  },
  {
    slug: 'mcp-gateway-deployment',
    category: 'architecture',
    meta: 'ARCHITECTURE · 6 MIN READ',
    title: 'Designing Freshness-Bounded State Snapshots for Autonomous Agents',
    summary:
      'Handling CDC lag, optimistic concurrency, and fail-closed staleness limits before an agent commits a write.',
    cta: 'Read guide',
    publishedAt: 'December 2026',
    takeaways: [
      'Every state source in a Detent manifest declares an explicit max_age_ms freshness budget.',
      'Replica or CDC lag beyond the freshness bound triggers a deterministic fail-closed denial.',
      'Source versions (such as Postgres LSNs or ledger sequence IDs) are recorded in the decision record.',
    ],
    sections: [
      {
        heading: 'Why stale state is a silent financial failure mode',
        paragraphs: [
          'If an agent checks a customer refund total against a read replica that is 15 seconds behind, two concurrent refund requests can both pass policy evaluation and double-spend the refundable balance.',
          'Detent makes freshness an explicit, enforceable contract inside the tool manifest. Each required state source declares a maximum acceptable age in milliseconds.',
        ],
        codeSnippet: {
          label: 'tool-manifest.yaml',
          content: `tool: payments.issue_refund
upstream: https://api.payments.internal/v1/refunds
reversibility: compensatable
idempotency_header: Idempotency-Key
reconcile_endpoint: GET /v1/refunds/by-key/{idempotency_key}
required_state:
  - source: orders_db
    max_age_ms: 5000
  - source: billing_ledger
    max_age_ms: 2000`,
        },
      },
      {
        heading: 'Fail-closed staleness and timeout reconciliation',
        paragraphs: [
          'When a state source lags past max_age_ms or becomes unreachable, Detent refuses to guess and emits a fail-closed DENY with the exact freshness reading preserved in the decision record. During upstream timeouts, the durable state machine transitions to UNKNOWN_OUTCOME and reconciles before any retry.',
        ],
      },
    ],
  },
  {
    slug: 'soc2-hipaa-ai-audits',
    category: 'compliance',
    meta: 'COMPLIANCE · 5 MIN READ',
    title: 'Independently Verifiable Decision Records for Regulated AI',
    summary:
      'How signed state evidence and replayable policies satisfy enterprise financial and regulatory audits.',
    cta: 'Read checklist',
    publishedAt: 'December 2026',
    takeaways: [
      'Plain application logs record what happened, but cannot prove why an action was allowed at the time.',
      'Detent bundles redacted state evidence, source versions, policy version, and inputs into an Ed25519-signed record.',
      'Auditors can replay any historical decision offline to independently verify compliance.',
    ],
    sections: [
      {
        heading: 'Decision records vs. plain observability logs',
        paragraphs: [
          'In regulated finance, insurance, and healthcare, auditors ask a specific question: given the state of the world at timestamp T and policy version V, should this autonomous action have been permitted? Plain trace logs cannot answer that question because the underlying database state has already changed.',
          'Detent captures redacted state evidence and exact source version markers (such as database LSNs or ledger versions) at evaluation time and signs the entire record with Ed25519.',
        ],
      },
      {
        heading: 'Replayable, hash-chained cryptographic evidence',
        paragraphs: [
          'Every decision record chains to the previous record via SHA-256. Compliance and risk teams can export a time-bounded bundle and independently replay the CEL policy against the captured state evidence offline.',
        ],
        codeSnippet: {
          label: 'decision-record.json',
          content: `{
  "decision_id": "dec_9f82a10c",
  "tool": "payments.issue_refund",
  "policy": "POL-GLOBAL-REFUNDS@v4",
  "state_evidence": [
    { "source": "orders_db", "version": "lsn:449182", "freshness_ms": 420 },
    { "source": "billing_ledger", "version": "v8821", "freshness_ms": 180 }
  ],
  "verdict": "DENIED",
  "reason": "stale_or_exceeds_refundable_balance",
  "prev_hash": "8c14b20f9e3a41d7...91e0",
  "record_sha256": "9f82a10c4e8b71d3...f49a",
  "signature": "ed25519:4d71c9a0e2b8...7c12"
}`,
        },
      },
    ],
  },
];

export function getArticleBySlug(slug: string | undefined): ResearchArticle | undefined {
  return RESEARCH_ARTICLES.find((a) => a.slug === slug);
}
