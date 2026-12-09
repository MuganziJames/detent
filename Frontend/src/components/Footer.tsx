import { Link } from 'react-router-dom';
import { DetentLogo } from './DetentLogo';

export function Footer() {
  return (
    <footer className="bg-surface-container-lowest border-t border-outline-variant">
      {/* Desktop Multi-Column Enterprise Footer */}
      <div className="hidden md:block max-w-7xl mx-auto px-gutter-xl py-section">
        <div className="grid grid-cols-5 gap-gutter-xl">
          <div className="col-span-2 flex flex-col gap-gutter-sm">
            <Link to="/" className="flex items-center gap-gutter-sm w-fit">
              <DetentLogo className="w-7 h-7" />
              <span className="font-headline text-title-md text-on-surface">Detent</span>
            </Link>
            <p className="font-body text-body-sm text-on-surface-variant max-w-xs">
              Transaction execution infrastructure for autonomous AI: stateful verification,
              durable coordination, and verifiable decision records.
            </p>
            <p className="font-body text-body-sm text-outline pt-gutter-xs">
              © 2026 Detent Inc. All rights reserved.
            </p>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-on-surface">Product</span>
            <Link
              to="/platform"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Platform
            </Link>
            <Link
              to="/features"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Features
            </Link>
            <Link
              to="/solutions/fintech"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Solutions
            </Link>
            <Link
              to="/security"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Security &amp; Trust
            </Link>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-on-surface">Resources</span>
            <Link
              to="/docs"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Developer Docs
            </Link>
            <Link
              to="/research"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Research &amp; Field Notes
            </Link>
            <Link
              to="/research/agent-liability-gap"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Stateless Gateways Report
            </Link>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-on-surface">Company</span>
            <Link
              to="/about"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              About Detent
            </Link>
            <Link
              to="/careers"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Careers
            </Link>
            <Link
              to="/signup"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Request Access
            </Link>
            <Link
              to="/security#privacy"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Zero-Training Privacy
            </Link>
          </div>
        </div>
      </div>

      {/* Mobile Compact Footer */}
      <div className="md:hidden px-gutter-md py-gutter-lg flex flex-col items-center gap-gutter-sm text-center">
        <div className="flex flex-wrap items-center justify-center gap-x-gutter-md gap-y-gutter-xs">
          <Link to="/platform" className="font-label text-label-sm text-on-surface-variant">
            Platform
          </Link>
          <Link to="/features" className="font-label text-label-sm text-on-surface-variant">
            Features
          </Link>
          <Link to="/docs" className="font-label text-label-sm text-on-surface-variant">
            Docs
          </Link>
          <Link to="/research" className="font-label text-label-sm text-on-surface-variant">
            Research
          </Link>
          <Link to="/security" className="font-label text-label-sm text-on-surface-variant">
            Security
          </Link>
          <Link to="/about" className="font-label text-label-sm text-on-surface-variant">
            About
          </Link>
        </div>
        <span className="font-body text-body-sm text-on-surface-variant">
          © 2026 Detent Inc. · Security · Privacy · Zero-Training Guarantee
        </span>
      </div>
    </footer>
  );
}
