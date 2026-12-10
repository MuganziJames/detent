import type { ExecutionOutcome } from './api';

export type Tone = 'good' | 'wait' | 'bad' | 'neutral';

export function plainStatus(e: ExecutionOutcome): { label: string; detail: string; tone: Tone } {
  switch (e.state) {
    case 'COMMITTED':
      return { label: 'Paid', detail: 'Checked and sent successfully.', tone: 'good' };
    case 'AWAITING_APPROVAL':
      return { label: 'Needs your approval', detail: 'Above the automatic limit. A person must decide.', tone: 'wait' };
    case 'DENIED':
    case 'REJECTED':
      return { label: 'Stopped', detail: 'Blocked because it broke a rule.', tone: 'bad' };
    case 'UNKNOWN_OUTCOME':
      return { label: 'Being double-checked', detail: 'We are confirming what happened. No duplicate payment will be made.', tone: 'wait' };
    default:
      return { label: 'In progress', detail: 'Being checked right now.', tone: 'neutral' };
  }
}

export function plainReason(codes?: string[]): string {
  const c = (codes ?? []).join(' ');
  if (!c || c.includes('policy_passed')) return 'Everything checked out.';
  if (c.includes('bounded_autonomy_ceiling')) return 'The amount is above your automatic approval limit.';
  if (c.includes('stale')) return 'Our data about this payment was out of date, so we stopped to be safe.';
  if (c.includes('cross_system')) return 'The invoice details did not match your records.';
  if (c.includes('vendor_30d')) return 'This vendor reached the 30 day spending limit.';
  return 'It did not pass one of your safety rules.';
}

function findKey(obj: unknown, key: string): unknown {
  if (!obj || typeof obj !== 'object') return undefined;
  const o = obj as Record<string, unknown>;
  if (key in o) return o[key];
  for (const v of Object.values(o)) {
    const r = findKey(v, key);
    if (r !== undefined) return r;
  }
  return undefined;
}

export function amountOf(e: ExecutionOutcome): number | null {
  const raw = e.decision_receipt?.canonicalJson;
  if (!raw) return null;
  try {
    const v = findKey(JSON.parse(raw), 'amount_minor');
    return typeof v === 'number' ? v / 100 : null;
  } catch {
    return null;
  }
}

export function money(n: number | null): string {
  if (n === null) return '';
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}

export function shortRef(id: string): string {
  return '#' + id.replace('exec_', '').slice(0, 6).toUpperCase();
}

export const toneClass: Record<Tone, string> = {
  good: 'bg-success-container text-on-success-container',
  wait: 'bg-warning-container text-on-warning-container',
  bad: 'bg-error-container text-on-error-container',
  neutral: 'bg-surface-container text-on-surface-variant',
};
