import { useEffect, useState } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { Card, PageHeader, Stat, primaryBtn } from '../components/ConsoleUI';
import { exportAuditBundleUrl, getBudgets, type BudgetBucket } from '../lib/api';
import { amountOf, money, plainStatus } from '../lib/plain';
import { useExecutions } from '../lib/useExecutions';

export function ReportsPage() {
  const { items } = useExecutions();
  const [buckets, setBuckets] = useState<BudgetBucket[]>([]);

  useEffect(() => {
    getBudgets().then(setBuckets).catch(() => {});
  }, []);

  const total = items.length;
  const groups = [
    { label: 'Paid automatically', tone: 'good', bar: 'bg-success' },
    { label: 'Sent to a person', tone: 'wait', bar: 'bg-warning' },
    { label: 'Stopped', tone: 'bad', bar: 'bg-error' },
  ].map((g) => {
    const rows = items.filter((e) => plainStatus(e).tone === g.tone);
    return { ...g, count: rows.length, amount: rows.reduce((s, e) => s + (amountOf(e) ?? 0), 0) };
  });
  const automatic = total ? Math.round((groups[0].count / total) * 100) : 0;

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <PageHeader
          title="Reports"
          subtitle="A summary you can share with finance, leadership, and external auditors."
          action={
            <a href={exportAuditBundleUrl(100)} download="detent-audit-bundle.json" className={primaryBtn}>
              Download audit bundle
            </a>
          }
        />
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-gutter-md">
          <Stat label="TOTAL REQUESTS" value={total} hint="From your AI assistants" />
          <Stat label="HANDLED AUTOMATICALLY" value={`${automatic}%`} hint="No human time needed" />
          <Stat label="HELD BACK" value={money(groups[2].amount + groups[1].amount) || '$0'} hint="Stopped or waiting" />
        </div>
        <Card className="flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-md text-on-surface">Where payments ended up</h2>
          {groups.map((g) => (
            <div key={g.label} className="flex flex-col gap-1">
              <div className="flex justify-between font-body text-body-sm text-on-surface">
                <span>{g.label}</span>
                <span className="text-on-surface-variant">{g.count} · {money(g.amount) || '$0'}</span>
              </div>
              <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                <div className={`h-full ${g.bar}`} style={{ width: `${total ? (g.count / total) * 100 : 0}%` }} />
              </div>
            </div>
          ))}
        </Card>
        {buckets.length > 0 && (
          <Card className="flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-md text-on-surface">Monthly spending limits</h2>
            {buckets.map((b) => {
              const pct = b.limit_minor > 0 ? Math.min(100, Math.round((b.reserved_minor / b.limit_minor) * 100)) : 0;
              return (
                <div key={`${b.tenant_id}-${b.bucket_key}-${b.window_start}`} className="flex flex-col gap-1">
                  <div className="flex justify-between font-body text-body-sm text-on-surface">
                    <span>{b.tenant_id} ({b.bucket_key})</span>
                    <span className="text-on-surface-variant">
                      {money(b.reserved_minor / 100)} / {money(b.limit_minor / 100)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                    <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </Card>
        )}
        <Card>
          <h2 className="font-title text-title-md text-on-surface">Audit trail</h2>
          <p className="font-body text-body-sm text-on-surface-variant pt-1">
            The downloadable audit bundle packages every signed Decision Receipt, Outcome Receipt, and public verification key so auditors can verify your history offline.
          </p>
        </Card>
      </div>
    </ConsoleLayout>
  );
}
