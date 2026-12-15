import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { BarChart3, CheckSquare, History, LayoutDashboard, Plug, Settings, ShieldCheck } from 'lucide-react';
import { DetentLogo } from './DetentLogo';
import { checkBackendHealth } from '../lib/api';

const CONSOLE_NAV = [
  { to: '/console', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/console/activity', label: 'Activity', icon: History, end: false },
  { to: '/console/approvals', label: 'Approvals', icon: CheckSquare, end: false },
  { to: '/console/rules', label: 'Safety Rules', icon: ShieldCheck, end: false },
  { to: '/console/apps', label: 'Connected Apps', icon: Plug, end: false },
  { to: '/console/reports', label: 'Reports', icon: BarChart3, end: false },
  { to: '/console/settings', label: 'Settings', icon: Settings, end: false },
];

export function ConsoleLayout({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    checkBackendHealth().then(setOnline);
  }, []);

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col md:flex-row">
      {/* Desktop 240px Left Navigation Rail */}
      <aside className="hidden md:flex w-60 shrink-0 flex-col justify-between bg-surface-container-lowest border-r border-outline-variant p-gutter-md sticky top-0 h-screen">
        <div className="flex flex-col gap-gutter-lg">
          <Link to="/" className="flex items-center gap-gutter-sm px-gutter-sm py-1">
            <DetentLogo className="w-7 h-7" />
            <span className="font-headline text-title-md text-on-surface">Detent</span>
          </Link>

          <nav aria-label="Console navigation" className="flex flex-col gap-1">
            {CONSOLE_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-gutter-sm px-gutter-sm py-gutter-sm rounded font-label text-label-md transition-colors duration-state-change ${
                      isActive
                        ? 'bg-tertiary-container text-on-tertiary-container'
                        : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="p-gutter-sm rounded bg-surface border border-outline-variant flex items-center justify-between">
          <span className="font-label text-label-sm text-on-surface-variant">System status</span>
          <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface">
            <span
              className={`w-2 h-2 rounded-full ${
                online === true ? 'bg-success' : online === false ? 'bg-warning' : 'bg-outline'
              }`}
            />
            {online === true ? 'Live' : online === false ? 'Offline' : 'Checking'}
          </span>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 bg-surface-container-lowest border-b border-outline-variant px-gutter-md py-gutter-sm flex items-center justify-between">
        <Link to="/" className="flex items-center gap-gutter-sm">
          <DetentLogo className="w-7 h-7" />
          <span className="font-headline text-title-md text-on-surface">Detent</span>
        </Link>
        <span className="inline-flex items-center gap-gutter-sm font-label text-label-sm text-on-surface-variant">
          <Link to="/console/reports" aria-label="Reports"><BarChart3 className="w-4 h-4" /></Link>
          <Link to="/console/settings" aria-label="Settings"><Settings className="w-4 h-4" /></Link>
          <span className={`w-2 h-2 rounded-full ${online ? 'bg-success' : 'bg-warning'}`} />
          {online ? 'Live' : 'Offline'}
        </span>
      </header>

      {/* Fluid Main Workspace */}
      <main className="flex-1 min-w-0 p-gutter-md md:p-gutter-lg pb-24 md:pb-gutter-lg">
        <div className="w-full max-w-[1440px] mx-auto">{children}</div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile console navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface-container-lowest border-t border-outline-variant flex overflow-x-auto"
      >
        {CONSOLE_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `min-w-20 flex-1 flex flex-col items-center justify-center py-3 gap-0.5 font-label text-label-sm ${
                  isActive ? 'text-tertiary' : 'text-on-surface-variant'
                }`
              }
            >
              <Icon className="w-4 h-4" />
              <span>{item.label.split(' ')[0]}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

