import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RESEARCH_ARTICLES } from '../data/research';

const AGENT_STACKS = [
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
        <path d="M13.8 5L19 19h-2.6l-1.2-3.4H8.8L7.6 19H5L10.2 5h3.6zM9.6 13.2h4.8L12 6.8l-2.4 6.4z" fill="currentColor" />
      </svg>
    ),
  },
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
    name: 'LangGraph',
    mark: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" aria-hidden="true">
        <circle cx="6" cy="7" r="2.5" stroke="currentColor" strokeWidth="1.75" />
        <circle cx="18" cy="7" r="2.5" stroke="currentColor" strokeWidth="1.75" />
        <circle cx="12" cy="17" r="2.5" stroke="currentColor" strokeWidth="1.75" />
        <path d="M8.5 7h7M7.2 9.2l3.6 5.6M16.8 9.2l-3.6 5.6" stroke="currentColor" strokeWidth="1.5" opacity="0.65" />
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
    name: 'NetSuite',
    mark: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" aria-hidden="true">
        <rect x="4" y="4" width="7" height="7" stroke="currentColor" strokeWidth="1.75" />
        <rect x="13" y="13" width="7" height="7" stroke="currentColor" strokeWidth="1.75" />
        <path d="M11 7.5h5.5V13M13 16.5H7.5V11" stroke="currentColor" strokeWidth="1.5" opacity="0.6" />
      </svg>
    ),
  },
];

type ProductStageKey = 'intercept' | 'verify' | 'control' | 'prove';

const PRODUCT_STAGES: {
  key: ProductStageKey;
  label: string;
  headline: string;
  description: string;
  fileLabel: string;
  snippet: string;
  linkTo: string;
  linkLabel: string;
}[] = [
    {
      key: 'intercept',
      label: '1. Intercept',
      headline: 'Drop in front of any MCP server or SDK tool in one line.',
      description:
        'No prompt rewrites or model migrations. Detent terminates mTLS at your VPC sidecar and parses every outbound JSON-RPC tool call in ~2ms.',
      fileLabel: 'mcp-config.json (JSON-RPC Reverse Proxy)',
      snippet: `{
  "mcpServers": {
    "stripe": {
      "url": "https://proxy.detent.internal/mcp/stripe",
      "headers": { "X-Detent-Policy": "POL-FIN-REFUNDS" }
    }
  }
}`,
      linkTo: '/docs/mcp-proxy',
      linkLabel: 'See connection modes',
    },
    {
      key: 'verify',
      label: '2. Verify',
      headline: 'Enforce deterministic YAML rules + local ONNX injection scans.',
      description:
        'AI agents guess. Your financial rules should not. Detent checks hard dollar ceilings, 24h velocity caps, and hidden ticket prompt injections in parallel.',
      fileLabel: 'policies/stripe-refunds.yaml',
      snippet: `rules:
  - id: hard_amount_ceiling
    condition: "payload.amount > 1000"
    verdict: HOLD
    approvers: ["finance-ops@company.com"]

  - id: semantic_injection_block
    onnx_classifier: "prompt_injection_v2"
    verdict: BLOCK`,
      linkTo: '/features#policy-engine',
      linkLabel: 'Explore policy engine',
    },
    {
      key: 'control',
      label: '3. Control',
      headline: 'Pause risky payouts for manager click or roll back in one click.',
      description:
        'High-value actions pause cleanly in a HOLD queue routed to Slack or the console. Committed writes pair with compensating undo hooks.',
      fileLabel: 'Slack Approval Card Â· #payout-approvals',
      snippet: `HOLD  |  tx_9f82a10c  |  24ms
Agent:   support_refund_agent
Tool:    stripe.create_refund(amount: $15,000.00)
Rule:    autonomous_limit <= $1,000.00

Actions: [ Approve Payout ]   [ Block & Notify ]`,
      linkTo: '/features#human-approvals',
      linkLabel: 'See approvals & rollback',
    },
    {
      key: 'prove',
      label: '4. Prove',
      headline: 'Cryptographic SHA-256 receipts for every single verdict.',
      description:
        'Every ALLOW, HOLD, and BLOCK decision is signed with Ed25519 and hash-chained so SOC 2, HIPAA, and PCI-DSS auditors can verify every agent action.',
      fileLabel: 'audit-receipt.json (Ed25519 + SHA-256)',
      snippet: `{
  "tx_id": "tx_9f82a10c",
  "verdict": "BLOCK",
  "policy": "POL-FIN-REFUNDS@v4",
  "latency_ms": 24,
  "prev_hash": "8c14b2...91e0",
  "receipt_sha256": "9f82a10c4e8b71d3...f49a"
}`,
      linkTo: '/features#audit-ledger',
      linkLabel: 'Inspect audit ledger',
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
      label: 'Fintech',
      risk: 'Hidden prompt injection inside a dispute PDF tells a support agent to issue a $15,000 refund.',
      rule: 'autonomous_limit <= $1,000 AND prompt_injection_v2 < 0.85',
      blockedAction: 'stripe.create_refund(charge: "ch_8921", amount: 15000)',
      verdict: 'BLOCKED Â· Escalated to Finance Ops',
    },
    {
      key: 'insurance',
      label: 'Insurance',
      risk: 'Claims agent approves a $42,500 settlement exceeding its autonomous adjuster authority.',
      rule: 'adjuster_authority_limit <= $10,000',
      blockedAction: 'claims.approve_payout(claim_id: "CLM-8842", amount: 42500)',
      verdict: 'HELD Â· Routed to Senior Adjuster',
    },
    {
      key: 'healthcare',
      label: 'Healthcare',
      risk: 'Revenue-cycle agent attempts to transmit patient identifiers to an unapproved external webhook.',
      rule: 'destination IN allowlisted_clearinghouses (VPC local ONNX)',
      blockedAction: 'ehr.submit_prior_auth(dest: "unknown-relay.io")',
      verdict: 'BLOCKED Â· Zero PHI Egress',
    },
    {
      key: 'procurement',
      label: 'Procurement',
      risk: 'Spoofed invoice attachment tricks an AP agent into creating a $34,000 PO for an unverified vendor.',
      rule: 'vendor_id IN approved_erp_vendors AND amount <= $10,000',
      blockedAction: 'netsuite.create_po(vendor: "NEW-LLC-99", amount: 34000)',
      verdict: 'BLOCKED Â· Vendor Not Allowlisted',
    },
  ];

const EARLY_VALIDATION_QUOTES = [
  {
    quote:
      'We could not give our support agent write access to Stripe refunds with just a system prompt. Putting a 24ms deterministic cap in front of the MCP server unlocked production.',
    role: 'Head of Platform Engineering',
    org: 'Series B Fintech Â· Design Partner',
  },
  {
    quote:
      'Every observability tool tells us what went wrong after the money left. We needed a fail-closed proxy inside our VPC that stops bad payouts before they commit.',
    role: 'VP of Security',
    org: 'Regulated Claims Platform Â· Early Access',
  },
  {
    quote:
      'Running the prompt-injection scanner locally via ONNX meant zero customer payloads left our perimeter, which cleared our internal security review in days.',
    role: 'Director of AI Engineering',
    org: 'B2B Procurement SaaS Â· Design Partner',
  },
];

export function HomePage() {
  const [activeStage, setActiveStage] = useState<ProductStageKey>('intercept');
  const [activeIndustry, setActiveIndustry] = useState<IndustryTabKey>('fintech');

  const currentStage =
    PRODUCT_STAGES.find((s) => s.key === activeStage) ?? PRODUCT_STAGES[0];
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
              <div className="relative z-10 max-w-4xl mx-auto text-center flex flex-col items-center gap-gutter-md md:gap-gutter-lg my-auto py-gutter-xl">
                <div className="inline-flex items-center gap-gutter-sm px-gutter-md py-1.5 rounded-full bg-surface-container-lowest/90 border border-outline-variant shadow-xs">
                  {/* <span className="inline-block w-2 h-2 rounded-full bg-success" aria-hidden="true" />
            <span className="font-mono text-mono-sm text-on-surface tracking-tight">
              EXECUTION FIREWALL FOR AUTONOMOUS AI
            </span> */}
                </div>

                <h1 className="font-headline text-[34px] leading-[40px] sm:text-[48px] sm:leading-[54px] md:text-[56px] md:leading-[62px] tracking-[-0.03em] font-bold text-on-surface text-balance">
                  Stop AI agents from making costly mistakes.
                </h1>

                <p className="font-body text-body-md md:text-body-lg text-on-surface-variant max-w-2xl text-pretty">
                  Detent sits between your AI agents and your production APIs. Enforce hard spending
                  caps, block prompt injections, and pause risky payouts for human approval in under
                  35ms.
                </p>

                  <div className="w-full sm:w-auto flex flex-col sm:flex-row items-center justify-center gap-gutter-sm md:gap-gutter-md pt-gutter-sm">
                    <Link
                      to="/signup"
                      className="w-full sm:w-auto inline-flex items-center justify-center px-gutter-xl py-gutter-md rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change ease-state-change shadow-sm"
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

                  {/* Bottom Architectural Spec Bar */}
                  <div className="relative z-10 max-w-5xl w-full mx-auto pt-gutter-md border-t border-outline-variant/80 grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm md:gap-gutter-lg text-center sm:text-left">
                    <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-gutter-sm justify-center sm:justify-start">
                      <span className="font-mono text-mono-md text-on-surface tabular-nums">&lt;35ms</span>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        Inline verification proxy
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-gutter-sm justify-center">
                      <span className="font-mono text-mono-md text-on-surface">Fail-Closed</span>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        Deterministic write controls
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-gutter-sm justify-center sm:justify-end">
                      <span className="font-mono text-mono-md text-on-surface">Zero-Ripout</span>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        MCP &amp; SDK drop-in
                      </span>
                    </div>
                  </div>
                </section>

                {/* 2. Ecosystem Stack Bar */}
                <section className="bg-surface-container-lowest border-y border-outline-variant py-gutter-lg md:py-gutter-xl overflow-hidden">
                  <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col items-center gap-gutter-md md:gap-gutter-lg">
                    <p className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider text-center">
                      Works with your existing agent stack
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

                {/* 3. Interactive 4-Stage Product Switcher (Intercept / Verify / Control / Prove) */}
                <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section flex flex-col gap-gutter-lg md:gap-gutter-xl">
                  <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
                    <div className="max-w-2xl flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
                        HOW DETENT WORKS
                      </span>
                      <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
                        AI agents guess. Your financial rules shouldn&apos;t.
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
                                ? 'bg-primary text-on-primary'
                                : 'bg-surface-container-lowest text-on-surface-variant border border-outline-variant hover:text-on-surface'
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
                        className="font-label text-label-md text-primary underline w-fit"
                      >
                        {currentStage.linkLabel} -&gt;
                      </Link>
                    </div>

                    <div className="lg:col-span-7 rounded-md bg-surface border border-outline-variant overflow-hidden">
                      <div className="px-gutter-md py-gutter-xs bg-surface-container-low border-b border-outline-variant flex items-center justify-between">
                        <span className="font-mono text-mono-sm text-on-surface">
                          {currentStage.fileLabel}
                        </span>
                        <span className="font-mono text-mono-sm text-on-surface-variant">24ms p50</span>
                      </div>
                      <pre className="p-gutter-md font-mono text-mono-sm text-on-surface overflow-x-auto leading-relaxed">
                        {currentStage.snippet}
                      </pre>
                    </div>
                  </div>
                </section>

                {/* 4. Example Proxy Telemetry Dashboard */}
                <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl pb-gutter-xl md:pb-section">
                  <div className="p-gutter-md md:p-gutter-xl rounded-md md:rounded-lg bg-surface-container-lowest border border-outline-variant shadow-sm flex flex-col gap-gutter-md md:gap-gutter-lg">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md md:gap-gutter-lg">
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
                          EXAMPLE PROXY TELEMETRY Â· 24MS MEDIAN
                        </span>
                        <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                          Autonomous payouts checked vs. risky actions blocked
                        </h2>
                      </div>

                      <div className="flex items-baseline justify-between md:justify-end gap-gutter-lg shrink-0">
                        <div className="md:text-right">
                          <p className="font-headline text-title-md md:text-title-lg text-on-surface tabular-nums">
                            $482,500
                          </p>
                          <p className="font-body text-body-sm text-on-surface-variant">
                            Sample exposure blocked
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
                      aria-label="Example proxy telemetry graph showing verified volume and blocked anomalies"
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

                      <text x="44" y="34" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">100k</text>
                      <text x="44" y="89" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">65k</text>
                      <text x="44" y="144" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">30k</text>
                      <text x="44" y="199" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">0</text>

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
                      aria-label="Example proxy telemetry graph showing verified volume and blocked anomalies"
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

                      <text x="38" y="28" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">100k</text>
                      <text x="38" y="72" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">65k</text>
                      <text x="38" y="116" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">30k</text>
                      <text x="38" y="158" textAnchor="end" fill="#64748B" fontSize="11" fontFamily="DM Mono, monospace">0</text>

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

                {/* 5. Industry Use-Case Tabs */}
                <section className="bg-surface-container-lowest border-y border-outline-variant py-gutter-xl md:py-section">
                  <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-lg">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
                          INDUSTRY USE CASES
                        </span>
                        <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                          Built for regulated, money-moving workflows
                        </h2>
                      </div>

                      <div role="tablist" aria-label="Industry use cases" className="flex flex-wrap gap-gutter-xs">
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
                                  ? 'bg-primary text-on-primary'
                                  : 'bg-surface text-on-surface-variant border border-outline-variant hover:text-on-surface'
                                }`}
                            >
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="p-gutter-md md:p-gutter-lg rounded-md bg-surface border border-outline-variant grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-center">
                      <div className="lg:col-span-6 flex flex-col gap-gutter-sm">
                        <span className="font-label text-label-sm text-error uppercase tracking-wider">
                          PRODUCTION RISK
                        </span>
                        <p className="font-title text-title-md md:text-title-lg text-on-surface">
                          {currentIndustry.risk}
                        </p>
                        <Link
                          to={`/solutions/${currentIndustry.key}`}
                          className="font-label text-label-md text-primary underline w-fit pt-gutter-xs"
                        >
                          Explore {currentIndustry.label} solution -&gt;
                        </Link>
                      </div>

                      <div className="lg:col-span-6 p-gutter-md rounded bg-surface-container-lowest border border-outline-variant flex flex-col gap-gutter-sm font-mono text-mono-sm">
                        <div>
                          <span className="text-on-surface-variant">RULE: </span>
                          <span className="text-on-surface">{currentIndustry.rule}</span>
                        </div>
                        <div className="p-gutter-xs rounded bg-error-container/60 text-on-error-container overflow-x-auto">
                          {currentIndustry.blockedAction}
                        </div>
                        <div className="font-label text-label-sm text-on-surface">
                          VERDICT: {currentIndustry.verdict}
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* 6. Early Validation & Design Partner Feedback */}
                <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section flex flex-col gap-gutter-lg">
                  <div className="flex flex-col gap-gutter-xs max-w-2xl">
                    <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
                      DESIGN PARTNER &amp; CISO FEEDBACK
                    </span>
                    <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                      Why engineering and security teams are joining early access
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md md:gap-gutter-lg items-stretch">
                    {EARLY_VALIDATION_QUOTES.map((item) => (
                      <blockquote
                        key={item.role}
                        className="h-full p-gutter-md md:p-gutter-lg rounded-md bg-surface-container-lowest border border-outline-variant flex flex-col justify-between gap-gutter-md"
                      >
                        <p className="font-body text-body-md text-on-surface text-pretty">
                          &ldquo;{item.quote}&rdquo;
                        </p>
                        <footer className="border-t border-outline-variant pt-gutter-sm flex flex-col">
                          <span className="font-title text-title-md text-on-surface">{item.role}</span>
                          <span className="font-body text-body-sm text-on-surface-variant">{item.org}</span>
                        </footer>
                      </blockquote>
                    ))}
                  </div>
                </section>

                {/* 7. Research & Field Notes (Wired to Real Articles) */}
                <section className="bg-surface-container-lowest border-t border-outline-variant py-gutter-xl md:py-section">
                  <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-lg md:gap-gutter-xl">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
                          RESEARCH &amp; FIELD NOTES
                        </span>
                        <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                          Deep dives on agent execution security
                        </h2>
                      </div>
                      <Link
                        to="/research"
                        className="font-label text-label-md md:text-label-lg text-on-surface underline w-fit"
                      >
                        View all field notes
                      </Link>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md md:gap-gutter-lg items-stretch">
                      {RESEARCH_ARTICLES.map((article) => (
                        <article
                          key={article.slug}
                          className="h-full p-gutter-md md:p-gutter-lg rounded-md bg-surface border border-outline-variant flex flex-col justify-between gap-gutter-md"
                        >
                          <div className="flex flex-col gap-gutter-xs md:gap-gutter-sm">
                            <span className="font-label text-label-sm text-on-surface-variant">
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
                            className="font-label text-label-md text-on-surface underline w-fit"
                          >
                            {article.cta}
                          </Link>
                        </article>
                      ))}
                    </div>
                  </div>
                </section>

                {/* 8. Dark Closing CTA Band */}
                <section className="bg-primary text-on-primary py-gutter-xl md:py-section">
                  <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-md md:gap-gutter-xl">
                    <div className="max-w-2xl flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm text-inverse-on-surface uppercase tracking-wider">
                        EARLY ACCESS
                      </span>
                      <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-primary text-balance">
                        Put a deterministic firewall in front of your AI agents.
                      </h2>
                      <p className="font-body text-body-md md:text-body-lg text-inverse-on-surface">
                        Deploy the MCP reverse proxy or TypeScript SDK in under one day.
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
                        className="inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded bg-surface-container-lowest text-on-surface hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change"
                      >
                        Request Early Access
                      </Link>
                    </div>
                  </div>
                </section>
              </>
              );
}
