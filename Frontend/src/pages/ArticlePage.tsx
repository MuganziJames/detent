import { Link, Navigate, useParams } from 'react-router-dom';
import { getArticleBySlug, RESEARCH_ARTICLES } from '../data/research';

export function ArticlePage() {
  const { slug } = useParams<{ slug: string }>();
  const article = getArticleBySlug(slug);

  if (!article) {
    return <Navigate to="/research" replace />;
  }

  const related = RESEARCH_ARTICLES.filter((a) => a.slug !== article.slug);

  return (
    <div className="pt-14 md:pt-20">
      <article className="max-w-4xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl md:py-section flex flex-col gap-gutter-lg">
        <Link
          to="/research"
          className="font-label text-label-md text-on-surface-variant hover:text-on-surface w-fit"
        >
          &lt;- Back to Research &amp; Field Notes
        </Link>

        <header className="flex flex-col gap-gutter-sm border-b border-outline-variant pb-gutter-lg">
          <span className="font-label text-label-sm text-on-surface-variant">
            {article.meta} · {article.publishedAt}
          </span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
            {article.title}
          </h1>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant text-pretty">
            {article.summary}
          </p>
        </header>

        {/* Key Takeaways Box */}
        <section className="p-gutter-md md:p-gutter-lg rounded-md bg-surface-container-lowest border border-outline-variant flex flex-col gap-gutter-sm">
          <span className="font-label text-label-sm text-on-surface uppercase tracking-wider">
            Key Takeaways
          </span>
          <ul className="list-disc pl-5 flex flex-col gap-gutter-xs font-body text-body-md text-on-surface-variant">
            {article.takeaways.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </section>

        {/* Article Sections */}
        <div className="flex flex-col gap-gutter-xl">
          {article.sections.map((section) => (
            <section key={section.heading} className="flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-md text-on-surface">
                {section.heading}
              </h2>
              {section.paragraphs.map((p) => (
                <p key={p} className="font-body text-body-md md:text-body-lg text-on-surface-variant leading-relaxed">
                  {p}
                </p>
              ))}
              {section.codeSnippet && (
                <div className="rounded-md bg-surface-container-lowest border border-outline-variant overflow-hidden">
                  <div className="px-gutter-md py-gutter-xs bg-surface-container-low border-b border-outline-variant font-mono text-mono-sm text-on-surface-variant">
                    {section.codeSnippet.label}
                  </div>
                  <pre className="p-gutter-md font-mono text-mono-sm text-on-surface overflow-x-auto leading-relaxed">
                    {section.codeSnippet.content}
                  </pre>
                </div>
              )}
            </section>
          ))}
        </div>

        {/* Bottom CTA */}
        <div className="mt-gutter-md p-gutter-lg rounded-md bg-primary text-on-primary flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h3 className="font-headline text-title-lg text-on-primary">
              Ready to test Detent in front of your agents?
            </h3>
            <p className="font-body text-body-sm text-inverse-on-surface">
              Read the Developer Preview spec or request early access for your team.
            </p>
          </div>
          <div className="flex items-center gap-gutter-sm shrink-0">
            <Link
              to="/docs"
              className="px-gutter-md py-gutter-sm rounded border border-secondary text-on-primary hover:bg-primary-container font-label text-label-md"
            >
              Read Docs
            </Link>
            <Link
              to="/signup"
              className="px-gutter-md py-gutter-sm rounded bg-surface-container-lowest text-on-surface hover:bg-surface-container-low font-label text-label-md"
            >
              Request Access
            </Link>
          </div>
        </div>

        {/* Related Field Notes */}
        <section className="pt-gutter-lg border-t border-outline-variant flex flex-col gap-gutter-md">
          <h3 className="font-headline text-title-lg text-on-surface">More from Field Notes</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            {related.map((item) => (
              <Link
                key={item.slug}
                to={`/research/${item.slug}`}
                className="p-gutter-md rounded-md bg-surface-container-lowest border border-outline-variant hover:bg-surface-container-low transition-colors duration-state-change flex flex-col gap-gutter-xs"
              >
                <span className="font-label text-label-sm text-on-surface-variant">{item.meta}</span>
                <span className="font-title text-title-md text-on-surface">{item.title}</span>
              </Link>
            ))}
          </div>
        </section>
      </article>
    </div>
  );
}
