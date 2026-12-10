import { ConsoleLayout } from '../components/ConsoleLayout';
import { Card, PageHeader, Stat } from '../components/ConsoleUI';
import { amountOf, money, plainStatus } from '../lib/plain';
import { useExecutions } from '../lib/useExecutions';

export function ReportsPage() {
  const { items } = useExecutions();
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
        <PageHeader title="Reports" subtitle="A summary you can share with your finance and leadership teams." />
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
        <Card>
          <h2 className="font-title text-title-md text-on-surface">Audit trail</h2>
          <p className="font-body text-body-sm text-on-surface-variant pt-1">
            Every decision is saved with a tamper-proof record. Your auditors can verify them independently.
          </p>
        </Card>
      </div>
    </ConsoleLayout>
  );
}
