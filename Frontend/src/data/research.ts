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
    title: 'The 2026 Enterprise Agent Liability Gap',
    summary:
      'Why granting write-access to probabilistic models creates financial exposure, and how engineering teams close it with an inline verification proxy.',
    cta: 'Read report',
    publishedAt: 'December 2026',
    takeaways: [
      'System prompts are advisory text, not enforceable access control boundaries.',
      'Indirect prompt injections hidden inside customer tickets and PDFs reliably bypass prompt-level guardrails.',
      'Separating reasoning (the LLM) from execution authority (a deterministic proxy) closes the liability gap in under 35ms.',
    ],
    sections: [
      {
        heading: 'Why prompt instructions fail under adversarial input',
        paragraphs: [
          'Over the past twelve months, enterprises have moved AI agents from read-only chat assistants to active operators with API keys for Stripe, NetSuite, Salesforce, and internal core ledgers. Yet most teams still enforce financial limits by writing sentences in a system prompt.',
          'Language models are probabilistic token predictors. When an untrusted PDF invoice or customer support ticket enters the context window containing hidden instructions, the model cannot reliably distinguish developer policy from user data.',
        ],
      },
      {
        heading: 'The architectural fix: deterministic execution firewalls',
        paragraphs: [
          'Just as web applications never rely on frontend validation to protect a database, autonomous agents should never rely on prompt engineering to protect financial APIs. An inline execution firewall intercepts every outbound tool call before it hits Stripe or an ERP.',
          'By evaluating Git-versioned YAML policies alongside a local ONNX prompt-injection classifier, Detent enforces hard dollar caps, 24-hour velocity breakers, and human escalation workflows in 24ms median latency.',
        ],
        codeSnippet: {
          label: 'policies/stripe-refunds.yaml',
          content: `version: "1.0"
policy_id: POL-FIN-REFUNDS
target_tool: "stripe.create_refund"

rules:
  - id: hard_amount_ceiling
    condition: "payload.amount_usd > 10000"
    verdict: BLOCK
  - id: high_value_human_escalation
    condition: "payload.amount_usd > 1000"
    verdict: HOLD
    approvers: ["finance-ops@company.com"]`,
        },
      },
      {
        heading: 'What CFOs and CISOs require before greenlighting autonomy',
        paragraphs: [
          'In interviews with platform and risk leaders, three requirements appear consistently: hard mathematical spending ceilings, a one-click human approval queue for edge cases, and a cryptographic audit trail showing exactly why an action was allowed or blocked.',
        ],
      },
    ],
  },
  {
    slug: 'mcp-gateway-deployment',
    category: 'architecture',
    meta: 'ARCHITECTURE · 6 MIN READ',
    title: 'Zero-Ripout MCP Gateway Deployment',
    summary:
      'How fintechs add deterministic guardrails in under one day without rewriting agent prompts or migrating away from OpenAI, Anthropic, or LangGraph.',
    cta: 'Read guide',
    publishedAt: 'December 2026',
    takeaways: [
      'MCP (Model Context Protocol) standardizes tool calls over JSON-RPC, making reverse-proxy interception a one-line URL swap.',
      'Running Detent as a VPC sidecar keeps verification latency under 25ms and eliminates external data egress.',
      'Replaying historical traces via detent sim lets teams tune rules before enforcing hard blocks.',
    ],
    sections: [
      {
        heading: 'One-line interception for Model Context Protocol',
        paragraphs: [
          'Most engineering teams hesitate to add security middleware because they fear rewriting agent orchestration graphs. Because MCP routes tool invocations over standard JSON-RPC endpoints, Detent drops in directly as a reverse proxy.',
          'Point your MCP client configuration at the Detent sidecar URL, attach a policy header, and every tool call is validated, logged, and signed with zero prompt modifications.',
        ],
        codeSnippet: {
          label: 'mcp-config.json',
          content: `{
  "mcpServers": {
    "stripe": {
      "url": "https://proxy.detent.internal/mcp/stripe",
      "headers": { "X-Detent-Policy": "POL-FIN-REFUNDS" }
    }
  }
}`,
        },
      },
      {
        heading: 'Shadow mode and simulation before hard enforcement',
        paragraphs: [
          'Before turning on blocking rules in production, teams deploy Detent in shadow mode or run detent sim against historical agent logs. This surfaces false positives, calibrates velocity thresholds, and builds confidence with finance stakeholders.',
        ],
      },
      {
        heading: 'Fail-closed guarantees on write endpoints',
        paragraphs: [
          'For read-only tools, teams can configure fail-open behavior for maximum availability. For money-moving writes such as refunds, wires, and PO creation, Detent enforces fail-closed semantics so an unreachable policy state never results in an unverified payout.',
        ],
      },
    ],
  },
  {
    slug: 'soc2-hipaa-ai-audits',
    category: 'compliance',
    meta: 'COMPLIANCE · 5 MIN READ',
    title: 'Passing SOC 2 & HIPAA Audits for AI',
    summary:
      'A practical checklist for CISOs and Risk Officers moving autonomous agents into regulated production environments.',
    cta: 'Read checklist',
    publishedAt: 'December 2026',
    takeaways: [
      'Auditors require proof of preventive controls, not just post-hoc observability logs.',
      'Hash-chained SHA-256 receipts link each tool call, active policy version, and human approver.',
      'Local ONNX injection scanning inside your VPC avoids sending PHI or PII to third-party LLM judges.',
    ],
    sections: [
      {
        heading: 'Preventive controls vs. passive observability',
        paragraphs: [
          'Observability platforms are essential for debugging agent traces, but they operate after an API call has already executed. Under SOC 2, HIPAA, and PCI-DSS, auditors look for preventive controls that stop unauthorized mutations before they commit.',
          'Detent enforces preventive policy checks inline and emits a structured receipt containing the timestamp, agent identity, policy version hash, and human approver signature.',
        ],
      },
      {
        heading: 'Cryptographic audit receipts for every verdict',
        paragraphs: [
          'Each ALLOW, HOLD, and BLOCK decision is signed with Ed25519 and chained to the preceding record via SHA-256. Compliance teams can export verified bundles directly for quarterly audits without manual log stitching.',
        ],
        codeSnippet: {
          label: 'audit-receipt.json (Ed25519 + SHA-256)',
          content: `{
  "tx_id": "tx_6d20f118",
  "timestamp": "2026-12-08T10:18:04.119Z",
  "tool": "ehr.submit_prior_auth",
  "verdict": "HOLD",
  "rule": "high_cost_clinical_review",
  "policy": "POL-HIPAA-RCM@v4",
  "latency_ms": 23,
  "receipt_sha256": "6d20f118b3c904e2...a81c"
}`,
        },
      },
      {
        heading: 'Zero-training privacy and VPC isolation',
        paragraphs: [
          'Regulated healthcare and financial institutions cannot stream customer payloads to external judge models. Deploying Detent as a local VPC sidecar with bundled ONNX classifiers guarantees zero external training and strict data residency.',
        ],
      },
    ],
  },
];

export function getArticleBySlug(slug: string | undefined): ResearchArticle | undefined {
  return RESEARCH_ARTICLES.find((a) => a.slug === slug);
}
