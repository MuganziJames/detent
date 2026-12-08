import { useState } from 'react';
import { Link } from 'react-router-dom';

const SAFEGUARD_PILLARS = [
  {
    icon: 'tune',
    title: 'Deterministic Spending Caps',
    description:
      'Exact dollar limits for refunds, claims, and procurement before funds move.',
  },
  {
    icon: 'shield_lock',
    title: 'Prompt-Injection Defense',
    description:
      'Block hidden instructions inside tickets, emails, PDFs, and invoices.',
  },
  {
    icon: 'fact_check',
    title: 'Human Approvals',
    description:
      'Route high-value decisions for one-tap sign-off on web or mobile.',
  },
  {
    icon: 'undo',
    title: 'Instant Rollback & Audit',
    description:
      'Reverse anomalies immediately and export SOC 2 & HIPAA trails.',
  },
];

const COMPARISON_ROWS = [
  {
    capability: 'Dollar & Volume Limits',
    alone: 'Suggested in system prompt; can be hallucinated',
    withDetent: 'Mathematically enforced before API execution',
  },
  {
    capability: 'Prompt-Injection Defense',
    alone: 'Vulnerable to hidden text in tickets and PDFs',
    withDetent: 'Blocked automatically at the verification gateway',
  },
  {
    capability: 'High-Risk Approvals',
    alone: 'Executes immediately with no human check',
    withDetent: 'Pauses and routes to finance or risk managers',
  },
  {
    capability: 'Mistake Reversal',
    alone: 'Manual database cleanup after customer impact',
    withDetent: 'One-click compensating rollback from the console',
  },
];

type PreviewVerdict = 'paused' | 'blocked' | 'approved';

export function FeaturesPage() {
  const [verdict, setVerdict] = useState<PreviewVerdict>('paused');

  const badgeStyles: Record<PreviewVerdict, { label: string; className: string }> = {
    paused: {
      label: 'Paused',
      className: 'bg-warning-container text-on-warning-container',
    },
    blocked: {
      label: 'Blocked',
      className: 'bg-error-container text-on-error-container',
    },
    approved: {
      label: 'Approved',
      className: 'bg-success-container text-on-success-container',
    },
  };

  return (
    <div className="pt-14 md:pt-20">
      {/* Visual Split Hero */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
        <div className="lg:col-span-6 flex flex-col gap-gutter-md">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            CAPABILITIES
          </span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
            Every safeguard required for production AI.
          </h1>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant text-pretty">
            Hard mathematical control over autonomous payouts, refunds, and recordsbuilt for
            CFOs, CISOs, and risk teams.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm md:gap-gutter-md pt-gutter-xs">
            <Link
              to="/signup"
              className="inline-flex items-center justify-center px-gutter-md md:px-gutter-xl py-gutter-sm md:py-gutter-md rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change"
            >
              Request Access
            </Link>
            <a
              href="#comparison"
              className="inline-flex items-center justify-center px-gutter-md md:px-gutter-xl py-gutter-sm md:py-gutter-md rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change"
            >
              Compare Safeguards
            </a>
          </div>
        </div>

        <div className="lg:col-span-6">
          <img
            src="/images/features_shield.jpg"
            alt="Matte-black precision security dial beside frosted crystal prism"
            className="w-full h-48 sm:h-72 lg:h-96 object-cover rounded-md md:rounded-lg border border-outline-variant shadow-sm md:shadow-md"
          />
        </div>
      </section>

      {/* Open Editorial 4-Pillar Safeguards */}
      <section className="bg-surface-container-lowest border-y border-outline-variant py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
          <div className="lg:col-span-7 order-2 lg:order-1 grid grid-cols-1 sm:grid-cols-2 gap-gutter-md md:gap-gutter-xl">
            {SAFEGUARD_PILLARS.map((pillar) => (
              <div
                key={pillar.title}
                className="border-t border-outline-variant pt-gutter-sm md:pt-gutter-md flex flex-col gap-gutter-xs"
              >
                <span
                  className="material-symbols-outlined text-title-lg md:text-headline-md text-on-surface"
                  aria-hidden="true"
                >
                  {pillar.icon}
                </span>
                <h2 className="font-headline text-title-md md:text-title-lg text-on-surface">
                  {pillar.title}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {pillar.description}
                </p>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5 order-1 lg:order-2">
            <img
              src="/images/platform_layers.jpg"
              alt="Layered brushed aluminum and obsidian glass plates"
              className="w-full h-44 sm:h-64 lg:h-80 object-cover rounded-md md:rounded-lg border border-outline-variant"
            />
          </div>
        </div>
      </section>

      {/* Live Policy & Approval Preview */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
        <div className="lg:col-span-5 flex flex-col gap-gutter-sm md:gap-gutter-md">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            PLAIN-ENGLISH GOVERNANCE
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
            Written for finance and risk teams.
          </h2>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant text-pretty">
            When an agent attempts an action outside your policy, Detent pauses it and sends a
            clear summary to the right manager.
          </p>
        </div>

        <div className="lg:col-span-7 p-gutter-md md:p-gutter-xl rounded-md md:rounded-lg bg-surface-container-lowest border border-outline-variant flex flex-col gap-gutter-md shadow-sm">
          <div className="flex items-start sm:items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-sm md:pb-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant">
                APPROVAL REQUIRED • STRIPE REFUNDS
              </span>
              <h3 className="font-title text-title-md md:text-title-lg text-on-surface">
                Refund request exceeds $2,500 limit
              </h3>
            </div>
            <span
              className={`shrink-0 px-gutter-sm py-gutter-xs rounded font-label text-label-sm ${badgeStyles[verdict].className}`}
            >
              {badgeStyles[verdict].label}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm md:gap-gutter-md">
            <div className="flex sm:flex-col items-center sm:items-start justify-between">
              <span className="font-label text-label-sm text-on-surface-variant">AGENT</span>
              <p className="font-body text-body-md text-on-surface">Support Refund Agent</p>
            </div>
            <div className="flex sm:flex-col items-center sm:items-start justify-between">
              <span className="font-label text-label-sm text-on-surface-variant">AMOUNT</span>
              <p className="font-headline text-title-md text-on-surface tabular-nums">
                $4,850.00
              </p>
            </div>
            <div className="flex sm:flex-col items-center sm:items-start justify-between">
              <span className="font-label text-label-sm text-on-surface-variant">
                TRIGGERED RULE
              </span>
              <p className="font-body text-body-md text-on-surface">Max Auto-Refund Cap</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
            {verdict !== 'paused' ? (
              <button
                type="button"
                onClick={() => setVerdict('paused')}
                className="col-span-2 sm:w-auto px-gutter-md py-gutter-sm rounded bg-surface text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-md transition-colors duration-state-change cursor-pointer"
              >
                Reset Preview
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setVerdict('blocked')}
                  className="px-gutter-md py-gutter-sm rounded bg-surface text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-md transition-colors duration-state-change cursor-pointer"
                >
                  Block Action
                </button>
                <button
                  type="button"
                  onClick={() => setVerdict('approved')}
                  className="px-gutter-md py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-md transition-colors duration-state-change cursor-pointer"
                >
                  Approve Payout
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Comparison Table */}
      <section
        id="comparison"
        className="bg-surface-container-lowest border-t border-outline-variant py-gutter-xl md:py-section"
      >
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-lg md:gap-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
              WHY DETENT
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
              Probabilistic prompts vs. deterministic guardrails
            </h2>
          </div>

          {/* Desktop Comparison Table */}
          <table className="hidden md:table w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant">
                <th className="py-gutter-md pr-gutter-lg font-label text-label-md text-on-surface-variant">
                  Capability
                </th>
                <th className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-variant">
                  AI Agents Alone
                </th>
                <th className="py-gutter-md pl-gutter-lg font-label text-label-md text-on-surface">
                  Agents + Detent
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.capability}>
                  <td className="py-gutter-md pr-gutter-lg font-title text-title-md text-on-surface">
                    {row.capability}
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-variant">
                    {row.alone}
                  </td>
                  <td className="py-gutter-md pl-gutter-lg font-body text-body-md text-on-surface">
                    {row.withDetent}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Mobile Stacked Comparison List */}
          <div className="md:hidden divide-y divide-outline-variant border-y border-outline-variant">
            {COMPARISON_ROWS.map((row) => (
              <div key={row.capability} className="py-gutter-md flex flex-col gap-gutter-sm">
                <h3 className="font-title text-title-md text-on-surface">{row.capability}</h3>
                <div className="grid grid-cols-1 gap-gutter-xs">
                  <div>
                    <span className="font-label text-label-sm text-on-surface-variant">
                      AI Agents Alone
                    </span>
                    <p className="font-body text-body-sm text-on-surface-variant">{row.alone}</p>
                  </div>
                  <div>
                    <span className="font-label text-label-sm text-on-surface">
                      Agents + Detent
                    </span>
                    <p className="font-body text-body-sm text-on-surface">{row.withDetent}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="bg-primary text-on-primary py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-md md:gap-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-primary text-balance">
              Start governing autonomous actions today.
            </h2>
            <p className="font-body text-body-md md:text-body-lg text-inverse-on-surface text-balance">
              Connect your first AI agent in under an hour and protect every payout.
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
