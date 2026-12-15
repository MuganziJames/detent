import type { ReactNode } from 'react';
import type { ExecutionOutcome } from '../lib/api';
import { amountOf, money, plainReason, plainStatus, shortRef, toneClass } from '../lib/plain';

export function PageHeader({ title, subtitle, action }: { title: string; subtitle: string; action?: ReactNode }) {
  return (
    <div className="pb-gutter-lg border-b border-outline-variant flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
      <div>
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">{title}</h1>
        <p className="font-body text-body-md text-on-surface-variant max-w-2xl">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`p-gutter-lg rounded-lg bg-surface-container-lowest border border-outline-variant ${className}`}>
      {children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string | number; hint: string }) {
  return (
    <Card>
      <span className="font-label text-label-sm text-on-surface-variant">{label}</span>
      <p className="font-headline text-headline-md text-on-surface tabular-nums pt-1">{value}</p>
      <p className="font-body text-body-sm text-on-surface-variant">{hint}</p>
    </Card>
  );
}

export function StatusPill({ e }: { e: ExecutionOutcome }) {
  const s = plainStatus(e);
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${toneClass[s.tone]}`}>
      {s.label}
    </span>
  );
}

export function ActivityRow({ e, onClick }: { e: ExecutionOutcome; onClick?: () => void }) {
  const amt = amountOf(e);
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left flex items-center justify-between gap-gutter-md py-gutter-sm border-b border-outline-variant last:border-0 cursor-pointer hover:bg-surface-container-low px-gutter-xs rounded"
    >
      <div className="min-w-0">
        <p className="font-title text-title-sm text-on-surface truncate">
          {e.tool === "refunds.issue_refund" ? "Refund" : "Payout"} {shortRef(e.execution_id)}
          {amt !== null && <span className="text-on-surface-variant"> · {money(amt)}</span>}
        </p>
        <p className="font-body text-body-sm text-on-surface-variant truncate">{plainReason(e.reason_codes)}</p>
      </div>
      <StatusPill e={e} />
    </button>
  );
}

export function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="p-gutter-xl rounded-md bg-surface-container-lowest border border-outline-variant text-center flex flex-col gap-gutter-xs">
      <p className="font-title text-title-md text-on-surface">{title}</p>
      <p className="font-body text-body-sm text-on-surface-variant">{text}</p>
    </div>
  );
}

export function OfflineNotice() {
  return (
    <div className="p-gutter-sm rounded bg-warning-container text-on-warning-container font-body text-body-sm">
      We cannot reach the Detent service right now. Showing the last information we have. Please try again shortly.
    </div>
  );
}

export const primaryBtn =
  'px-gutter-md py-gutter-sm rounded bg-tertiary text-on-tertiary hover:bg-on-tertiary-container font-label text-label-md cursor-pointer disabled:opacity-50';
export const ghostBtn =
  'px-gutter-md py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-md cursor-pointer disabled:opacity-50';
