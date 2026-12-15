import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { ActivityRow, Card, OfflineNotice, PageHeader, Stat, ghostBtn, primaryBtn } from '../components/ConsoleUI';
import { executeTool, getBudgets, type BudgetBucket, type ExecutionOutcome } from '../lib/api';
import { amountOf, money, plainStatus, shortRef } from '../lib/plain';
import { useExecutions } from '../lib/useExecutions';

interface Preset {
  label: string;
  hint: string;
  tool: 'payouts.disburse_invoice' | 'refunds.issue_refund';
  invoice_id: string;
  recipient: string;
  amount_minor: number;
  primary?: boolean;
}

const PRESETS: Preset[] = [
  {
    label: 'Safe $150 refund',
    hint: 'Passes every check and can be reversed later',
    tool: 'refunds.issue_refund',
    invoice_id: 'inv_1001',
    recipient: 'vendor_acme_01',
    amount_minor: 15000,
    primary: true,
  },
  {
    label: 'Over-limit $1,200 payout',
    hint: 'Above $500 limit, pauses for human approval',
    tool: 'payouts.disburse_invoice',
    invoice_id: 'inv_2002',
    recipient: 'vendor_acme_01',
    amount_minor: 120000,
  },
  {
    label: 'Wrong vendor $300 payout',
    hint: 'Blocked because payee does not match ERP',
    tool: 'payouts.disburse_invoice',
    invoice_id: 'inv_1001',
    recipient: 'unknown_vendor_99',
    amount_minor: 30000,
  },
  {
    label: 'Missing invoice $200',
    hint: 'Stopped safely when records cannot be verified',
    tool: 'payouts.disburse_invoice',
    invoice_id: 'inv_missing_999',
    recipient: 'vendor_acme_01',
    amount_minor: 20000,
  },
];

export function ConsolePage() {
  const navigate = useNavigate();
  const { items, offline, reload } = useExecutions();
  const [buckets, setBuckets] = useState<BudgetBucket[]>([]);
  const [busy, setBusy] = useState(false);
  const [lastRun, setLastRun] = useState<ExecutionOutcome | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    getBudgets().then(setBuckets).catch(() => {});
  }, [items.length]);

  const paid = items.filter((e) => e.state === 'COMMITTED');
  const waiting = items.filter((e) => e.state === 'AWAITING_APPROVAL');
  const stopped = items.filter((e) => plainStatus(e).tone === 'bad');
  const protectedTotal = items
    .filter((e) => e.state !== 'COMMITTED')
    .reduce((sum, e) => sum + (amountOf(e) ?? 0), 0);

  async function runPreset(p: Preset) {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await executeTool({
        tool: p.tool,
        invoice_id: p.invoice_id,
        recipient: p.recipient,
        amount_minor: p.amount_minor,
        idempotency_key: `play_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      });
      setLastRun(res);
      await reload();
      getBudgets().then(setBuckets).catch(() => {});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not reach the Detent service.');
    } finally {
      setBusy(false);
    }
  }

  const primaryBucket = buckets[0];
  const usedDollars = primaryBucket ? primaryBucket.reserved_minor / 100 : 0;
  const limitDollars = primaryBucket ? primaryBucket.limit_minor / 100 : 50000;
  const pct = limitDollars > 0 ? Math.min(100, Math.round((usedDollars / limitDollars) * 100)) : 0;

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-10">
        <PageHeader
          title="Welcome back"
          subtitle="See what your AI assistants requested today, test safety rules live, and review anything waiting on you."
        />
        {offline && <OfflineNotice />}

        {waiting.length > 0 && (
          <Link
            to="/console/approvals"
            className="p-gutter-md rounded-md bg-warning-container text-on-warning-container flex items-center justify-between gap-gutter-md"
          >
            <span className="font-title text-title-sm">
              {waiting.length} payment{waiting.length === 1 ? '' : 's'} waiting for your decision
            </span>
            <span className="font-label text-label-md">Review now</span>
          </Link>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <Stat label="PAYMENTS CHECKED" value={items.length} hint="All requests from your AI" />
          <Stat label="PAID" value={paid.length} hint="Passed every safety check" />
          <Link to="/console/approvals" className="rounded-lg hover:ring-2 hover:ring-tertiary"><Stat label="NEEDS APPROVAL" value={waiting.length} hint="Open the review queue" /></Link>
          <Stat
            label="STOPPED"
            value={stopped.length}
            hint={protectedTotal > 0 ? `${money(protectedTotal)} held back` : 'Blocked by a rule'}
          />
        </div>

        {/* Monthly Spending Cap Meter */}
        <Card className="flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-title text-title-md text-on-surface">Monthly vendor spending limit</h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Tracked atomically across all AI agents so concurrent requests never overshoot your cap.
              </p>
            </div>
            <span className="font-title text-title-md text-on-surface tabular-nums">
              {money(usedDollars)} / {money(limitDollars)} ({pct}%)
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-surface-container overflow-hidden">
            <div
              className={`h-full transition-all ${pct > 85 ? 'bg-error' : pct > 60 ? 'bg-warning' : 'bg-success'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md">
          <Card className="lg:col-span-2">
            <div className="flex items-center justify-between pb-gutter-sm">
              <h2 className="font-title text-title-md text-on-surface">Recent activity</h2>
              <Link to="/console/activity" className="font-label text-label-md text-primary">
                See all
              </Link>
            </div>
            {items.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant py-gutter-md">
                Nothing yet. Pick a preset on the right to see Detent evaluate a live request.
              </p>
            ) : (
              items.slice(0, 6).map((e) => <ActivityRow key={e.execution_id} e={e} onClick={() => navigate(e.state === "AWAITING_APPROVAL" ? "/console/approvals?execution=" + encodeURIComponent(e.execution_id) : "/console/activity?execution=" + encodeURIComponent(e.execution_id))} />)
            )}
          </Card>

          <Card className="flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-md text-on-surface">Interactive playground</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              These presets send requests to your connected backend. Use a reference-mode backend for demonstrations.
            </p>
            <div className="flex flex-col gap-gutter-xs">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  disabled={busy}
                  onClick={() => runPreset(p)}
                  className={`${p.primary ? primaryBtn : ghostBtn} text-left flex flex-col`}
                >
                  <span>{p.label}</span>
                  <span className={`font-body text-body-sm font-normal ${p.primary ? 'text-on-primary/80' : 'text-on-surface-variant'}`}>
                    {p.hint}
                  </span>
                </button>
              ))}
            </div>
            {errorMsg && <p className="font-body text-body-sm text-error">{errorMsg}</p>}
            {lastRun && (
              <div className="p-gutter-sm rounded bg-surface border border-outline-variant flex flex-col gap-1">
                <p className="font-title text-title-sm text-on-surface">
                  {shortRef(lastRun.execution_id)}: {plainStatus(lastRun).label}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">{plainStatus(lastRun).detail}</p>
                <Link
                  to={lastRun.state === 'AWAITING_APPROVAL' ? '/console/approvals?execution=' + encodeURIComponent(lastRun.execution_id) : '/console/activity?execution=' + encodeURIComponent(lastRun.execution_id)}
                  className="font-label text-label-sm text-primary pt-1"
                >
                  {lastRun.state === 'AWAITING_APPROVAL' ? 'Go to Approvals ->' : 'Inspect proof in Activity ->'}
                </Link>
              </div>
            )}
          </Card>
        </div>
      </div>
    </ConsoleLayout>
  );
}
