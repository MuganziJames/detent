import { Link } from 'react-router-dom';
import { CodeBlock } from '../components/CodeBlock';

const LIFECYCLE_STAGES = [
  {
    step: '01',
    title: 'Identity & Manifest Routing',
    description:
      'Authenticates the calling agent and resolves the declarative tool manifest, idempotency header, and reversibility class.',
    tag: 'Manifest',
  },
  {
    step: '02',
    title: 'Freshness-Bounded State Snapshot',
    description:
      'Joins versioned state across databases, ERPs, and payment rails, failing closed if any source exceeds its max_age_ms budget.',
    tag: 'State',
  },
  {
    step: '03',
    title: 'Deterministic CEL Policy Evaluation',
    description:
      'Evaluates Git-versioned CEL invariants against live business state to emit ALLOW, REQUIRE_APPROVAL, or DENY.',
    tag: 'Policy',
  },
  {
    step: '04',
    title: 'Durable Execution, Reconciliation & Compensation',
    description:
      'Enforces idempotency, reconciles ambiguous upstream timeouts before retrying, and runs declared compensation contracts.',
    tag: 'Durable',
  },
  {
    step: '05',
    title: 'Signed, Verifiable Decision Record',
    description:
      'Preserves redacted state evidence, source versions, and policy version inside an Ed25519-signed, hash-chained record.',
    tag: 'Proof',
  },
];

const HERO_POLICY_TABS = [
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
    on_fail: DENY`,
  },
];

const AGENT_PROVIDERS = [
  'OpenAI',
  'Anthropic',
  'Sierra',
  'Harvey',
  'Mistral',
  'Internal Agents',
];

const FINANCIAL_SYSTEMS = [
  'Stripe & Adyen',
  'SAP & NetSuite',
  'Core Banking',
  'Claims Engines',
  'Salesforce',
  'Procurement',
];

const DEPLOYMENT_OPTIONS = [
  {
    title: 'Managed Cloud',
    description: 'Instant API onboarding in under 1 hour.',
  },
  {
    title: 'Dedicated VPC Link',
    description: 'Private AWS, GCP, or Azure peering.',
  },
  {
    title: 'Air-Gapped Sidecar',
    description: 'Full data residency inside banking cores.',
  },
  {
    title: 'SOC 2 & HIPAA Ready',
    description: 'PCI-DSS Level 1 and GDPR ready architecture.',
  },
];

export function PlatformPage() {
  return (
    <div className="pt-14 md:pt-20">
      {/* Editorial Split Hero */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
        <div className="lg:col-span-6 flex flex-col gap-gutter-md">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            DETENT PLATFORM
          </span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
            One verification layer across every AI agent.
          </h1>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant text-pretty">
            Enforce deterministic rules between OpenAI, Anthropic, Sierra, or Harvey and your
            financial systems before money moves.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm md:gap-gutter-md pt-gutter-xs md:pt-gutter-sm">
            <Link
              to="/signup"
              className="inline-flex items-center justify-center px-gutter-md md:px-gutter-xl py-gutter-sm md:py-gutter-md rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change"
            >
              Request Access
            </Link>
            <a
              href="#architecture"
              className="inline-flex items-center justify-center px-gutter-md md:px-gutter-xl py-gutter-sm md:py-gutter-md rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change"
            >
              View Architecture
            </a>
          </div>
        </div>

        <div className="lg:col-span-6">
          <CodeBlock className="my-0 shadow-md" tabs={HERO_POLICY_TABS} />
        </div>
      </section>

      {/* Visual Architecture Split + 5-Stage Execution Lifecycle & Latency Profile */}
      <section
        id="architecture"
        className="bg-surface-container-lowest border-y border-outline-variant py-gutter-xl md:py-section"
      >
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
          <div className="lg:col-span-5 flex flex-col gap-gutter-md md:gap-gutter-lg">
            <img
              src="/images/editorial_vault.jpg"
              alt="Minimalist geometric obsidian and frosted glass monoliths"
              loading="lazy"
              decoding="async"
              className="w-full h-44 sm:h-60 lg:h-72 object-cover rounded-md md:rounded-lg border border-outline-variant"
            />

            {/* Latency Distribution Curve Graph */}
            <div className="p-gutter-md md:p-gutter-lg rounded-md bg-surface border border-outline-variant flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-sm text-on-surface-variant">
                  LATENCY DISTRIBUTION
                </span>
                <span className="font-mono text-label-sm text-on-surface tabular-nums">
                  In-process CEL • Measured via OTel
                </span>
              </div>

              <svg
                viewBox="0 0 380 130"
                className="w-full h-32"
                role="img"
                aria-label="Latency profile comparing Detent in-process CEL evaluation with LLM-as-a-Judge 500 to 2000ms tail"
              >
                <line x1="12" y1="104" x2="368" y2="104" stroke="#E4E4E7" strokeWidth="1" />
                <line
                  x1="12"
                  y1="60"
                  x2="368"
                  y2="60"
                  stroke="#E4E4E7"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <path
                  d="M24 104 C32 104, 38 14, 46 14 C54 14, 60 104, 68 104 Z"
                  fill="#111315"
                  opacity="0.9"
                />
                <text
                  x="46"
                  y="10"
                  textAnchor="middle"
                  fill="#111315"
                  fontSize="10"
                  fontWeight="600"
                  fontFamily="DM Mono, monospace"
                >
                  Detent CEL
                </text>
                <path
                  d="M130 104 C165 104, 195 62, 240 62 C285 62, 325 104, 360 104 Z"
                  fill="#94A3B8"
                  opacity="0.35"
                />
                <path
                  d="M130 104 C165 104, 195 62, 240 62 C285 62, 325 104, 360 104"
                  fill="none"
                  stroke="#64748B"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
                <text
                  x="245"
                  y="52"
                  textAnchor="middle"
                  fill="#64748B"
                  fontSize="10"
                  fontFamily="DM Mono, monospace"
                >
                  LLM-as-a-Judge (500-2,000ms)
                </text>
                <text x="46" y="120" textAnchor="middle" fill="#64748B" fontSize="10" fontFamily="DM Mono, monospace">
                  CEL
                </text>
                <text x="150" y="120" textAnchor="middle" fill="#64748B" fontSize="10" fontFamily="DM Mono, monospace">
                  500ms
                </text>
                <text x="245" y="120" textAnchor="middle" fill="#64748B" fontSize="10" fontFamily="DM Mono, monospace">
                  1,250ms
                </text>
                <text x="345" y="120" textAnchor="middle" fill="#64748B" fontSize="10" fontFamily="DM Mono, monospace">
                  2,000ms
                </text>
              </svg>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-gutter-md md:gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
                DETERMINISTIC EXECUTION LIFECYCLE
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                Five architectural layers before any write commits
              </h2>
            </div>

            <div className="flex flex-col divide-y divide-outline-variant">
              {LIFECYCLE_STAGES.map((stage) => (
                <div
                  key={stage.step}
                  className="py-gutter-sm flex items-start justify-between gap-gutter-md md:gap-gutter-lg"
                >
                  <div className="flex items-start gap-gutter-sm md:gap-gutter-md">
                    <span className="font-mono text-label-md text-on-surface-variant pt-0.5 tabular-nums">
                      {stage.step}
                    </span>
                    <div>
                      <h3 className="font-headline text-title-md text-on-surface">
                        {stage.title}
                      </h3>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {stage.description}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-label-sm text-on-surface-variant shrink-0 pt-0.5">
                    {stage.tag}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Model-Agnostic Ecosystem */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section flex flex-col gap-gutter-lg md:gap-gutter-xl">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md md:gap-gutter-xl">
          <div className="max-w-xl flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
              INTEGRATIONS
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
              Neutral between every model and ledger
            </h2>
          </div>
          <p className="font-body text-body-md text-on-surface-variant max-w-sm">
            Keep your existing AI stack and payment rails. Detent governs the handoff.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-center border-y border-outline-variant py-gutter-lg md:py-gutter-xl">
          <div className="lg:col-span-5 flex flex-wrap gap-gutter-sm">
            {AGENT_PROVIDERS.map((provider) => (
              <span
                key={provider}
                className="px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant font-title text-title-md text-on-surface"
              >
                {provider}
              </span>
            ))}
          </div>

          <div className="lg:col-span-2 flex flex-col items-center justify-center gap-gutter-xs py-gutter-md md:py-gutter-lg px-gutter-md rounded-md bg-primary text-on-primary text-center">
            <span
              className="material-symbols-outlined text-headline-md text-on-primary"
              aria-hidden="true"
            >
              verified_user
            </span>
            <span className="font-headline text-title-md text-on-primary">Detent Proxy</span>
          </div>

          <div className="lg:col-span-5 flex flex-wrap gap-gutter-sm lg:justify-end">
            {FINANCIAL_SYSTEMS.map((system) => (
              <span
                key={system}
                className="px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant font-title text-title-md text-on-surface"
              >
                {system}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Security & Deployment Visual Split */}
      <section
        id="deployment"
        className="bg-surface-container-lowest border-y border-outline-variant py-gutter-xl md:py-section"
      >
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
          <div className="lg:col-span-6 order-2 lg:order-1 flex flex-col gap-gutter-lg md:gap-gutter-xl">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
                DEPLOYMENT &amp; COMPLIANCE
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                Built for your security perimeter
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-gutter-md md:gap-gutter-lg">
              {DEPLOYMENT_OPTIONS.map((option) => (
                <div
                  key={option.title}
                  className="border-t border-outline-variant pt-gutter-sm md:pt-gutter-md flex flex-col gap-gutter-xs"
                >
                  <h3 className="font-title text-title-md text-on-surface">{option.title}</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {option.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 order-1 lg:order-2">
            <img
              src="/images/team_collaboration.jpg"
              alt="Modern glass conference room overlooking a misty skyline"
              loading="lazy"
              decoding="async"
              className="w-full h-44 sm:h-72 lg:h-96 object-cover rounded-md md:rounded-lg border border-outline-variant"
            />
          </div>
        </div>
      </section>

      {/* Side-by-Side Comparison Matrix */}
      <section
        id="comparison"
        className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section flex flex-col gap-gutter-lg"
      >
        <div className="max-w-2xl flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            ARCHITECTURE COMPARISON
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Detent vs. Prompt Firewalls, Observability &amp; LLM-as-a-Judge
          </h2>
        </div>

        <div className="overflow-x-auto rounded-md bg-surface-container-lowest border border-outline-variant">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant">
                <th className="p-gutter-md font-label text-label-md text-on-surface-variant">
                  Capability
                </th>
                <th className="p-gutter-md font-label text-label-md text-on-surface">
                  Detent Proxy
                </th>
                <th className="p-gutter-md font-label text-label-md text-on-surface-variant">
                  Prompt Firewalls
                </th>
                <th className="p-gutter-md font-label text-label-md text-on-surface-variant">
                  Observability Tools
                </th>
                <th className="p-gutter-md font-label text-label-md text-on-surface-variant">
                  LLM-as-a-Judge
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant font-body text-body-sm">
              <tr>
                <td className="p-gutter-md font-title text-on-surface">Inline Blocking</td>
                <td className="p-gutter-md text-on-surface font-label">Yes (fail-closed)</td>
                <td className="p-gutter-md text-on-surface-variant">Text only</td>
                <td className="p-gutter-md text-on-surface-variant">No (post-hoc logs)</td>
                <td className="p-gutter-md text-on-surface-variant">Slow / probabilistic</td>
              </tr>
              <tr>
                <td className="p-gutter-md font-title text-on-surface">Median Latency</td>
                <td className="p-gutter-md font-mono text-on-surface">In-process CEL</td>
                <td className="p-gutter-md font-mono text-on-surface-variant">40-120ms</td>
                <td className="p-gutter-md font-mono text-on-surface-variant">Async</td>
                <td className="p-gutter-md font-mono text-on-surface-variant">500-2,000ms</td>
              </tr>
              <tr>
                <td className="p-gutter-md font-title text-on-surface">Hard Dollar &amp; Velocity Caps</td>
                <td className="p-gutter-md text-on-surface font-label">Deterministic YAML/CEL</td>
                <td className="p-gutter-md text-on-surface-variant">No</td>
                <td className="p-gutter-md text-on-surface-variant">Alerts only</td>
                <td className="p-gutter-md text-on-surface-variant">Can hallucinate</td>
              </tr>
              <tr>
                <td className="p-gutter-md font-title text-on-surface">Human Approval &amp; Rollback</td>
                <td className="p-gutter-md text-on-surface font-label">Built-in HOLD + Undo</td>
                <td className="p-gutter-md text-on-surface-variant">No</td>
                <td className="p-gutter-md text-on-surface-variant">No</td>
                <td className="p-gutter-md text-on-surface-variant">No</td>
              </tr>
              <tr>
                <td className="p-gutter-md font-title text-on-surface">Signed Audit Receipts</td>
                <td className="p-gutter-md text-on-surface font-label">Ed25519 + SHA-256</td>
                <td className="p-gutter-md text-on-surface-variant">Basic logs</td>
                <td className="p-gutter-md text-on-surface-variant">Trace logs</td>
                <td className="p-gutter-md text-on-surface-variant">Unverified text</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="bg-primary text-on-primary py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-md md:gap-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-primary text-balance">
              Deploy deterministic execution control in one day.
            </h2>
            <p className="font-body text-body-md md:text-body-lg text-inverse-on-surface">
              Schedule a technical walkthrough and see Detent govern your live agent workflows.
            </p>
          </div>
          <Link
            to="/signup"
            className="w-full md:w-auto shrink-0 inline-flex items-center justify-center px-gutter-md md:px-gutter-xl py-gutter-sm md:py-gutter-md rounded bg-surface-container-lowest text-on-surface hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change"
          >
            Request Access
          </Link>
        </div>
      </section>
    </div>
  );
}
