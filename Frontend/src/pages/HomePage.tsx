import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CodeBlock } from '../components/CodeBlock';
import type { CodeTab } from '../data/docs';
import { RESEARCH_ARTICLES } from '../data/research';

const AGENT_STACKS = [
  {
    name: 'MCP',
    mark: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" aria-hidden="true">
        <rect x="4" y="5" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.75" />
        <rect x="14" y="13" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.75" />
        <path d="M10 8h4a2 2 0 0 1 2 2v3" stroke="currentColor" strokeWidth="1.75" />
      </svg>
    ),
  },
  {
    name: 'OpenAI',
    mark: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.75" />
        <path d="M12 4v8l6.9 4M12 12L5.1 16" stroke="currentColor" strokeWidth="1.5" opacity="0.6" />
      </svg>
    ),
  },
  {
    name: 'Anthropic',
    mark: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" aria-hidden="true">
        <path
          d="M13.8 5L19 19h-2.6l-1.2-3.4H8.8L7.6 19H5L10.2 5h3.6zM9.6 13.2h4.8L12 6.8l-2.4 6.4z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  {
    name: 'LangGraph',
    mark: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" aria-hidden="true">
        <circle cx="6" cy="7" r="2.5" stroke="currentColor" strokeWidth="1.75" />
        <circle cx="18" cy="7" r="2.5" stroke="currentColor" strokeWidth="1.75" />
        <circle cx="12" cy="17" r="2.5" stroke="currentColor" strokeWidth="1.75" />
        <path
          d="M8.5 7h7M7.2 9.2l3.6 5.6M16.8 9.2l-3.6 5.6"
          stroke="currentColor"
          strokeWidth="1.5"
          opacity="0.65"
        />
      </svg>
    ),
  },
  {
    name: 'PostgreSQL',
    mark: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" aria-hidden="true">
        <ellipse cx="12" cy="6.5" rx="7" ry="3" stroke="currentColor" strokeWidth="1.75" />
        <path d="M5 6.5v11c0 1.66 3.13 3 7 3s7-1.34 7-3v-11" stroke="currentColor" strokeWidth="1.75" />
        <path d="M5 12c0 1.66 3.13 3 7 3s7-1.34 7-3" stroke="currentColor" strokeWidth="1.5" opacity="0.55" />
      </svg>
    ),
  },
  {
    name: 'Stripe',
    mark: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" aria-hidden="true">
        <rect x="3.5" y="5.5" width="17" height="13" rx="2" stroke="currentColor" strokeWidth="1.75" />
        <path d="M3.5 10h17" stroke="currentColor" strokeWidth="1.75" />
      </svg>
    ),
  },
  {
    name: 'Adyen',
    mark: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" aria-hidden="true">
        <path d="M5 17L12 5l7 12H5z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
        <path d="M9 17l3-5 3 5" stroke="currentColor" strokeWidth="1.5" opacity="0.6" />
      </svg>
    ),
  },
  {
    name: 'Deel',
    mark: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="1.75" />
        <path d="M9.5 8.5h3a3.5 3.5 0 0 1 0 7h-3v-7z" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    ),
  },
  {
    name: 'NetSuite',
    mark: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" aria-hidden="true">
        <rect x="4" y="4" width="7" height="7" stroke="currentColor" strokeWidth="1.75" />
        <rect x="13" y="13" width="7" height="7" stroke="currentColor" strokeWidth="1.75" />
        <path d="M11 7.5h5.5V13M13 16.5H7.5V11" stroke="currentColor" strokeWidth="1.5" opacity="0.6" />
      </svg>
    ),
  },
  {
    name: 'SAP',
    mark: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" aria-hidden="true">
        <path d="M3.5 6.5h17l-5 11h-12v-11z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
      </svg>
    ),
  },
];

type ProductStageKey = 'connect' | 'verify-state' | 'coordinate' | 'prove';

const PRODUCT_STAGES: {
  key: ProductStageKey;
  label: string;
  headline: string;
  description: string;
  tabs: CodeTab[];
  linkTo: string;
  linkLabel: string;
}[] = [
    {
      key: 'connect',
      label: '1. Connect',
      headline: 'Register any MCP server or HTTP API with a declarative manifest.',
      description:
        'Detent is vendor-agnostic by design. Wrap any internal service, ERP, or global payment rail, declaring its idempotency key, reversibility class, and reconciliation endpoint without rewriting your agents.',
      tabs: [
        {
          label: 'tool-manifest.yaml',
          lang: 'yaml',
          code: `tool: payments.issue_refund
upstream: https://api.payments.internal/v1/refunds
reversibility: compensatable
idempotency_header: Idempotency-Key
reconcile_endpoint: GET /v1/refunds/by-key/{idempotency_key}
compensate_tool: payments.void_or_reverse_refund
required_state:
  - source: orders_db
    max_age_ms: 5000
  - source: billing_ledger
    max_age_ms: 2000`,
        },
      ],
      linkTo: '/docs/mcp-proxy',
      linkLabel: 'See connection modes',
    },
    {
      key: 'verify-state',
      label: '2. Verify State',
      headline: 'Evaluate deterministic CEL policies against fresh, versioned business state.',
      description:
        'Instead of inspecting isolated payloads, Detent joins live cross-system snapshots, enforcing per-source freshness limits and failing closed if critical state is stale.',
      tabs: [
        {
          label: 'policies/refund-control.cel',
          lang: 'yaml',
          code: `policy_id: POL-GLOBAL-REFUNDS@v4
target_tool: payments.issue_refund
fail_closed_on_stale_state: true

invariants:
  - id: delivery_and_margin_check
    expr: >
      state.order.status == "delivered" &&
      input.amount <= state.invoice.refundable_balance &&
      (state.customer.refunds_30d_total + input.amount) <= 2500
    on_fail: DENY

  - id: dual_control_threshold
    expr: input.amount > 1000
    on_match: REQUIRE_APPROVAL
    approvers: ["treasury-ops"]`,
        },
      ],
      linkTo: '/docs/policies',
      linkLabel: 'Explore policy syntax',
    },
    {
      key: 'coordinate',
      label: '3. Coordinate',
      headline: 'Durable execution, timeout reconciliation, and explicit compensation.',
      description:
        'High-stakes actions run inside a durable state machine. If an upstream API times out, Detent reconciles before retrying. Reversible actions execute declared compensation contracts; irreversible steps require pre-commit approval.',
      tabs: [
        {
          label: 'execution-state.json',
          lang: 'json',
          code: `{
  "execution_id": "exec_01JFD9A4",
  "tool": "treasury.execute_payout",
  "reversibility": "compensatable",
  "idempotency_key": "idem_8821c0e4",
  "state": "UNKNOWN_OUTCOME",
  "next_action": "reconcile_upstream_before_retry",
  "compensation_contract": "treasury.reverse_payout"
}`,
        },
      ],
      linkTo: '/docs/approvals-rollback',
      linkLabel: 'See durable coordination',
    },
    {
      key: 'prove',
      label: '4. Prove',
      headline: 'Independently verifiable decision records, not just logs.',
      description:
        'Every decision preserves redacted state evidence, source versions, policy version, inputs, and outcome inside an Ed25519-signed, hash-chained record so auditors can replay and verify why an action was allowed or denied.',
      tabs: [
        {
          label: 'decision-record.json',
          lang: 'json',
          code: `{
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
      ],
      linkTo: '/docs/audit-receipts',
      linkLabel: 'Inspect decision records',
    },
  ];

type SimulatorScenarioKey = 'valid' | 'stale' | 'velocity' | 'timeout';

const SIMULATOR_SCENARIOS: {
  key: SimulatorScenarioKey;
  label: string;
  badge: string;
  badgeClass: string;
  summary: string;
  toolCall: string;
  stateChecks: { source: string; detail: string; status: 'PASS' | 'FAIL' | 'WARN' }[];
  recordTab: CodeTab;
}[] = [
    {
      key: 'valid',
      label: 'Valid Payout',
      badge: 'COMMITTED',
      badgeClass: 'bg-success-container text-on-success-container',
      summary:
        'All state snapshots are within freshness bounds, policy invariants pass, and the idempotent payout commits with a signed decision record.',
      toolCall: 'payments.issue_refund({ invoice_id: "inv_4410", amount: 420, currency: "USD" })',
      stateChecks: [
        { source: 'orders_db', detail: 'status: "delivered" · age: 310ms (<= 5000ms)', status: 'PASS' },
        { source: 'billing_ledger', detail: 'refundable_balance: 1200 · age: 140ms (<= 2000ms)', status: 'PASS' },
        { source: 'POL-GLOBAL-REFUNDS@v4', detail: 'delivery_and_margin_check satisfied', status: 'PASS' },
      ],
      recordTab: {
        label: 'decision-record.json',
        lang: 'json',
        code: `{
  "decision_id": "dec_3a18d44f",
  "tool": "payments.issue_refund",
  "policy": "POL-GLOBAL-REFUNDS@v4",
  "idempotency_key": "idem_3a18d44f",
  "verdict": "COMMITTED",
  "state_evidence": [
    { "source": "orders_db", "version": "lsn:449190", "freshness_ms": 310 },
    { "source": "billing_ledger", "version": "v8824", "freshness_ms": 140 }
  ],
  "signature": "ed25519:7a91e4c0...31b2"
}`,
      },
    },
    {
      key: 'stale',
      label: 'Stale ERP State',
      badge: 'DENIED · FAIL-CLOSED',
      badgeClass: 'bg-error-container text-on-error-container',
      summary:
        'The billing ledger replica lags beyond its 2,000ms freshness budget. Detent refuses to evaluate against stale balances and fails closed.',
      toolCall: 'payments.issue_refund({ invoice_id: "inv_8921", amount: 850, currency: "USD" })',
      stateChecks: [
        { source: 'orders_db', detail: 'status: "delivered" · age: 420ms (<= 5000ms)', status: 'PASS' },
        { source: 'billing_ledger', detail: 'age: 6420ms > max_age_ms (2000ms)', status: 'FAIL' },
        { source: 'fail_closed_on_stale_state', detail: 'Execution halted before upstream call', status: 'FAIL' },
      ],
      recordTab: {
        label: 'decision-record.json',
        lang: 'json',
        code: `{
  "decision_id": "dec_8b40e21a",
  "tool": "payments.issue_refund",
  "policy": "POL-GLOBAL-REFUNDS@v4",
  "verdict": "DENIED",
  "reason": "stale_state:billing_ledger_exceeded_2000ms",
  "state_evidence": [
    { "source": "billing_ledger", "version": "v8819", "freshness_ms": 6420 }
  ],
  "signature": "ed25519:2c88a1f4...90d1"
}`,
      },
    },
    {
      key: 'velocity',
      label: 'Cross-Rail Velocity Breach',
      badge: 'DENIED',
      badgeClass: 'bg-error-container text-on-error-container',
      summary:
        'Combined refunds across Stripe and Adyen push the 30-day customer total above the $2,500 invariant. Blocked before any rail is called.',
      toolCall: 'payments.issue_refund({ customer_id: "cus_719", amount: 900, currency: "USD" })',
      stateChecks: [
        { source: 'billing_ledger', detail: 'refunds_30d_total: 1850 + 900 = 2750 > 2500', status: 'FAIL' },
        { source: 'POL-GLOBAL-REFUNDS@v4', detail: 'Invariant delivery_and_margin_check failed', status: 'FAIL' },
        { source: 'upstream_rail', detail: 'Zero upstream requests dispatched', status: 'PASS' },
      ],
      recordTab: {
        label: 'decision-record.json',
        lang: 'json',
        code: `{
  "decision_id": "dec_9f82a10c",
  "tool": "payments.issue_refund",
  "policy": "POL-GLOBAL-REFUNDS@v4",
  "verdict": "DENIED",
  "reason": "invariant_failed:delivery_and_margin_check",
  "evaluated_values": { "refunds_30d_total": 1850, "requested": 900, "cap": 2500 },
  "signature": "ed25519:4d71c9a0...7c12"
}`,
      },
    },
    {
      key: 'timeout',
      label: 'Upstream Timeout',
      badge: 'UNKNOWN_OUTCOME -> RECONCILED',
      badgeClass: 'bg-warning-container text-on-warning-container',
      summary:
        'The payout provider drops the connection mid-flight. Instead of blind retrying and double-paying, Detent queries the reconcile endpoint first.',
      toolCall: 'treasury.execute_payout({ payout_id: "po_5512", amount: 14500, currency: "USD" })',
      stateChecks: [
        { source: 'durable_state_machine', detail: 'Upstream socket timeout -> state: UNKNOWN_OUTCOME', status: 'WARN' },
        { source: 'reconcile_endpoint', detail: 'GET /v1/payouts/by-key/idem_8821c0e4 -> settled', status: 'PASS' },
        { source: 'retry_guard', detail: 'Duplicate disbursement prevented (0 duplicate payouts)', status: 'PASS' },
      ],
      recordTab: {
        label: 'execution-state.json',
        lang: 'json',
        code: `{
  "execution_id": "exec_01JFD9A4",
  "tool": "treasury.execute_payout",
  "idempotency_key": "idem_8821c0e4",
  "transition": "UNKNOWN_OUTCOME -> RECONCILED",
  "upstream_status": "already_committed",
  "duplicate_payout_prevented": true,
  "compensation_contract": "treasury.reverse_payout"
}`,
      },
    },
  ];

type IndustryTabKey = 'fintech' | 'insurance' | 'healthcare' | 'procurement';

const INDUSTRY_USE_CASES: {
  key: IndustryTabKey;
  label: string;
  risk: string;
  rule: string;
  blockedAction: string;
  verdict: string;
}[] = [
    {
      key: 'fintech',
      label: 'Fintech & Payments',
      risk: 'An agent attempts a refund against stale billing state or exceeds the cross-rail 30-day refundable balance.',
      rule: 'input.amount <= state.invoice.refundable_balance && state.customer.refunds_30d_total + input.amount <= 2500 && state.source_freshness <= 2000ms',
      blockedAction: 'payments.issue_refund({ invoice_id: "inv_8921", amount: 15000 })',
      verdict: 'DENIED (dec_9f82a10c · delivery_and_margin_check)',
    },
    {
      key: 'insurance',
      label: 'Insurance & Claims',
      risk: 'A claims agent approves a $42,500 settlement exceeding active policy coverage limits or its autonomous adjuster tier.',
      rule: 'input.amount <= state.policy.coverage_limit && input.amount <= state.adjuster.authority_tier',
      blockedAction: 'claims.approve_payout({ claim_id: "CLM-8842", amount: 42500 })',
      verdict: 'REQUIRE_APPROVAL (dec_7c41e902 · Routed to Senior Adjuster)',
    },
    {
      key: 'healthcare',
      label: 'Healthcare',
      risk: 'A revenue-cycle agent routes prior-authorization PHI to an unverified endpoint or without a matching patient consent version.',
      rule: 'input.destination in state.clearinghouse.allowlist && state.patient.consent_version == input.consent_version',
      blockedAction:
        'ehr.submit_prior_auth({ patient_id: "PT-402", destination: "unknown-relay.io", estimated_cost: 18400 })',
      verdict: 'DENIED (allowlist_and_consent_check · Fail-Closed)',
    },
    {
      key: 'procurement',
      label: 'Procurement',
      risk: 'An accounts-payable agent creates a $34,000 purchase order for an unverified vendor or exceeds remaining department budget.',
      rule: 'state.vendors[input.vendor_id].verified_status == "active" && input.amount <= state.department.remaining_budget',
      blockedAction: 'erp.create_purchase_order({ vendor_id: "VEND-UNVERIFIED-99", amount: 34000 })',
      verdict: 'DENIED (verified_vendor_and_budget · Zero ERP Write)',
    },
  ];

const BEYOND_GATEWAYS_CARDS = [
  {
    title: 'Stateful Pre-Flight, Not Payload Checks',
    description:
      'Gateways only see the request JSON. Detent validates versioned, freshness-bounded state across your databases, ERPs, and payment rails before execution.',
  },
  {
    title: 'Durable Coordination, Not Pass-Through Proxies',
    description:
      'Gateways forward calls and forget them. Detent enforces idempotency, reconciles ambiguous timeouts, and runs explicit compensation contracts.',
  },
  {
    title: 'Verifiable Decision Records, Not Plain Logs',
    description:
      'Logs only record what happened. Detent preserves redacted state evidence, policy versions, and cryptographic signatures so every verdict is independently replayable.',
  },
];

const payoutTrace = [
  ['Snapshot', 'Read the invoice and customer account from ERP and CRM.'],
  ['Skew OK', 'Both observations fall within the allowed time window.'],
  ['CEL Gate', 'The invoice qualifies, but the payout exceeds the automatic approval limit.'],
  ['Approval', 'A treasury approver authorizes this specific request.'],
  ['Re-Evaluate', 'Fetch both records again and evaluate policy against their latest versions.'],
  ['ETag Lock', 'Reserve the invoice only if its version still matches the fresh snapshot.'],
  ['Payout', 'Send the authorized payout with its idempotency key.'],
  ['Receipts Verified', 'Verify the Gate and Executor signatures and the link between their receipts.'],
];

function PayoutTrace() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const finished = step === payoutTrace.length - 1;
  useEffect(() => {
    if (!playing || finished) return;
    const timer = window.setTimeout(() => setStep((current) => current + 1), 2500);
    return () => window.clearTimeout(timer);
  }, [step, playing, finished]);
  return (
    <section aria-label="Example payout trace" className="w-full text-left rounded-md border border-outline-variant bg-surface-container-lowest p-gutter-md">
      <div className="flex items-center justify-between">
        <h2 className="font-title">Example payout trace</h2>
        <button type="button" className="underline" onClick={() => {
          if (finished) { setStep(0); setPlaying(true); }
          else setPlaying(!playing);
        }}>{finished ? 'Replay' : playing ? 'Pause' : 'Play'}</button>
      </div>
      <ol className="grid grid-cols-4 md:grid-cols-8 gap-1 my-3">
        {payoutTrace.map(([label], i) => (
          <li key={label}><button type="button" aria-current={i === step ? 'step' : undefined}
            onClick={() => { setStep(i); setPlaying(false); }}
            className={'w-full h-full border-t-2 pt-2 text-xs ' + (i === step ? 'border-tertiary text-tertiary font-bold' : 'border-outline-variant')}>
            {label}</button></li>
        ))}
      </ol>
      <p className="font-body text-body-sm">{payoutTrace[step][1]}</p>
    </section>
  );
}

export function HomePage() {
  const [activeStage, setActiveStage] = useState<ProductStageKey>('connect');
  const [activeScenario, setActiveScenario] = useState<SimulatorScenarioKey>('valid');
  const [activeIndustry, setActiveIndustry] = useState<IndustryTabKey>('fintech');

  const currentStage =
    PRODUCT_STAGES.find((s) => s.key === activeStage) ?? PRODUCT_STAGES[0];
  const currentScenario =
    SIMULATOR_SCENARIOS.find((s) => s.key === activeScenario) ?? SIMULATOR_SCENARIOS[0];
  const currentIndustry =
    INDUSTRY_USE_CASES.find((i) => i.key === activeIndustry) ?? INDUSTRY_USE_CASES[0];

  return (
    <>
      {/* 1. Full 100vh Editorial Hero */}
      <section className="relative min-h-screen flex flex-col justify-between overflow-hidden px-gutter-md md:px-gutter-xl pt-24 pb-gutter-lg md:pt-28 md:pb-gutter-xl">
        <img
          src="/images/hero_architecture.jpg"
          alt="Minimalist architectural atrium"
          loading="eager"
          decoding="async"
          fetchPriority="high"
          className="absolute inset-0 w-full h-full object-cover"
        />
        {/* Crisp architectural scrim + subtle hairline grid */}
        <div className="absolute inset-0 bg-gradient-to-b from-surface/90 via-surface/80 to-surface/95" />
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.35] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(17,19,21,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(17,19,21,0.06) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
          }}
        />

        {/* Top Spacer for Vertical Optical Centering */}
        <div className="relative z-10 h-4" aria-hidden="true" />

        {/* Centered Editorial Lockup */}
        <div className="relative z-10 max-w-4xl mx-auto text-center flex flex-col items-center justify-center gap-gutter-md md:gap-gutter-lg my-auto py-gutter-xl">
          <h1 className="font-headline text-[34px] leading-[40px] sm:text-[48px] sm:leading-[54px] md:text-[56px] md:leading-[62px] tracking-[-0.03em] font-bold text-on-surface text-balance">
            The transaction execution layer for autonomous AI.
          </h1>

          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant max-w-2xl text-pretty">
            AI agents decide what to do. Detent verifies fresh cross-system state, enforces
            deterministic business policies, orchestrates durable execution, and produces
            independently verifiable proofs before any consequential action commits.
          </p>

          <PayoutTrace />
          <div className="w-full sm:w-auto flex flex-col sm:flex-row items-center justify-center gap-gutter-sm md:gap-gutter-md pt-gutter-sm">
            <Link
              to="/signup"
              className="w-full sm:w-auto inline-flex items-center justify-center px-gutter-xl py-gutter-md rounded bg-tertiary text-on-tertiary hover:bg-on-tertiary-container font-label text-label-lg transition-colors duration-state-change ease-state-change shadow-sm"
            >
              Request Access
            </Link>
            <Link
              to="/docs"
              className="w-full sm:w-auto inline-flex items-center justify-center px-gutter-xl py-gutter-md rounded bg-surface-container-lowest/95 text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change ease-state-change"
            >
              Read the Docs
            </Link>
          </div>
        </div>

        {/* Bottom Architectural Proof Bar */}
        <div className="relative z-10 max-w-5xl w-full mx-auto pt-gutter-md border-t border-teal-border grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm md:gap-gutter-lg text-center sm:text-left">
          <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-gutter-sm justify-center sm:justify-start">
            <span className="font-mono text-mono-md text-tertiary">State-Aware</span>
            <span className="font-body text-body-sm text-on-surface-variant">
              Freshness-bounded pre-flight checks
            </span>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-gutter-sm justify-center">
            <span className="font-mono text-mono-md text-tertiary">Fail-Closed</span>
            <span className="font-body text-body-sm text-on-surface-variant">
              Deterministic &amp; idempotent execution
            </span>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-gutter-sm justify-center sm:justify-end">
            <span className="font-mono text-mono-md text-tertiary">Verifiable</span>
            <span className="font-body text-body-sm text-on-surface-variant">
              Signed, replayable decision records
            </span>
          </div>
        </div>
      </section>

      {/* 2. Ecosystem / Stack Strip */}
      <section className="bg-teal-mist border-y border-teal-border py-gutter-xl md:py-14 overflow-hidden">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col items-center gap-gutter-md md:gap-gutter-lg">
          <p className="font-label text-label-sm text-on-tertiary-container uppercase tracking-wider text-center">
            Built for any agent, any API, any rail
          </p>

          <div
            className="w-full overflow-hidden"
            style={{
              maskImage:
                'linear-gradient(to right, transparent, black 10%, black 90%, transparent)',
              WebkitMaskImage:
                'linear-gradient(to right, transparent, black 10%, black 90%, transparent)',
            }}
          >
            <div className="animate-detent-marquee items-center">
              {[0, 1].map((loopIndex) => (
                <div
                  key={loopIndex}
                  aria-hidden={loopIndex === 1}
                  className="flex items-center gap-gutter-xl md:gap-16 pr-gutter-xl md:pr-16 shrink-0"
                >
                  {AGENT_STACKS.map((stack) => (
                    <div
                      key={`${loopIndex}-${stack.name}`}
                      className="flex items-center gap-gutter-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change select-none shrink-0"
                    >
                      {stack.mark}
                      <span className="font-headline text-title-md md:text-title-lg tracking-tight whitespace-nowrap">
                        {stack.name}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Interactive 4-Stage Product Switcher (Connect / Verify State / Coordinate / Prove) */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-16 md:py-section flex flex-col gap-gutter-lg md:gap-gutter-xl">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
          <div className="max-w-2xl flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm md:text-label-md text-tertiary">
              HOW DETENT WORKS
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
              Permissions aren&apos;t enough. Verify state before anything commits.
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Detent execution stages"
            className="flex flex-wrap items-center gap-gutter-xs"
          >
            {PRODUCT_STAGES.map((stage) => {
              const active = stage.key === activeStage;
              return (
                <button
                  key={stage.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveStage(stage.key)}
                  className={`px-gutter-md py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change cursor-pointer ${active
                      ? 'bg-tertiary text-on-tertiary'
                      : 'bg-surface-container-lowest text-on-surface-variant border border-outline-variant hover:border-teal-border hover:text-on-surface'
                    }`}
                >
                  {stage.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center p-gutter-md md:p-gutter-xl rounded-lg bg-surface-container-lowest border border-outline-variant shadow-sm">
          <div className="lg:col-span-5 flex flex-col gap-gutter-md">
            <h3 className="font-headline text-headline-md text-on-surface text-balance">
              {currentStage.headline}
            </h3>
            <p className="font-body text-body-md text-on-surface-variant text-pretty">
              {currentStage.description}
            </p>
            <Link
              to={currentStage.linkTo}
              className="font-label text-label-md text-tertiary hover:text-on-tertiary-container underline w-fit"
            >
              {currentStage.linkLabel} -&gt;
            </Link>
          </div>

          <div className="lg:col-span-7">
            <CodeBlock key={currentStage.key} className="my-0" tabs={currentStage.tabs} />
          </div>
        </div>
      </section>

      {/* 4. Interactive Execution Simulator */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl pb-16 md:pb-section">
        <div className="p-gutter-md md:p-gutter-xl rounded-md md:rounded-lg bg-surface-container-lowest border border-teal-border shadow-sm flex flex-col gap-gutter-md md:gap-gutter-lg">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm md:text-label-md text-tertiary">
                INTERACTIVE EXECUTION SIMULATOR
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                Test how Detent evaluates live business state before execution
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Execution simulator scenarios"
              className="flex flex-wrap items-center gap-gutter-xs"
            >
              {SIMULATOR_SCENARIOS.map((scenario) => {
                const active = scenario.key === activeScenario;
                return (
                  <button
                    key={scenario.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveScenario(scenario.key)}
                    className={`px-gutter-md py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change cursor-pointer ${active
                        ? 'bg-tertiary text-on-tertiary'
                        : 'bg-surface text-on-surface-variant border border-outline-variant hover:border-teal-border hover:text-on-surface'
                      }`}
                  >
                    {scenario.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start pt-gutter-sm border-t border-outline-variant">
            <div className="lg:col-span-6 flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                  PRE-FLIGHT TRACE
                </span>
                <span
                  className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${currentScenario.badgeClass}`}
                >
                  {currentScenario.badge}
                </span>
              </div>

              <div className="p-gutter-sm rounded bg-surface border border-outline-variant font-mono text-mono-sm text-on-surface overflow-x-auto">
                {currentScenario.toolCall}
              </div>

              <p className="font-body text-body-md text-on-surface-variant">
                {currentScenario.summary}
              </p>

              <div className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant">
                {currentScenario.stateChecks.map((check) => (
                  <div
                    key={check.source}
                    className="py-gutter-sm flex items-start justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="font-mono text-mono-sm text-on-surface">{check.source}</span>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        {check.detail}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-label-sm shrink-0 ${check.status === 'PASS'
                          ? 'bg-success-container text-on-success-container'
                          : check.status === 'WARN'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-error-container text-on-error-container'
                        }`}
                    >
                      {check.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <CodeBlock
                key={currentScenario.key}
                className="my-0"
                tabs={[currentScenario.recordTab]}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. Industry Use-Case Tabs */}
      <section className="bg-teal-mist border-y border-teal-border py-16 md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm md:text-label-md text-tertiary">
                INDUSTRY USE CASES
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                Built for consequential, state-dependent workflows
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Industry use cases"
              className="flex flex-wrap gap-gutter-xs"
            >
              {INDUSTRY_USE_CASES.map((item) => {
                const active = item.key === activeIndustry;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveIndustry(item.key)}
                    className={`px-gutter-md py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change cursor-pointer ${active
                        ? 'bg-tertiary text-on-tertiary'
                        : 'bg-surface-container-lowest text-on-surface-variant border border-teal-border hover:text-on-surface'
                      }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-gutter-md md:p-gutter-lg rounded-md bg-surface-container-lowest border border-teal-border grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-center shadow-xs">
            <div className="lg:col-span-6 flex flex-col gap-gutter-sm">
              <span className="font-label text-label-sm text-error uppercase tracking-wider">
                PRODUCTION RISK
              </span>
              <p className="font-title text-title-md md:text-title-lg text-on-surface">
                {currentIndustry.risk}
              </p>
              <Link
                to={`/solutions/${currentIndustry.key}`}
                className="font-label text-label-md text-tertiary hover:text-on-tertiary-container underline w-fit pt-gutter-xs"
              >
                Explore {currentIndustry.label} solution -&gt;
              </Link>
            </div>

            <div className="lg:col-span-6 p-gutter-md rounded bg-surface-container-lowest border border-outline-variant flex flex-col gap-gutter-sm font-mono text-mono-sm">
              <div>
                <span className="text-on-surface-variant">INVARIANT: </span>
                <span className="text-on-surface">{currentIndustry.rule}</span>
              </div>
              <div className="p-gutter-xs rounded bg-error-container/60 text-on-error-container overflow-x-auto">
                {currentIndustry.blockedAction}
              </div>
              <div className="font-label text-label-sm text-on-surface">
                OUTCOME: {currentIndustry.verdict}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Beyond Access Gateways (3-Column Architectural Comparison) */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-16 md:py-section flex flex-col gap-gutter-lg md:gap-gutter-xl">
        <div className="flex flex-col gap-gutter-xs max-w-3xl">
          <span className="font-label text-label-sm md:text-label-md text-tertiary">
            BEYOND ACCESS GATEWAYS
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
            Access control asks who can call a tool. Detent proves whether the action is valid
            right now.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md md:gap-gutter-lg items-stretch">
          {BEYOND_GATEWAYS_CARDS.map((card, idx) => (
            <article
              key={card.title}
              className="h-full p-gutter-md md:p-gutter-lg rounded-md bg-surface-container-lowest border border-outline-variant hover:border-teal-border transition-colors duration-state-change flex flex-col gap-gutter-sm"
            >
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-tertiary-container text-on-tertiary-container font-mono text-mono-sm">
                0{idx + 1}
              </span>
              <h3 className="font-headline text-title-lg text-on-surface">{card.title}</h3>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                {card.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* 7. Research & Field Notes */}
      <section className="bg-surface-container-lowest border-t border-outline-variant py-16 md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-lg md:gap-gutter-xl">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm md:text-label-md text-tertiary">
                RESEARCH &amp; FIELD NOTES
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                Deep dives on deterministic transaction execution
              </h2>
            </div>
            <Link
              to="/research"
              className="font-label text-label-md md:text-label-lg text-tertiary hover:text-on-tertiary-container underline w-fit"
            >
              View all field notes
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md md:gap-gutter-lg items-stretch">
            {RESEARCH_ARTICLES.map((article) => (
              <article
                key={article.slug}
                className="h-full p-gutter-md md:p-gutter-lg rounded-md bg-surface border border-outline-variant hover:border-teal-border transition-colors duration-state-change flex flex-col justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-xs md:gap-gutter-sm">
                  <span className="font-label text-label-sm text-tertiary">
                    {article.meta}
                  </span>
                  <h3 className="font-title text-title-md md:text-title-lg text-on-surface">
                    {article.title}
                  </h3>
                  <p className="font-body text-body-sm md:text-body-md text-on-surface-variant">
                    {article.summary}
                  </p>
                </div>
                <Link
                  to={`/research/${article.slug}`}
                  className="font-label text-label-md text-tertiary hover:text-on-tertiary-container underline w-fit"
                >
                  {article.cta}
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Dark Closing CTA Band */}
      <section className="bg-primary text-on-primary border-t-2 border-tertiary py-16 md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-md md:gap-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-tertiary-container uppercase tracking-wider">
              EARLY ACCESS
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-primary text-balance">
              Put deterministic execution control in front of your AI agents.
            </h2>
            <p className="font-body text-body-md md:text-body-lg text-inverse-on-surface">
              Connect any MCP server or HTTP API with a declarative manifest, and prove every
              action.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm shrink-0">
            <Link
              to="/docs"
              className="inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded border border-secondary text-on-primary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change"
            >
              Read Docs
            </Link>
            <Link
              to="/signup"
              className="inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded bg-tertiary text-on-tertiary hover:bg-on-tertiary-container font-label text-label-lg transition-colors duration-state-change"
            >
              Request Early Access
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
