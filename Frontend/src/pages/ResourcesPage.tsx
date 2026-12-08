import { useState, type FormEvent } from 'react';

type ResourceCategory = 'all' | 'report' | 'architecture' | 'compliance';

interface Publication {
  id: string;
  category: Exclude<ResourceCategory, 'all'>;
  meta: string;
  title: string;
  description: string;
  cta: string;
}

const PUBLICATIONS: Publication[] = [
  {
    id: 'agent-liability-gap',
    category: 'report',
    meta: 'REPORT • 8 MIN READ',
    title: 'Agent Liability Gap',
    description: 'Why write-access requires a dedicated verification proxy.',
    cta: 'Read report',
  },
  {
    id: 'zero-ripout-gateway',
    category: 'architecture',
    meta: 'ARCHITECTURE • 6 MIN READ',
    title: 'Zero-Ripout Gateway',
    description: 'Add deterministic guardrails in one day without prompt changes.',
    cta: 'Read guide',
  },
  {
    id: 'soc2-hipaa-audits',
    category: 'compliance',
    meta: 'COMPLIANCE • 5 MIN READ',
    title: 'SOC 2 & HIPAA Audits',
    description: 'Checklist for Risk Officers moving agents into production.',
    cta: 'Read checklist',
  },
  {
    id: 'ticket-prompt-injections',
    category: 'report',
    meta: 'REPORT • 7 MIN READ',
    title: 'Ticket Prompt Injections',
    description: 'How hidden instructions hide inside attachments and invoices.',
    cta: 'Read report',
  },
  {
    id: 'banking-rollbacks',
    category: 'architecture',
    meta: 'ARCHITECTURE • 9 MIN READ',
    title: 'Banking Rollbacks',
    description: 'Designing reversible workflows across core payment rails.',
    cta: 'Read guide',
  },
  {
    id: 'board-ai-risk-reporting',
    category: 'compliance',
    meta: 'COMPLIANCE • 6 MIN READ',
    title: 'Board AI Risk Reporting',
    description: 'Governance frameworks for Chief Risk Officers and audit committees.',
    cta: 'Read framework',
  },
];

const FILTER_TABS: { value: ResourceCategory; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'report', label: 'Reports' },
  { value: 'architecture', label: 'Architecture' },
  { value: 'compliance', label: 'Compliance' },
];

const IMPACT_METRICS = [
  { value: '$4.2B+', label: 'Autonomous transaction volume protected', tabular: true },
  { value: '14,200+', label: 'Anomalous payouts paused before execution', tabular: true },
  { value: '1 Day', label: 'Average time to live production guardrails', tabular: false },
];

export function ResourcesPage() {
  const [activeFilter, setActiveFilter] = useState<ResourceCategory>('all');
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const filteredPublications =
    activeFilter === 'all'
      ? PUBLICATIONS
      : PUBLICATIONS.filter((pub) => pub.category === activeFilter);

  function handleSubscribe(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail('');
  }

  return (
    <div className="pt-14 md:pt-20">
      {/* Editorial Split Hero */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
        <div className="lg:col-span-6 flex flex-col gap-gutter-md">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            RESOURCES &amp; RESEARCH
          </span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
            Field notes on governing autonomous AI.
          </h1>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant text-pretty">
            Reports, architecture guides, and compliance frameworks for engineering and risk
            leaders.
          </p>
        </div>
        <div className="lg:col-span-6">
          <img
            src="/images/resources_journal.jpg"
            alt="Minimalist concrete research library with morning sunlight"
            className="w-full h-44 sm:h-64 lg:h-80 object-cover rounded-md md:rounded-lg border border-outline-variant shadow-sm md:shadow-md"
          />
        </div>
      </section>

      {/* Featured Report Split */}
      <section className="bg-surface-container-lowest border-y border-outline-variant py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
          <div className="lg:col-span-5">
            <img
              src="/images/editorial_vault.jpg"
              alt="Minimalist geometric obsidian and frosted glass monoliths"
              className="w-full h-44 sm:h-60 lg:h-72 object-cover rounded-md md:rounded-lg border border-outline-variant"
            />
          </div>
          <div className="lg:col-span-7 flex flex-col gap-gutter-sm md:gap-gutter-md">
            <span className="font-label text-label-sm text-on-surface-variant">
              FEATURED REPORT • 8 MIN READ
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
              The 2026 Enterprise Agent Liability Gap
            </h2>
            <p className="font-body text-body-md md:text-body-lg text-on-surface-variant text-pretty">
              Why granting write-access to probabilistic models creates financial exposureand how
              institutions close it.
            </p>
            <div className="pt-gutter-xs">
              <a
                href="#documentation"
                className="w-full sm:w-auto inline-flex items-center justify-center px-gutter-md md:px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-md md:text-label-lg transition-colors duration-state-change"
              >
                Read Full Report
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Filterable Open Editorial Library */}
      <section
        id="documentation"
        className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section flex flex-col gap-gutter-lg md:gap-gutter-xl"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md border-b border-outline-variant pb-gutter-md">
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Latest publications
          </h2>
          <div
            role="tablist"
            aria-label="Resource categories"
            className="flex flex-wrap items-center gap-gutter-sm"
          >
            {FILTER_TABS.map((tab) => {
              const active = activeFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveFilter(tab.value)}
                  className={`px-gutter-md py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change cursor-pointer ${active
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-lowest text-on-surface-variant border border-outline-variant hover:text-on-surface'
                    }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg md:gap-gutter-xl">
          {filteredPublications.map((pub) => (
            <article
              key={pub.id}
              className="border-t border-outline-variant pt-gutter-md flex flex-col justify-between gap-gutter-md"
            >
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-on-surface-variant">
                  {pub.meta}
                </span>
                <h3 className="font-title text-title-md md:text-title-lg text-on-surface">
                  {pub.title}
                </h3>
                <p className="font-body text-body-sm md:text-body-md text-on-surface-variant">
                  {pub.description}
                </p>
              </div>
              <a
                href={`#${pub.id}`}
                className="font-label text-label-md text-on-surface underline w-fit"
              >
                {pub.cta}
              </a>
            </article>
          ))}
        </div>
      </section>

      {/* Impact Metrics Strip */}
      <section className="bg-surface-container-lowest border-t border-outline-variant py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-1 sm:grid-cols-3 gap-gutter-lg md:gap-gutter-xl">
          {IMPACT_METRICS.map((metric) => (
            <div key={metric.label} className="flex flex-col gap-gutter-xs">
              <span
                className={`font-headline text-display-lg-mobile md:text-display-lg text-on-surface ${metric.tabular ? 'tabular-nums' : ''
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

      {/* Research Digest CTA */}
      <section className="bg-primary text-on-primary py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-md md:gap-gutter-xl">
          <div className="max-w-xl flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-primary">
              Stay ahead of AI governance.
            </h2>
            <p className="font-body text-body-md md:text-body-lg text-inverse-on-surface">
              Monthly field notes on agent security and enterprise compliance.
            </p>
          </div>

          {subscribed ? (
            <div className="px-gutter-md py-gutter-sm rounded bg-surface-container-lowest/10 border border-secondary text-on-primary font-label text-label-md">
              Subscribed. Check your inbox for the latest field notes.
            </div>
          ) : (
            <form
              onSubmit={handleSubscribe}
              className="w-full md:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm"
            >
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="work@company.com"
                aria-label="Work email"
                className="w-full sm:w-72 px-gutter-md py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant font-body text-body-md"
              />
              <button
                type="submit"
                className="px-gutter-lg py-gutter-sm rounded bg-surface-container-lowest text-on-surface hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change cursor-pointer"
              >
                Subscribe
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
