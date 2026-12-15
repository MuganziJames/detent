import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Menu, X } from 'lucide-react';
import { DetentLogo } from './DetentLogo';

type MenuKey = 'product' | 'solutions' | 'resources' | 'company' | null;

const PRODUCT_COLUMNS = [
  {
    heading: 'Intercept',
    items: [
      {
        title: 'MCP Reverse Proxy',
        desc: 'One-line URL drop-in for MCP servers',
        to: '/docs/mcp-proxy',
      },
      {
        title: 'SDK Middleware',
        desc: 'TypeScript & Python detent.guard()',
        to: '/docs/mcp-proxy',
      },
      {
        title: 'HTTP Egress Proxy',
        desc: 'Network-layer guard for third-party agents',
        to: '/platform#architecture',
      },
    ],
  },
  {
    heading: 'Verify',
    items: [
      {
        title: 'Policy-as-Code Engine',
        desc: 'Deterministic CEL rules over fresh state',
        to: '/features#policy-engine',
      },
      {
        title: 'Prompt-Injection Firewall',
        desc: 'Field-level provenance & keyed-HMAC verification',
        to: '/features#injection-firewall',
      },
    ],
  },
  {
    heading: 'Control',
    items: [
      {
        title: 'Human Approvals',
        desc: 'HOLD queue with Slack & Approve Payout',
        to: '/features#human-approvals',
      },
      {
        title: 'Compensating Rollback',
        desc: 'One-click undo for ERP & payment commits',
        to: '/docs/approvals-rollback',
      },
    ],
  },
  {
    heading: 'Prove',
    items: [
      {
        title: 'Cryptographic Audit Ledger',
        desc: 'SHA-256 hash-chained compliance logs',
        to: '/features#audit-ledger',
      },
      {
        title: 'Policy Simulator (detent sim)',
        desc: 'Replay past traces before deploying',
        to: '/platform#comparison',
      },
    ],
  },
];

const SOLUTIONS_INDUSTRIES = [
  { title: 'Fintech & Banking', desc: 'Refund caps, wires & ledger rollbacks', to: '/solutions/fintech' },
  { title: 'Insurance & Claims', desc: 'Autonomous payout limits & fraud checks', to: '/solutions/insurance' },
  { title: 'Healthcare Revenue Cycle', desc: 'HIPAA-safe prior-auth & billing guards', to: '/solutions/healthcare' },
  { title: 'Enterprise Procurement', desc: 'PO thresholds & vendor allowlists', to: '/solutions/procurement' },
];

const SOLUTIONS_ROLES = [
  { title: 'For Engineering & AI Teams', desc: 'Zero-ripout MCP proxy & TypeScript SDK', to: '/docs' },
  { title: 'For CISOs & Security', desc: 'VPC deployment, provenance checks & signed proofs', to: '/security' },
  { title: 'For CFOs & Risk Leaders', desc: 'Hard dollar caps & one-click approvals', to: '/features' },
];

const RESOURCES_DOCS = [
  { title: 'Architecture & Spec', desc: 'Stateful pre-flight & durable execution pipeline', to: '/docs/introduction' },
  { title: 'MCP Reverse Proxy Guide', desc: 'JSON-RPC drop-in & SDK middleware', to: '/docs/mcp-proxy' },
  { title: 'Policy-as-Code Syntax', desc: 'YAML rules, caps & velocity breakers', to: '/docs/policies' },
  { title: 'VPC Security & Latency', desc: 'Sidecar specs & fail-closed guarantees', to: '/docs/deployment' },
];

const RESOURCES_RESEARCH = [
  {
    title: 'Why Stateless Agent Gateways Break on Financial Workflows',
    desc: 'Report · 8 min read',
    to: '/research/agent-liability-gap',
  },
  {
    title: 'Designing Freshness-Bounded State Snapshots',
    desc: 'Architecture · 6 min read',
    to: '/research/mcp-gateway-deployment',
  },
  {
    title: 'Independently Verifiable Decision Records for AI',
    desc: 'Compliance · 5 min read',
    to: '/research/soc2-hipaa-ai-audits',
  },
  {
    title: 'View All Field Notes',
    desc: 'Browse reports, guides & checklists',
    to: '/research',
  },
];

const COMPANY_LINKS = [
  { title: 'About Detent', desc: 'Mission, metaphor & founding principles', to: '/about' },
  { title: 'Security & Trust', desc: 'Deployment topology & zero-training policy', to: '/security' },
  { title: 'Careers', desc: 'Open roles & early hiring interest', to: '/careers' },
  { title: 'Request Access', desc: 'Join the early access cohort', to: '/signup' },
];

export function Navbar() {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeAll = () => {
    setOpenMenu(null);
    setMobileMenuOpen(false);
  };

  return (
    <header
      className="fixed top-0 inset-x-0 z-40 bg-surface-container-lowest/95 backdrop-blur-sm border-b border-outline-variant"
      onMouseLeave={() => setOpenMenu(null)}
    >
      {/* Desktop Header */}
      <div className="hidden md:flex max-w-7xl mx-auto px-gutter-xl h-16 items-center justify-between gap-gutter-lg relative">
        <Link to="/" onClick={closeAll} className="flex items-center gap-gutter-sm shrink-0">
          <DetentLogo className="w-8 h-8" />
          <span className="font-headline text-title-lg text-on-surface tracking-tight">
            Detent
          </span>
        </Link>

        {/* 4-Item Sierra-Style Mega-Menu Trigger Bar */}
        <nav aria-label="Site navigation" className="flex items-center gap-gutter-lg h-full">
          {(
            [
              { key: 'product', label: 'Product', to: '/platform' },
              { key: 'solutions', label: 'Solutions', to: '/solutions/fintech' },
              { key: 'resources', label: 'Resources', to: '/docs' },
              { key: 'company', label: 'Company', to: '/about' },
            ] as const
          ).map((item) => {
            const isOpen = openMenu === item.key;
            return (
              <div
                key={item.key}
                className="h-full flex items-center"
                onMouseEnter={() => setOpenMenu(item.key)}
              >
                <Link
                  to={item.to}
                  onClick={closeAll}
                  className={`inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded font-label text-label-lg transition-colors duration-state-change ${
                    isOpen
                      ? 'text-primary bg-surface-container-low'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span>{item.label}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-state-change ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </Link>
              </div>
            );
          })}
          <Link
            to="/docs"
            onClick={closeAll}
            onMouseEnter={() => setOpenMenu(null)}
            className="inline-flex items-center px-gutter-sm py-gutter-xs rounded font-label text-label-lg text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
          >
            Docs
          </Link>
        </nav>

        <div className="flex items-center gap-gutter-sm shrink-0">
          <Link
            to="/login"
            onClick={closeAll}
            className="px-gutter-md py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change"
          >
            Log in
          </Link>
          <Link
            to="/signup"
            onClick={closeAll}
            className="px-gutter-md py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change"
          >
            Request Access
          </Link>
        </div>

        {/* Mega-Menu Dropdown Panel */}
        {openMenu && (
          <div className="absolute left-gutter-xl right-gutter-xl top-full pt-2">
            <div className="rounded-lg bg-surface-container-lowest border border-outline-variant shadow-lg p-gutter-lg">
              {openMenu === 'product' && (
                <div className="grid grid-cols-4 gap-gutter-lg">
                  {PRODUCT_COLUMNS.map((col) => (
                    <div key={col.heading} className="flex flex-col gap-gutter-sm">
                      <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider px-gutter-sm">
                        {col.heading}
                      </span>
                      <div className="flex flex-col gap-gutter-xs">
                        {col.items.map((entry) => (
                          <Link
                            key={entry.title}
                            to={entry.to}
                            onClick={closeAll}
                            className="p-gutter-sm rounded hover:bg-surface-container-low transition-colors duration-state-change flex flex-col gap-0.5"
                          >
                            <span className="font-title text-title-md text-on-surface">
                              {entry.title}
                            </span>
                            <span className="font-body text-body-sm text-on-surface-variant">
                              {entry.desc}
                            </span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {openMenu === 'solutions' && (
                <div className="grid grid-cols-2 gap-gutter-xl max-w-4xl">
                  <div className="flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider px-gutter-sm">
                      By Industry
                    </span>
                    <div className="flex flex-col gap-gutter-xs">
                      {SOLUTIONS_INDUSTRIES.map((entry) => (
                        <Link
                          key={entry.title}
                          to={entry.to}
                          onClick={closeAll}
                          className="p-gutter-sm rounded hover:bg-surface-container-low transition-colors duration-state-change flex flex-col gap-0.5"
                        >
                          <span className="font-title text-title-md text-on-surface">
                            {entry.title}
                          </span>
                          <span className="font-body text-body-sm text-on-surface-variant">
                            {entry.desc}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider px-gutter-sm">
                      By Role
                    </span>
                    <div className="flex flex-col gap-gutter-xs">
                      {SOLUTIONS_ROLES.map((entry) => (
                        <Link
                          key={entry.title}
                          to={entry.to}
                          onClick={closeAll}
                          className="p-gutter-sm rounded hover:bg-surface-container-low transition-colors duration-state-change flex flex-col gap-0.5"
                        >
                          <span className="font-title text-title-md text-on-surface">
                            {entry.title}
                          </span>
                          <span className="font-body text-body-sm text-on-surface-variant">
                            {entry.desc}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {openMenu === 'resources' && (
                <div className="grid grid-cols-2 gap-gutter-xl max-w-4xl">
                  <div className="flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider px-gutter-sm">
                      Developer Docs (/docs)
                    </span>
                    <div className="flex flex-col gap-gutter-xs">
                      {RESOURCES_DOCS.map((entry) => (
                        <Link
                          key={entry.title}
                          to={entry.to}
                          onClick={closeAll}
                          className="p-gutter-sm rounded hover:bg-surface-container-low transition-colors duration-state-change flex flex-col gap-0.5"
                        >
                          <span className="font-title text-title-md text-on-surface">
                            {entry.title}
                          </span>
                          <span className="font-body text-body-sm text-on-surface-variant">
                            {entry.desc}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider px-gutter-sm">
                      Research &amp; Field Notes (/research)
                    </span>
                    <div className="flex flex-col gap-gutter-xs">
                      {RESOURCES_RESEARCH.map((entry) => (
                        <Link
                          key={entry.title}
                          to={entry.to}
                          onClick={closeAll}
                          className="p-gutter-sm rounded hover:bg-surface-container-low transition-colors duration-state-change flex flex-col gap-0.5"
                        >
                          <span className="font-title text-title-md text-on-surface">
                            {entry.title}
                          </span>
                          <span className="font-body text-body-sm text-on-surface-variant">
                            {entry.desc}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {openMenu === 'company' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
                  {COMPANY_LINKS.map((entry) => (
                    <Link
                      key={entry.title}
                      to={entry.to}
                      onClick={closeAll}
                      className="p-gutter-sm rounded hover:bg-surface-container-low transition-colors duration-state-change flex flex-col gap-0.5"
                    >
                      <span className="font-title text-title-md text-on-surface">
                        {entry.title}
                      </span>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        {entry.desc}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Header */}
      <div className="flex md:hidden items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm">
        <Link to="/" onClick={closeAll} className="flex items-center gap-gutter-sm">
          <DetentLogo className="w-8 h-8" />
          <span className="font-headline text-title-md text-on-surface">Detent</span>
        </Link>

        <div className="flex items-center gap-gutter-sm">
          <Link
            to="/login"
            onClick={closeAll}
            className="px-gutter-sm py-gutter-xs rounded bg-surface-container-lowest text-on-surface border border-outline-variant font-label text-label-md"
          >
            Log in
          </Link>
          <Link
            to="/signup"
            onClick={closeAll}
            className="px-gutter-sm py-gutter-xs rounded bg-primary text-on-primary font-label text-label-md"
          >
            Access
          </Link>
          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex items-center justify-center w-8 h-8 rounded bg-surface-container-lowest text-on-surface border border-outline-variant"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden max-h-[80vh] overflow-y-auto bg-surface-container-lowest border-t border-outline-variant px-gutter-md py-gutter-md flex flex-col gap-gutter-md shadow-sm"
        >
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
              Product
            </span>
            <Link to="/platform" onClick={closeAll} className="py-1 font-label text-label-lg text-on-surface">
              Platform Overview
            </Link>
            <Link to="/features" onClick={closeAll} className="py-1 font-label text-label-lg text-on-surface">
              Features &amp; Capabilities
            </Link>
            <Link to="/docs" onClick={closeAll} className="py-1 font-label text-label-lg text-on-surface">
              Developer Docs
            </Link>
          </div>

          <div className="flex flex-col gap-gutter-xs border-t border-outline-variant pt-gutter-sm">
            <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
              Solutions
            </span>
            {SOLUTIONS_INDUSTRIES.map((ind) => (
              <Link key={ind.to} to={ind.to} onClick={closeAll} className="py-1 font-body text-body-md text-on-surface">
                {ind.title}
              </Link>
            ))}
          </div>

          <div className="flex flex-col gap-gutter-xs border-t border-outline-variant pt-gutter-sm">
            <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
              Resources &amp; Company
            </span>
            <Link to="/research" onClick={closeAll} className="py-1 font-body text-body-md text-on-surface">
              Research &amp; Field Notes
            </Link>
            <Link to="/security" onClick={closeAll} className="py-1 font-body text-body-md text-on-surface">
              Security &amp; Trust
            </Link>
            <Link to="/about" onClick={closeAll} className="py-1 font-body text-body-md text-on-surface">
              About Detent
            </Link>
            <Link to="/careers" onClick={closeAll} className="py-1 font-body text-body-md text-on-surface">
              Careers
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
