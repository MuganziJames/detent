import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="bg-surface-container-lowest border-t border-outline-variant">
      {/* Desktop Multi-Column Enterprise Footer */}
      <div className="hidden md:block max-w-7xl mx-auto px-gutter-xl py-section">
        <div className="grid grid-cols-5 gap-gutter-xl">
          <div className="col-span-2 flex flex-col gap-gutter-sm">
            <Link to="/" className="flex items-center gap-gutter-sm w-fit">
              <img
                src="/images/logoD.jpg"
                alt="Detent logo"
                className="w-7 h-7 rounded object-cover shrink-0 border border-outline-variant"
              />
              <span className="font-headline text-title-md text-on-surface">
                Detent
              </span>
            </Link>
            <p className="font-body text-body-sm text-on-surface-variant max-w-xs">
              Deterministic guardrails and transaction auditing for enterprise AI.
            </p>
            <p className="font-body text-body-sm text-outline pt-gutter-xs">
              © 2026 Detent Inc. All rights reserved.
            </p>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-on-surface">Platform</span>
            <Link
              to="/platform"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Overview
            </Link>
            <Link
              to="/features"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Features
            </Link>
            <Link
              to="/platform#deployment"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Security
            </Link>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-on-surface">Resources</span>
            <Link
              to="/resources"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Research
            </Link>
            <Link
              to="/resources#documentation"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Documentation
            </Link>
            <Link
              to="/platform#deployment"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Compliance
            </Link>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-on-surface">Company</span>
            <Link
              to="/about"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              About Us
            </Link>
            <Link
              to="/careers"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Careers
            </Link>
            <a
              href="#privacy"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Privacy
            </a>
            <a
              href="#terms"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              Terms
            </a>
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
          <Link to="/resources" className="font-label text-label-sm text-on-surface-variant">
            Resources
          </Link>
          <Link to="/careers" className="font-label text-label-sm text-on-surface-variant">
            Careers
          </Link>
          <Link to="/about" className="font-label text-label-sm text-on-surface-variant">
            About Us
          </Link>
        </div>
        <span className="font-body text-body-sm text-on-surface-variant">
          © 2026 Detent Inc. • Security • Privacy • Terms
        </span>
      </div>
    </footer>
  );
}
