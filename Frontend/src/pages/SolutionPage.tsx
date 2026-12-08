import { Link, Navigate, useParams } from 'react-router-dom';
import { INDUSTRY_LIST, INDUSTRY_SOLUTIONS, type IndustrySolution } from '../data/solutions';

export function SolutionPage() {
  const { industry } = useParams<{ industry: string }>();
  const slug = industry as IndustrySolution['slug'] | undefined;

  if (!slug || !(slug in INDUSTRY_SOLUTIONS)) {
    return <Navigate to="/solutions/fintech" replace />;
  }

  const data = INDUSTRY_SOLUTIONS[slug];

  return (
    <div className="pt-14 md:pt-20">
      {/* Industry Switcher Strip */}
      <div className="bg-surface-container-lowest border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-sm flex flex-wrap items-center gap-gutter-sm">
          {INDUSTRY_LIST.map((item) => {
            const active = item.slug === data.slug;
            return (
              <Link
                key={item.slug}
                to={`/solutions/${item.slug}`}
                className={`px-gutter-md py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface text-on-surface-variant border border-outline-variant hover:text-on-surface'
                }`}
              >
                {item.name}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Split Hero with Copy-Paste Detent YAML Policy */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-center">
        <div className="lg:col-span-6 flex flex-col gap-gutter-md">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            {data.eyebrow}
          </span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
            {data.headline}
          </h1>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant text-pretty">
            {data.summary}
          </p>
          <div className="flex flex-col sm:flex-row gap-gutter-sm pt-gutter-xs">
            <Link
              to="/signup"
              className="inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-lg"
            >
              Request Access
            </Link>
            <Link
              to="/docs/policies"
              className="inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg"
            >
              Policy-as-Code Docs
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-md md:rounded-lg bg-surface-container-lowest border border-outline-variant shadow-sm overflow-hidden">
            <div className="px-gutter-md py-gutter-sm bg-surface-container-low border-b border-outline-variant flex items-center justify-between">
              <span className="font-mono text-mono-sm text-on-surface">{data.yamlFileName}</span>
              <span className="font-mono text-mono-sm text-on-surface-variant">YAML / CEL</span>
            </div>
            <pre className="p-gutter-md font-mono text-mono-sm text-on-surface overflow-x-auto leading-relaxed">
              {data.yamlPolicy}
            </pre>
          </div>
        </div>
      </section>

      {/* Production Failure Mode & Rollback */}
      <section className="bg-surface-container-lowest border-y border-outline-variant py-gutter-xl md:py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-1 lg:grid-cols-2 gap-gutter-xl">
          <article className="p-gutter-md md:p-gutter-lg rounded-md bg-surface border border-outline-variant flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-error uppercase tracking-wider">
              THE PRODUCTION FAILURE MODE
            </span>
            <h2 className="font-headline text-title-lg md:text-headline-md text-on-surface">
              {data.failureModeTitle}
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              {data.failureModeDescription}
            </p>
            <div className="mt-gutter-xs p-gutter-sm rounded bg-error-container/60 border border-outline-variant font-mono text-mono-sm text-on-error-container overflow-x-auto">
              BLOCKED: {data.exampleBlockedCall}
            </div>
          </article>

          <article className="p-gutter-md md:p-gutter-lg rounded-md bg-surface border border-outline-variant flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
              COMPENSATING ROLLBACK
            </span>
            <h2 className="font-headline text-title-lg md:text-headline-md text-on-surface">
              {data.rollbackTitle}
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              {data.rollbackDescription}
            </p>
            <div className="mt-gutter-xs p-gutter-sm rounded bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface">
              Hook Pair: {data.rollbackPair}
            </div>
          </article>
        </div>
      </section>

      {/* Regulatory Mapping */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
            REGULATORY MAPPING
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Compliance readiness built into the proxy
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
          {data.regulations.map((reg) => (
            <div
              key={reg.framework}
              className="border-t border-outline-variant pt-gutter-md flex flex-col gap-gutter-xs"
            >
              <h3 className="font-title text-title-md text-on-surface">{reg.framework}</h3>
              <p className="font-body text-body-sm text-on-surface-variant">{reg.mapping}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
