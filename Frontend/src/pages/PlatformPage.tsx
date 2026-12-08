import { Link } from 'react-router-dom';
import { CodeBlock } from '../components/CodeBlock';

const LIFECYCLE_STAGES = [
  {
    step: '01',
    title: 'Ingress & mTLS Termination',
    description:
      'Terminates mTLS at the VPC sidecar or MCP gateway and normalizes the JSON-RPC or HTTP payload.',
    latency: '~2 ms',
  },
  {
    step: '02',
    title: 'Schema & Structural Validation',
    description:
      'Enforces strict parameter types, currency codes, and allowlisted tool endpoints.',
    latency: '~3 ms',
  },
  {
    step: '03',
    title: 'Policy-as-Code + State Lookup',
    description:
      'Evaluates Git-versioned YAML/CEL rules against rolling 24h spend and budgets (runs in parallel with 04).',
    latency: '~6 ms ||',
  },
  {
    step: '04',
    title: 'Local ONNX Injection Classifier',
    description:
      'Scans untrusted ticket or PDF context in parallel for hidden prompt-injection patterns.',
    latency: '~17 ms ||',
  },
  {
    step: '05',
    title: 'Ed25519 Signing & Verdict Routing',
    description:
      'Emits ALLOW, HOLD (human sign-off), or BLOCK and appends a hash-chained SHA-256 receipt.',
    latency: '~2 ms',
  },
];

const HERO_POLICY_TABS = [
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

  - id: semantic_injection_block
    onnx_classifier: "prompt_injection_v2"
    threshold: 0.88
    verdict: BLOCK`,
  },
  {
    label: 'audit-receipt.json',
    lang: 'json',
    code: `{
  "tx_id": "tx_9f82a10c",
  "tool": "stripe.create_refund",
  "verdict": "BLOCK",
  "rule": "hard_amount_ceiling",
  "policy": "POL-FIN-REFUNDS@v4",
  "latency_ms": 24,
  "receipt_sha256": "9f82a10c4e8b71d3...f49a"
}`,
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

      {/* Visual Architecture Split + 5-Stage 24ms Execution Lifecycle & Latency Graph */}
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
                  24ms p50 • 33ms p99
                </span>
              </div>

              <svg
                viewBox="0 0 380 130"
                className="w-full h-32"
                role="img"
                aria-label="Latency distribution curve comparing Detent 24ms spike with LLM-as-a-Judge 500 to 2000ms tail"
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
                  Detent 24ms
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
                  24ms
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
                24MS EXECUTION LIFECYCLE
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                Five deterministic stages before execution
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
                  <span className="font-mono text-label-sm text-on-surface tabular-nums shrink-0 pt-0.5">
                    {stage.latency}
                  </span>
                </div>
              ))}
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              Stages 03 and 04 execute concurrently (critical path 17ms), totaling 2 + 3 + 17 + 2 =
              24ms median wall-clock latency.
            </p>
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
                <td className="p-gutter-md font-mono text-on-surface">24ms p50</td>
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
              Deploy deterministic guardrails in one day.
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
