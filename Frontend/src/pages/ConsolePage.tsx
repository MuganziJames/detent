import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { ActivityRow, Card, OfflineNotice, PageHeader, Stat, ghostBtn, primaryBtn } from '../components/ConsoleUI';
import { executePayout } from '../lib/api';
import { amountOf, money, plainStatus } from '../lib/plain';
import { useExecutions } from '../lib/useExecutions';

export function ConsolePage() {
  const { items, offline, reload } = useExecutions();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const paid = items.filter((e) => e.state === 'COMMITTED');
  const waiting = items.filter((e) => e.state === 'AWAITING_APPROVAL');
  const stopped = items.filter((e) => plainStatus(e).tone === 'bad');
  const protectedTotal = items
    .filter((e) => e.state !== 'COMMITTED')
    .reduce((sum, e) => sum + (amountOf(e) ?? 0), 0);

  async function tryPayment(cents: number, invoice: string) {
    setBusy(true);
    setMsg('');
    try {
      const res = await executePayout({
        invoice_id: invoice,
        recipient: 'vendor_acme_01',
        amount_minor: cents,
        idempotency_key: `ui_${Date.now()}`,
      });
      setMsg(`Test payment: ${plainStatus(res).label}. ${plainStatus(res).detail}`);
      await reload();
    } catch {
      setMsg('Could not run the test payment. Please check the service is running.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <PageHeader
          title="Welcome back"
          subtitle="Here is what your AI assistants have been doing with money today, and what needs you."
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
          <Stat label="NEEDS APPROVAL" value={waiting.length} hint="Waiting for a person" />
          <Stat label="STOPPED" value={stopped.length} hint={protectedTotal > 0 ? `${money(protectedTotal)} held back` : 'Blocked by a rule'} />
        </div>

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
                Nothing yet. Try a test payment to see how Detent protects you.
              </p>
            ) : (
              items.slice(0, 6).map((e) => <ActivityRow key={e.execution_id} e={e} />)
            )}
          </Card>

          <Card className="flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-md text-on-surface">Try it out</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Send a pretend payment to see what happens. No real money moves.
            </p>
            <button type="button" disabled={busy} onClick={() => tryPayment(40000, 'inv_1001')} className={primaryBtn}>
              Pay a $400 invoice
            </button>
            <button type="button" disabled={busy} onClick={() => tryPayment(120000, 'inv_2002')} className={ghostBtn}>
              Pay a $1,200 invoice
            </button>
            {msg && <p className="font-body text-body-sm text-on-surface">{msg}</p>}
          </Card>
        </div>
      </div>
    </ConsoleLayout>
  );
}

