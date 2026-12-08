import { Link } from 'react-router-dom';

const TRUST_INSTITUTIONS = [
  'MERIDIAN BANK',
  'AEGIS CLAIMS',
  'NORTHSTAR HEALTH',
  'VANGUARD CAPITAL',
  'CORTEX LOGISTICS',
];

const HOME_FEATURES = [
  {
    icon: 'tune',
    title: 'Plain-English Policy Limits',
    description:
      'Set exact dollar caps, approval thresholds, and role permissions across OpenAI, Anthropic, Sierra, and Harvey in minutes.',
  },
  {
    icon: 'shield_lock',
    title: 'Prompt-Injection Firewall',
    description:
      'Detect hidden instructions buried inside customer tickets, PDFs, or invoices before they hijack your financial tools.',
  },
  {
    icon: 'undo',
    title: 'One-Click Transaction Rollback',
    description:
      'Pause high-risk actions for manager sign-off or trigger an instant compensating reversal when anomalies occur.',
  },
  {
    icon: 'verified',
    title: 'Regulator-Ready Audit Ledger',
    description:
      'Every agent decision is signed and stored with full context for SOC 2, HIPAA, PCI-DSS, and banking compliance.',
  },
];

const HOME_RESOURCES = [
  {
    meta: 'REPORT • 8 MIN READ',
    title: 'The 2026 Enterprise Agent Liability Gap',
    description:
      'Why granting write-access to probabilistic models requires a dedicated verification proxy.',
    cta: 'Read report',
  },
  {
    meta: 'ARCHITECTURE • 6 MIN READ',
    title: 'Zero-Ripout MCP Gateway Deployment',
    description:
      'How fintechs add deterministic guardrails in under one day without touching agent prompts.',
    cta: 'Read guide',
  },
  {
    meta: 'COMPLIANCE • 5 MIN READ',
    title: 'Passing SOC 2 & HIPAA Audits for AI',
    description:
      'A practical checklist for Risk Officers moving autonomous agents into production.',
    cta: 'Read checklist',
  },
];

const FEATURED_ROLES = [
  { title: 'Staff Distributed Systems Engineer', location: 'San Francisco' },
  { title: 'AI Security Researcher', location: 'New York' },
  { title: 'Senior Product Designer', location: 'San Francisco' },
];

export function HomePage() {
  return (
    <>
      {/* 100vh Full-Viewport Editorial Hero */}
      <section className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden px-gutter-md md:px-gutter-xl pt-16 md:pt-20 pb-gutter-xl">
        <img
          src="/images/hero_architecture.jpg"
          alt="Minimalist futuristic architectural atrium"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-surface/85" />

        <div className="relative z-10 max-w-4xl mx-auto text-center flex flex-col items-center gap-gutter-md md:gap-gutter-lg">
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
            Autonomous AI, Governed Before It Acts.
          </h1>

          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant max-w-2xl text-pretty">
            Detent is the real-time verification layer between enterprise AI agents and
            mission-critical financial systemsstopping costly mistakes before a single dollar
            moves.
          </p>

          <div className="w-full sm:w-auto flex flex-col sm:flex-row items-center justify-center gap-gutter-sm md:gap-gutter-md pt-gutter-xs md:pt-gutter-sm">
            <Link
              to="/signup"
              className="w-full sm:w-auto inline-flex items-center justify-center px-gutter-md md:px-gutter-xl py-gutter-sm md:py-gutter-md rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change ease-state-change"
            >
              Request Access
            </Link>
            <Link
              to="/platform"
              className="w-full sm:w-auto inline-flex items-center justify-center px-gutter-md md:px-gutter-xl py-gutter-sm md:py-gutter-md rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change ease-state-change"
            >
              Explore Platform
            </Link>
          </div>
        </div>
      </section>

      {/* Institutional Trust Strip */}
      <section className="bg-surface-container-lowest border-y border-outline-variant py-gutter-lg md:py-gutter-xl">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col items-center gap-gutter-md md:gap-gutter-lg">
          <p className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider text-center">
            Trusted by teams protecting $4.2B+ in autonomous transactions
          </p>
          <div className="w-full grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-gutter-md md:gap-gutter-lg items-center text-center">
            {TRUST_INSTITUTIONS.map((name) => (
              <span
                key={name}
                className="font-headline text-title-md md:text-title-lg text-on-surface-variant"
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Editorial Platform Showcase */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
        <div className="lg:col-span-6 order-2 lg:order-1 flex flex-col gap-gutter-md">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            THE DETENT LAYER
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
            Probabilistic models need deterministic certainty.
          </h2>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant text-pretty">
            AI agents are built to be helpful, not compliant. Detent intercepts every refund,
            payout, and wire request in under 35 millisecondsenforcing your exact rules before
            execution.
          </p>
          <div className="grid grid-cols-2 gap-gutter-md pt-gutter-xs md:pt-gutter-sm">
            <div className="p-gutter-md rounded-md bg-surface-container-lowest border border-outline-variant">
              <p className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface tabular-nums">
                &lt;35ms
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Real-time verification speed
              </p>
            </div>
            <div className="p-gutter-md rounded-md bg-surface-container-lowest border border-outline-variant">
              <p className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface tabular-nums">
                100%
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Immutable audit coverage
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 order-1 lg:order-2">
          <img
            src="/images/editorial_vault.jpg"
            alt="Minimalist geometric obsidian and frosted glass monoliths"
            className="w-full h-48 sm:h-72 lg:h-96 object-cover rounded-md md:rounded-lg border border-outline-variant shadow-sm md:shadow-md"
          />
        </div>
      </section>

      {/* Live Telemetry Visualization */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl pb-gutter-xl md:pb-section">
        <div className="p-gutter-md md:p-gutter-xl rounded-md md:rounded-lg bg-surface-container-lowest border border-outline-variant shadow-sm flex flex-col gap-gutter-md md:gap-gutter-lg">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md md:gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
                LIVE TELEMETRY • 24MS MEDIAN VERIFICATION
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                Autonomous volume governed vs. anomalous payouts intercepted
              </h2>
            </div>

            <div className="flex items-baseline justify-between md:justify-end gap-gutter-lg shrink-0">
              <div className="md:text-right">
                <p className="font-headline text-title-md md:text-title-lg text-on-surface tabular-nums">
                  $482,500
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Blocked this week
                </p>
              </div>
              <div className="text-right">
                <p className="font-headline text-title-md md:text-title-lg text-on-surface tabular-nums">
                  24 ms
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Median proxy check
                </p>
              </div>
            </div>
          </div>

          {/* Desktop Telemetry SVG */}
          <svg
            viewBox="0 0 960 240"
            className="hidden md:block w-full h-60"
            role="img"
            aria-label="Area and intercept graph showing cumulative protected transaction volume and blocked anomalies"
          >
            <defs>
              <linearGradient id="detentAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#111315" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#111315" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            <line x1="56" y1="30" x2="940" y2="30" stroke="#E4E4E7" strokeDasharray="4 4" strokeWidth="1" />
            <line x1="56" y1="85" x2="940" y2="85" stroke="#E4E4E7" strokeDasharray="4 4" strokeWidth="1" />
            <line x1="56" y1="140" x2="940" y2="140" stroke="#E4E4E7" strokeDasharray="4 4" strokeWidth="1" />
            <line x1="56" y1="195" x2="940" y2="195" stroke="#E4E4E7" strokeWidth="1" />

            <text x="44" y="34" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">$4.2B</text>
            <text x="44" y="89" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">$2.8B</text>
            <text x="44" y="144" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">$1.4B</text>
            <text x="44" y="199" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">$0</text>

            <path
              d="M56 178 C180 170, 260 148, 360 132 C460 116, 560 98, 660 72 C760 48, 850 38, 940 32 L940 195 L56 195 Z"
              fill="url(#detentAreaGrad)"
            />
            <path
              d="M56 178 C180 170, 260 148, 360 132 C460 116, 560 98, 660 72 C760 48, 850 38, 940 32"
              fill="none"
              stroke="#111315"
              strokeWidth="2.5"
            />

            <rect x="140" y="176" width="14" height="19" rx="2" fill="#B91C1C" opacity="0.85" />
            <rect x="290" y="168" width="14" height="27" rx="2" fill="#B91C1C" opacity="0.85" />
            <rect x="440" y="156" width="14" height="39" rx="2" fill="#B91C1C" opacity="0.85" />
            <rect x="590" y="164" width="14" height="31" rx="2" fill="#B91C1C" opacity="0.85" />
            <rect x="740" y="148" width="14" height="47" rx="2" fill="#B91C1C" opacity="0.85" />
            <rect x="880" y="160" width="14" height="35" rx="2" fill="#B91C1C" opacity="0.85" />

            <circle cx="360" cy="132" r="5" fill="#FFFFFF" stroke="#111315" strokeWidth="2.5" />
            <rect x="278" y="96" width="164" height="24" rx="4" fill="#111315" />
            <text x="360" y="112" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontFamily="DM Sans, sans-serif">
              $14.5K Injection Blocked
            </text>

            <circle cx="660" cy="72" r="5" fill="#FFFFFF" stroke="#B45309" strokeWidth="2.5" />
            <rect x="582" y="36" width="156" height="24" rx="4" fill="#B45309" />
            <text x="660" y="52" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontFamily="DM Sans, sans-serif">
              $42.5K Claim Held
            </text>

            <circle cx="940" cy="32" r="5" fill="#15803D" stroke="#FFFFFF" strokeWidth="2" />

            <text x="56" y="218" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Mon</text>
            <text x="203" y="218" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Tue</text>
            <text x="350" y="218" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Wed</text>
            <text x="497" y="218" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Thu</text>
            <text x="644" y="218" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Fri</text>
            <text x="791" y="218" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Sat</text>
            <text x="920" y="218" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Sun</text>
          </svg>

          {/* Mobile Telemetry SVG */}
          <svg
            viewBox="0 0 480 185"
            className="md:hidden w-full h-44"
            role="img"
            aria-label="Area and intercept graph showing cumulative protected transaction volume and blocked anomalies"
          >
            <defs>
              <linearGradient id="mDetentGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#111315" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#111315" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            <line x1="46" y1="24" x2="468" y2="24" stroke="#E4E4E7" strokeDasharray="3 3" strokeWidth="1" />
            <line x1="46" y1="68" x2="468" y2="68" stroke="#E4E4E7" strokeDasharray="3 3" strokeWidth="1" />
            <line x1="46" y1="112" x2="468" y2="112" stroke="#E4E4E7" strokeDasharray="3 3" strokeWidth="1" />
            <line x1="46" y1="154" x2="468" y2="154" stroke="#E4E4E7" strokeWidth="1" />

            <text x="38" y="28" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">$4.2B</text>
            <text x="38" y="72" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">$2.8B</text>
            <text x="38" y="116" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">$1.4B</text>
            <text x="38" y="158" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">$0</text>

            <path
              d="M46 142 C108 136, 148 118, 198 106 C248 94, 298 78, 344 58 C392 38, 430 30, 468 25 L468 154 L46 154 Z"
              fill="url(#mDetentGrad)"
            />
            <path
              d="M46 142 C108 136, 148 118, 198 106 C248 94, 298 78, 344 58 C392 38, 430 30, 468 25"
              fill="none"
              stroke="#111315"
              strokeWidth="2.5"
            />

            <rect x="86" y="139" width="10" height="15" rx="2" fill="#B91C1C" opacity="0.85" />
            <rect x="160" y="132" width="10" height="22" rx="2" fill="#B91C1C" opacity="0.85" />
            <rect x="234" y="122" width="10" height="32" rx="2" fill="#B91C1C" opacity="0.85" />
            <rect x="308" y="129" width="10" height="25" rx="2" fill="#B91C1C" opacity="0.85" />
            <rect x="382" y="116" width="10" height="38" rx="2" fill="#B91C1C" opacity="0.85" />
            <rect x="446" y="126" width="10" height="28" rx="2" fill="#B91C1C" opacity="0.85" />

            <circle cx="198" cy="106" r="4.5" fill="#FFFFFF" stroke="#111315" strokeWidth="2" />
            <rect x="114" y="72" width="168" height="24" rx="4" fill="#111315" />
            <text x="198" y="88" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontFamily="DM Sans, sans-serif">
              $14.5K Injection Blocked
            </text>

            <circle cx="344" cy="58" r="4.5" fill="#FFFFFF" stroke="#B45309" strokeWidth="2" />
            <rect x="272" y="24" width="144" height="24" rx="4" fill="#B45309" />
            <text x="344" y="40" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontFamily="DM Sans, sans-serif">
              $42.5K Claim Held
            </text>

            <circle cx="468" cy="25" r="4.5" fill="#15803D" stroke="#FFFFFF" strokeWidth="1.5" />

            <text x="46" y="174" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Mon</text>
            <text x="116" y="174" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Tue</text>
            <text x="186" y="174" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Wed</text>
            <text x="256" y="174" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Thu</text>
            <text x="326" y="174" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Fri</text>
            <text x="396" y="174" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Sat</text>
            <text x="452" y="174" fill="#64748B" fontSize="11" fontFamily="DM Sans, sans-serif">Sun</text>
          </svg>
        </div>
      </section>

      {/* Features Grid */}
      <section className="bg-surface-container-lowest border-y border-outline-variant py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-lg md:gap-gutter-xl">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
            <div className="max-w-2xl flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
                FEATURES
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                Built for CFOs, CISOs, and platform teams.
              </h2>
            </div>
            <Link
              to="/features"
              className="font-label text-label-md md:text-label-lg text-on-surface underline w-fit"
            >
              Explore all features
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md md:gap-gutter-lg items-stretch">
            {HOME_FEATURES.map((feature) => (
              <article
                key={feature.title}
                className="h-full p-gutter-md md:p-gutter-xl rounded-md bg-surface border border-outline-variant flex flex-col gap-gutter-xs md:gap-gutter-sm"
              >
                <span
                  className="material-symbols-outlined text-title-lg md:text-headline-md text-on-surface"
                  aria-hidden="true"
                >
                  {feature.icon}
                </span>
                <h3 className="font-headline text-title-md md:text-headline-md text-on-surface">
                  {feature.title}
                </h3>
                <p className="font-body text-body-sm md:text-body-md text-on-surface-variant text-pretty">
                  {feature.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Resources & Research */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section flex flex-col gap-gutter-lg md:gap-gutter-xl">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm md:gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
              RESOURCES
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
              Research &amp; field notes
            </h2>
          </div>
          <Link
            to="/resources"
            className="font-label text-label-md md:text-label-lg text-on-surface underline w-fit"
          >
            View all resources
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md md:gap-gutter-lg items-stretch">
          {HOME_RESOURCES.map((item) => (
            <article
              key={item.title}
              className="h-full p-gutter-md md:p-gutter-lg rounded-md bg-surface-container-lowest border border-outline-variant flex flex-col justify-between gap-gutter-md"
            >
              <div className="flex flex-col gap-gutter-xs md:gap-gutter-sm">
                <span className="font-label text-label-sm text-on-surface-variant">
                  {item.meta}
                </span>
                <h3 className="font-title text-title-md md:text-title-lg text-on-surface">
                  {item.title}
                </h3>
                <p className="font-body text-body-sm md:text-body-md text-on-surface-variant">
                  {item.description}
                </p>
              </div>
              <Link
                to="/resources"
                className="font-label text-label-md text-on-surface underline w-fit"
              >
                {item.cta}
              </Link>
            </article>
          ))}
        </div>
      </section>

      {/* Careers Banner */}
      <section className="bg-primary text-on-primary py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
          <div className="lg:col-span-7 flex flex-col gap-gutter-sm md:gap-gutter-md">
            <span className="font-label text-label-sm md:text-label-md text-inverse-on-surface">
              CAREERS AT DETENT
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-primary text-balance">
              Join the team making autonomous AI safe for global finance.
            </h2>
            <p className="font-body text-body-md md:text-body-lg text-inverse-on-surface max-w-prose">
              We are hiring engineers, security researchers, and designers in San Francisco and
              New York.
            </p>
            <div className="pt-gutter-xs md:pt-gutter-sm">
              <Link
                to="/careers"
                className="inline-flex items-center justify-center px-gutter-md md:px-gutter-lg py-gutter-sm rounded bg-surface-container-lowest text-on-surface hover:bg-surface-container-low font-label text-label-md md:text-label-lg transition-colors duration-state-change"
              >
                View Open Roles
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col divide-y divide-secondary">
            {FEATURED_ROLES.map((role) => (
              <Link
                key={role.title}
                to="/careers"
                className="py-gutter-sm md:py-gutter-md flex items-center justify-between gap-gutter-md hover:opacity-85 transition-opacity duration-state-change"
              >
                <span className="font-title text-title-md text-on-primary">{role.title}</span>
                <span className="font-body text-body-sm text-inverse-on-surface shrink-0">
                  {role.location}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
