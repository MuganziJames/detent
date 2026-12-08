import { Link } from 'react-router-dom';

const SCALE_METRICS = [
  { value: '$4.2B+', label: 'Autonomous volume governed', tabular: true },
  { value: '99.998%', label: 'Production gateway uptime', tabular: true },
  { value: 'SF & NYC', label: 'Engineering & security hubs', tabular: false },
  { value: 'SOC 2 II', label: 'Audited compliance', tabular: false },
];

const LEADERSHIP_TEAM = [
  {
    name: 'Elena Vance',
    role: 'CO-FOUNDER & CEO',
    bio: 'Former head of Core Risk Infrastructure for global payment rails.',
  },
  {
    name: 'Marcus Chen',
    role: 'CO-FOUNDER & CTO',
    bio: 'Former Principal Distributed Systems Architect in cloud security.',
  },
  {
    name: 'Dr. Priya Nair',
    role: 'HEAD OF AI SECURITY',
    bio: 'Researcher in adversarial prompt injection and verification.',
  },
  {
    name: 'David Alverez',
    role: 'VP OF RISK & COMPLIANCE',
    bio: '15 years advising commercial banks on model governance.',
  },
];

export function AboutPage() {
  return (
    <div className="pt-14 md:pt-20">
      {/* Editorial Split Hero */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
        <div className="lg:col-span-6 flex flex-col gap-gutter-md">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            ABOUT DETENT
          </span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
            Making autonomous AI safe enough to trust with real money.
          </h1>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant max-w-prose text-pretty">
            Founded in 2026, Detent is independent verification infrastructure sitting neutrally
            between foundation models and systems of record.
          </p>
        </div>

        <div className="lg:col-span-6">
          <img
            src="/images/about_monolith.jpg"
            alt="Monumental black basalt stone and frosted glass gallery sculpture"
            className="w-full h-48 sm:h-72 lg:h-96 object-cover rounded-md md:rounded-lg border border-outline-variant shadow-sm md:shadow-md"
          />
        </div>
      </section>

      {/* Scale Metrics Strip */}
      <section className="bg-surface-container-lowest border-y border-outline-variant py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-2 lg:grid-cols-4 gap-gutter-md md:gap-gutter-lg">
          {SCALE_METRICS.map((metric) => (
            <div key={metric.label} className="flex flex-col gap-gutter-xs">
              <span
                className={`font-headline text-headline-lg-mobile md:text-display-lg text-on-surface ${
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

      {/* Our Mission with Architectural Photography */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
        <div className="lg:col-span-5">
          <img
            src="/images/hero_architecture.jpg"
            alt="Minimalist futuristic architectural atrium"
            className="w-full h-44 sm:h-64 lg:h-80 object-cover rounded-md md:rounded-lg border border-outline-variant"
          />
        </div>
        <div className="lg:col-span-7 flex flex-col gap-gutter-sm md:gap-gutter-md">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            OUR MISSION
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
            Closing the Enterprise Agent Liability Gap.
          </h2>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant text-pretty">
            Enterprises are granting AI agents API write-access to originate loans, approve
            claims, and issue refunds. Because language models are probabilistic, organizations
            need deterministic verification before any action executes.
          </p>
        </div>
      </section>

      {/* Leadership + Studio Photo */}
      <section className="bg-surface-container-lowest border-y border-outline-variant py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
          <div className="lg:col-span-7 order-2 lg:order-1 flex flex-col gap-gutter-lg md:gap-gutter-xl">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
                LEADERSHIP
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                Veterans of payments, security, and AI
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md md:gap-gutter-lg">
              {LEADERSHIP_TEAM.map((leader) => (
                <div
                  key={leader.name}
                  className="border-t border-outline-variant pt-gutter-sm md:pt-gutter-md flex flex-col gap-gutter-xs"
                >
                  <h3 className="font-title text-title-md md:text-title-lg text-on-surface">
                    {leader.name}
                  </h3>
                  <span className="font-label text-label-sm text-on-surface-variant">
                    {leader.role}
                  </span>
                  <p className="font-body text-body-sm text-on-surface-variant">{leader.bio}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 order-1 lg:order-2">
            <img
              src="/images/careers_studio.jpg"
              alt="San Francisco engineering and design studio"
              className="w-full h-44 sm:h-64 lg:h-80 object-cover rounded-md md:rounded-lg border border-outline-variant"
            />
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="bg-primary text-on-primary py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-md md:gap-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-primary text-balance">
              We are hiring builders in San Francisco and New York.
            </h2>
            <p className="font-body text-body-md md:text-body-lg text-inverse-on-surface">
              Explore open roles across distributed systems, AI security research, and product
              design.
            </p>
          </div>
          <Link
            to="/careers"
            className="w-full md:w-auto shrink-0 inline-flex items-center justify-center px-gutter-md md:px-gutter-xl py-gutter-sm md:py-gutter-md rounded bg-surface-container-lowest text-on-surface hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change"
          >
            View Open Roles
          </Link>
        </div>
      </section>
    </div>
  );
}
