import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';

const NAV_LINKS = [
  { to: '/platform', label: 'Platform' },
  { to: '/features', label: 'Features' },
  { to: '/resources', label: 'Resources' },
  { to: '/careers', label: 'Careers' },
  { to: '/about', label: 'About Us' },
];

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="fixed top-0 inset-x-0 z-30 bg-surface-container-lowest/95 backdrop-blur-sm border-b border-outline-variant">
      {/* Desktop Header */}
      <div className="hidden md:flex max-w-7xl mx-auto px-gutter-xl py-gutter-md items-center justify-between gap-gutter-lg">
        <Link to="/" className="flex items-center gap-gutter-sm shrink-0">
          <img
            src="/images/logoD.jpg"
            alt="Detent logo"
            className="w-8 h-8 rounded object-cover shrink-0 border border-outline-variant"
          />
          <span className="font-headline text-title-lg text-on-surface tracking-tight">
            Detent
          </span>
        </Link>

        <nav aria-label="Site navigation" className="flex items-center gap-gutter-xl">
          {NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `font-label text-label-lg transition-colors duration-state-change ease-state-change ${
                  isActive
                    ? 'text-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-gutter-sm shrink-0">
          <Link
            to="/login"
            className="px-gutter-md py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change ease-state-change"
          >
            Log in
          </Link>
          <Link
            to="/signup"
            className="px-gutter-md py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change ease-state-change"
          >
            Request Access
          </Link>
        </div>
      </div>

      {/* Mobile Header */}
      <div className="flex md:hidden items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm">
        <Link
          to="/"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-gutter-sm"
        >
          <img
            src="/images/logoD.jpg"
            alt="Detent logo"
            className="w-8 h-8 rounded object-cover shrink-0 border border-outline-variant"
          />
          <span className="font-headline text-title-md text-on-surface">
            Detent
          </span>
        </Link>

        <div className="flex items-center gap-gutter-sm">
          <Link
            to="/login"
            onClick={() => setMobileMenuOpen(false)}
            className="px-gutter-sm py-gutter-xs rounded bg-surface-container-lowest text-on-surface border border-outline-variant font-label text-label-md"
          >
            Log in
          </Link>
          <Link
            to="/signup"
            onClick={() => setMobileMenuOpen(false)}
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
          className="md:hidden bg-surface-container-lowest border-t border-outline-variant px-gutter-md py-gutter-md flex flex-col gap-gutter-xs shadow-sm"
        >
          <NavLink
            to="/"
            end
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              `px-gutter-sm py-gutter-sm rounded font-label text-label-lg ${
                isActive
                  ? 'bg-surface-container-low text-primary'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
              }`
            }
          >
            Home
          </NavLink>
          {NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `px-gutter-sm py-gutter-sm rounded font-label text-label-lg ${
                  isActive
                    ? 'bg-surface-container-low text-primary'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}
