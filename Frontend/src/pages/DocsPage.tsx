import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Menu, Search, X } from 'lucide-react';
import { CodeBlock } from '../components/CodeBlock';
import { DOC_GROUPS, DOC_PAGES, getDocPage, type DocBlock, type DocPage } from '../data/docs';

function renderInline(text: string): ReactNode {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, i) =>
    part.startsWith('`') && part.endsWith('`') ? (
      <code
        key={i}
        className="font-mono text-mono-sm bg-surface-container-low border border-outline-variant px-1.5 py-0.5 rounded-sm text-on-surface"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    )
  );
}

function renderBlock(block: DocBlock, index: number): ReactNode {
  switch (block.type) {
    case 'h2':
      return (
        <h2
          key={index}
          id={block.id}
          className="scroll-mt-24 mt-gutter-xl pt-gutter-md border-t border-outline-variant font-headline text-headline-md text-on-surface"
        >
          {block.text}
        </h2>
      );
    case 'h3':
      return (
        <h3
          key={index}
          id={block.id}
          className="scroll-mt-24 mt-gutter-lg font-headline text-title-lg text-on-surface"
        >
          {block.text}
        </h3>
      );
    case 'p':
      return (
        <p key={index} className="font-body text-body-lg text-on-surface-variant leading-relaxed">
          {renderInline(block.text)}
        </p>
      );
    case 'list':
      return (
        <ul
          key={index}
          className="list-disc pl-5 flex flex-col gap-gutter-xs font-body text-body-lg text-on-surface-variant leading-relaxed"
        >
          {block.items.map((item) => (
            <li key={item}>{renderInline(item)}</li>
          ))}
        </ul>
      );
    case 'code':
      return <CodeBlock key={index} tabs={block.tabs} />;
    case 'callout':
      return (
        <div
          key={index}
          className={`my-gutter-sm p-gutter-md rounded-md border flex flex-col gap-1 ${
            block.tone === 'warning'
              ? 'bg-warning-container/50 border-warning/40'
              : 'bg-surface-container-low border-outline-variant'
          }`}
        >
          <span className="font-label text-label-md text-on-surface">{block.title}</span>
          <p className="font-body text-body-md text-on-surface-variant">{renderInline(block.text)}</p>
        </div>
      );
    case 'table':
      return (
        <div key={index} className="my-gutter-sm overflow-x-auto rounded-md border border-outline-variant">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                {block.head.map((h) => (
                  <th key={h} className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {block.rows.map((row) => (
                <tr key={row.join('|')}>
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className="px-gutter-md py-gutter-sm align-top font-body text-body-md text-on-surface-variant"
                    >
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    default:
      return null;
  }
}

function SidebarNav({ activeSlug, onNavigate }: { activeSlug: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Documentation" className="flex flex-col gap-gutter-lg">
      {DOC_GROUPS.map((group) => (
        <div key={group} className="flex flex-col gap-gutter-xs">
          <span className="px-gutter-sm font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
            {group}
          </span>
          <div className="flex flex-col">
            {DOC_PAGES.filter((p) => p.group === group).map((p) => {
              const active = p.slug === activeSlug;
              return (
                <Link
                  key={p.slug}
                  to={`/docs/${p.slug}`}
                  onClick={onNavigate}
                  className={`px-gutter-sm py-1.5 rounded font-body text-body-md transition-colors duration-state-change ${
                    active
                      ? 'bg-surface-container-low text-on-surface font-medium'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low/60'
                  }`}
                >
                  {p.title}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function DocsSearch({ onPick }: { onPick?: () => void }) {
  const [query, setQuery] = useState('');

  const index = useMemo(
    () =>
      DOC_PAGES.flatMap((page) => [
        { page, id: '', label: page.title, text: `${page.title} ${page.description}` },
        ...page.blocks
          .filter((b): b is Extract<DocBlock, { type: 'h2' | 'h3' }> => b.type === 'h2' || b.type === 'h3')
          .map((b) => ({ page, id: b.id, label: b.text, text: b.text })),
      ]),
    []
  );

  const q = query.trim().toLowerCase();
  const results = q ? index.filter((entry) => entry.text.toLowerCase().includes(q)).slice(0, 7) : [];

  return (
    <div className="relative">
      <div className="flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface-container-lowest">
        <Search className="w-4 h-4 text-on-surface-variant shrink-0" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search docs"
          aria-label="Search documentation"
          className="w-full bg-transparent font-body text-body-md text-on-surface placeholder:text-outline focus:outline-none"
        />
      </div>

      {q && (
        <div className="absolute z-20 left-0 right-0 mt-1 rounded-md border border-outline-variant bg-surface-container-lowest shadow-md overflow-hidden">
          {results.length === 0 ? (
            <p className="px-gutter-md py-gutter-sm font-body text-body-sm text-on-surface-variant">
              No results for &quot;{query}&quot;
            </p>
          ) : (
            results.map((r) => (
              <Link
                key={`${r.page.slug}-${r.id}-${r.label}`}
                to={`/docs/${r.page.slug}${r.id ? `#${r.id}` : ''}`}
                onClick={() => {
                  setQuery('');
                  onPick?.();
                }}
                className="flex flex-col px-gutter-md py-gutter-sm hover:bg-surface-container-low transition-colors duration-state-change"
              >
                <span className="font-body text-body-md text-on-surface">{r.label}</span>
                <span className="font-body text-body-sm text-on-surface-variant">{r.page.title}</span>
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function DocsView({ page }: { page: DocPage }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeId, setActiveId] = useState<string>('');

  const headings = page.blocks.filter(
    (b): b is Extract<DocBlock, { type: 'h2' | 'h3' }> => b.type === 'h2' || b.type === 'h3'
  );

  const pageIndex = DOC_PAGES.findIndex((p) => p.slug === page.slug);
  const prev = pageIndex > 0 ? DOC_PAGES[pageIndex - 1] : undefined;
  const next = pageIndex < DOC_PAGES.length - 1 ? DOC_PAGES[pageIndex + 1] : undefined;

  useEffect(() => {
    setMobileOpen(false);
    setActiveId('');
    const els = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => el !== null);
    if (els.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) setActiveId(visible[0].target.id);
      },
      { rootMargin: '-96px 0px -65% 0px', threshold: 0 }
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.slug]);

  return (
    <div className="pt-12 md:pt-16">
      {/* Mobile docs bar */}
      <div className="lg:hidden sticky top-12 z-20 bg-surface-container-lowest border-b border-outline-variant">
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
          className="w-full flex items-center justify-between px-gutter-md py-gutter-sm font-label text-label-md text-on-surface cursor-pointer"
        >
          <span className="flex items-center gap-gutter-sm">
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            Docs menu
          </span>
          <span className="text-on-surface-variant">{page.title}</span>
        </button>
        {mobileOpen && (
          <div className="px-gutter-md pb-gutter-md max-h-[70vh] overflow-y-auto flex flex-col gap-gutter-md">
            <DocsSearch onPick={() => setMobileOpen(false)} />
            <SidebarNav activeSlug={page.slug} onNavigate={() => setMobileOpen(false)} />
          </div>
        )}
      </div>

      <div className="max-w-[88rem] mx-auto flex">
        {/* Left sidebar */}
        <aside className="hidden lg:block w-72 shrink-0 border-r border-outline-variant">
          <div className="sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto p-gutter-lg flex flex-col gap-gutter-lg">
            <DocsSearch />
            <SidebarNav activeSlug={page.slug} />
          </div>
        </aside>

        {/* Article */}
        <article className="flex-1 min-w-0 px-gutter-md md:px-gutter-xl lg:px-16 py-gutter-xl">
          <div className="max-w-3xl flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                {page.group}
              </span>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                {page.title}
              </h1>
              <p className="font-body text-body-lg text-on-surface-variant">{page.description}</p>
            </div>

             {page.slug === 'introduction' && (
              <section className="my-8 p-6 md:p-8 rounded-lg border border-tertiary/30 bg-tertiary-container">
                <h2 className="font-headline text-title-lg text-on-tertiary-container">Follow a request through Detent</h2>
                <ol className="grid sm:grid-cols-2 gap-5 mt-6">
                  {[
                    ['Request', 'An agent proposes an action.'],
                    ['Verify', 'Read fresh records and evaluate the policy.'],
                    ['Review', 'A person reviews actions above the approval limit.'],
                    ['Execute and prove', 'Re-check state, reserve the resource, and sign the outcome.'],
                  ].map(([title, text]) => <li key={title}><strong>{title}</strong><p className="mt-1 text-body-sm">{text}</p></li>)}
                </ol>
                <div className="flex flex-wrap gap-5 mt-6">
                  <Link className="underline font-title" to="/docs/quickstart">Run your first request ?</Link>
                  <Link className="underline font-title" to="/docs/approvals-rollback">Understand approvals ?</Link>
                </div>
              </section>
            )}
            {page.blocks.map((block, i) => renderBlock(block, i))}

            {/* Prev / next */}
            <div className="mt-gutter-xl pt-gutter-lg border-t border-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              {prev ? (
                <Link
                  to={`/docs/${prev.slug}`}
                  className="group p-gutter-md rounded-md border border-outline-variant hover:bg-surface-container-low transition-colors duration-state-change flex flex-col gap-1"
                >
                  <span className="flex items-center gap-1 font-label text-label-sm text-on-surface-variant">
                    <ChevronLeft className="w-3.5 h-3.5" /> Previous
                  </span>
                  <span className="font-title text-title-md text-on-surface">{prev.title}</span>
                </Link>
              ) : (
                <span />
              )}
              {next && (
                <Link
                  to={`/docs/${next.slug}`}
                  className="group p-gutter-md rounded-md border border-outline-variant hover:bg-surface-container-low transition-colors duration-state-change flex flex-col gap-1 sm:items-end sm:text-right"
                >
                  <span className="flex items-center gap-1 font-label text-label-sm text-on-surface-variant">
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                  <span className="font-title text-title-md text-on-surface">{next.title}</span>
                </Link>
              )}
            </div>

            <p className="pt-gutter-md font-body text-body-sm text-on-surface-variant">
              Need a pilot key or a VPC walkthrough?{' '}
              <Link to="/signup" className="text-primary underline">
                Request early access
              </Link>
              .
            </p>
          </div>
        </article>

        {/* Right: on this page */}
        <aside className="hidden xl:block w-64 shrink-0">
          <div className="sticky top-16 p-gutter-lg pt-gutter-xl flex flex-col gap-gutter-sm">
            {headings.length > 0 && (
              <>
                <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                  On this page
                </span>
                <ul className="flex flex-col gap-gutter-xs border-l border-outline-variant">
                  {headings.map((h) => {
                    const active = h.id === activeId;
                    return (
                      <li key={h.id}>
                        <a
                          href={`#${h.id}`}
                          className={`block -ml-px pl-gutter-md py-0.5 border-l font-body text-body-sm transition-colors duration-state-change ${
                            active
                              ? 'border-primary text-on-surface'
                              : 'border-transparent text-on-surface-variant hover:text-on-surface'
                          } ${h.type === 'h3' ? 'pl-8' : ''}`}
                        >
                          {h.text}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export function DocsPage() {
  const { slug } = useParams<{ slug: string }>();
  const page = getDocPage(slug);

  if (!page) {
    return <Navigate to="/docs/introduction" replace />;
  }

  return <DocsView page={page} />;
}
