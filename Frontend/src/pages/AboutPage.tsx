import { Link } from 'react-router-dom';

const READINESS_METRICS = [
  { value: 'Vendor-Agnostic', label: 'Any MCP server, SDK, or HTTP API', tabular: false },
  { value: 'State-Aware', label: 'Freshness-bounded pre-flight snapshots', tabular: false },
  { value: 'Fail-Closed', label: 'Deterministic & idempotent execution', tabular: false },
  { value: 'SOC 2 & HIPAA Ready', label: 'Signed, replayable decision records', tabular: false },
];

const CORE_BELIEFS = [
  {
    title: 'The Mechanical Detent Metaphor',
    description:
      'In mechanical engineering, a detent is a precision catch that holds a switch or mechanism firmly in position until deliberate force is applied. Detent brings that exact physical certainty to autonomous AI execution.',
  },
  {
    title: 'Deterministic Rules Over Probabilistic Prompts',
    description:
      'Language models are built to be helpful, creative, and conversational. Financial limits, vendor allowlists, and regulatory controls must be enforced in deterministic code outside the model context window.',
  },
  {
    title: 'Independent & Model-Agnostic',
    description:
      'We sit neutrally between foundation models (OpenAI, Anthropic, open weights) and systems of record (Stripe, NetSuite, core ledgers) so your safety layer never locks you into a single model vendor.',
  },
];

export function AboutPage() {
  return (
    <div className="pt-14 md:pt-20">
      {/* Single-Column Editorial Hero */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section">
        <div className="max-w-3xl flex flex-col gap-gutter-md">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            ABOUT DETENT
          </span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
            Making autonomous AI safe enough to trust with real money.
          </h1>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant max-w-prose text-pretty">
            Founded in 2026, Detent builds transaction execution infrastructure sitting between
            autonomous AI agents and consequential production APIs.
          </p>
        </div>
      </section>

      {/* Architecture Readiness Strip */}
      <section className="bg-surface-container-lowest border-y border-outline-variant py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-2 lg:grid-cols-4 gap-gutter-md md:gap-gutter-lg">
          {READINESS_METRICS.map((metric) => (
            <div key={metric.label} className="flex flex-col gap-gutter-xs">
              <span
                className={`font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface ${
                  metric.tabular ? 'tabular-nums' : ''
                }`}
              >
                {metric.value}
              </span>
              <span className="font-body text-body-sm md:text-body-md text-on-surface-variant">
                {metric.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Founder Thesis & Mechanical Detent Metaphor */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section flex flex-col gap-gutter-lg">
        <div className="max-w-2xl flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            WHY WE BUILT DETENT
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Closing the Enterprise Agent Liability Gap
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
          {CORE_BELIEFS.map((belief) => (
            <article
              key={belief.title}
              className="border-t border-outline-variant pt-gutter-md flex flex-col gap-gutter-xs"
            >
              <h3 className="font-title text-title-md md:text-title-lg text-on-surface">
                {belief.title}
              </h3>
              <p className="font-body text-body-sm md:text-body-md text-on-surface-variant">
                {belief.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Early Access & Hiring Interest CTA */}
      <section className="bg-primary text-on-primary py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-md md:gap-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-primary text-balance">
              Join our early access cohort or build with us.
            </h2>
            <p className="font-body text-body-md md:text-body-lg text-inverse-on-surface">
              We are partnering with forward-thinking fintech, claims, and platform engineering
              teams, and welcoming early hiring interest across systems and AI security.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-gutter-sm shrink-0">
            <Link
              to="/careers"
              className="inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded border border-secondary text-on-primary hover:bg-primary-container font-label text-label-lg"
            >
              View Open Roles
            </Link>
            <Link
              to="/signup"
              className="inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded bg-surface-container-lowest text-on-surface hover:bg-surface-container-low font-label text-label-lg"
            >
              Request Access
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
