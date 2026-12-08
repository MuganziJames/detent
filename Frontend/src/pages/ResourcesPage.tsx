import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { RESEARCH_ARTICLES, type ArticleCategory } from '../data/research';

type ResourceFilter = 'all' | ArticleCategory;

const FILTER_TABS: { value: ResourceFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'report', label: 'Reports' },
  { value: 'architecture', label: 'Architecture' },
  { value: 'compliance', label: 'Compliance' },
];

const ARCHITECTURE_METRICS = [
  { value: '<35ms', label: 'Target median verification latency SLA', tabular: true },
  { value: '100%', label: 'Cryptographic SHA-256 audit receipt coverage', tabular: true },
  { value: '1 Day', label: 'Zero-ripout MCP gateway deployment', tabular: false },
];

export function ResourcesPage() {
  const [activeFilter, setActiveFilter] = useState<ResourceFilter>('all');
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const filteredArticles =
    activeFilter === 'all'
      ? RESEARCH_ARTICLES
      : RESEARCH_ARTICLES.filter((article) => article.category === activeFilter);

  const featured = RESEARCH_ARTICLES[0];

  function handleSubscribe(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail('');
  }

  return (
    <div className="pt-14 md:pt-20">
      {/* Single-Column Editorial Hero */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section">
        <div className="max-w-3xl flex flex-col gap-gutter-md">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            RESEARCH &amp; FIELD NOTES
          </span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
            Field notes on governing autonomous AI.
          </h1>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant text-pretty">
            Technical reports, architecture guides, and compliance checklists for engineering and
            risk leaders. Looking for SDK or MCP specs?{' '}
            <Link to="/docs" className="text-primary underline">
              Visit Developer Docs
            </Link>
            .
          </p>
        </div>
      </section>

      {/* Featured Report Card */}
      <section className="bg-surface-container-lowest border-y border-outline-variant py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
          <div className="lg:col-span-7 flex flex-col gap-gutter-sm md:gap-gutter-md">
            <span className="font-label text-label-sm text-on-surface-variant">
              FEATURED {featured.meta}
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
              {featured.title}
            </h2>
            <p className="font-body text-body-md md:text-body-lg text-on-surface-variant text-pretty">
              {featured.summary}
            </p>
            <div className="pt-gutter-xs">
              <Link
                to={`/research/${featured.slug}`}
                className="w-full sm:w-auto inline-flex items-center justify-center px-gutter-md md:px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-md md:text-label-lg transition-colors duration-state-change"
              >
                Read Full Report
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 p-gutter-md md:p-gutter-lg rounded-md bg-surface border border-outline-variant flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-on-surface uppercase tracking-wider">
              Inside This Report
            </span>
            <ul className="list-disc pl-5 flex flex-col gap-gutter-xs font-body text-body-sm text-on-surface-variant">
              {featured.takeaways.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Filterable Publications Library */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section flex flex-col gap-gutter-lg md:gap-gutter-xl">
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
                  className={`px-gutter-md py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change cursor-pointer ${
                    active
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
          {filteredArticles.map((article) => (
            <article
              key={article.slug}
              className="border-t border-outline-variant pt-gutter-md flex flex-col justify-between gap-gutter-md"
            >
              <div className="flex flex-col gap-gutter-xs">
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
      </section>

      {/* Architecture Readiness Metrics */}
      <section className="bg-surface-container-lowest border-t border-outline-variant py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-1 sm:grid-cols-3 gap-gutter-lg md:gap-gutter-xl">
          {ARCHITECTURE_METRICS.map((metric) => (
            <div key={metric.label} className="flex flex-col gap-gutter-xs">
              <span
                className={`font-headline text-display-lg-mobile md:text-display-lg text-on-surface ${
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
