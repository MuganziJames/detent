import { useState } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { ActivityRow, Card, Empty, OfflineNotice, PageHeader } from '../components/ConsoleUI';
import type { ExecutionOutcome } from '../lib/api';
import { amountOf, money, plainReason, plainStatus, shortRef } from '../lib/plain';
import { useExecutions } from '../lib/useExecutions';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'good', label: 'Paid' },
  { id: 'wait', label: 'Needs approval' },
  { id: 'bad', label: 'Stopped' },
] as const;

export function ActivityPage() {
  const { items, offline } = useExecutions();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [open, setOpen] = useState<ExecutionOutcome | null>(null);

  const shown = items.filter((e) => filter === 'all' || plainStatus(e).tone === filter);

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <PageHeader title="Activity" subtitle="A simple history of every payment your AI tried to make, and what we did about it." />
        {offline && <OfflineNotice />}

        <div className="flex flex-wrap gap-gutter-sm">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-md cursor-pointer border ${
                filter === f.id
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-lowest text-on-surface border-outline-variant'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md">
          <Card className="lg:col-span-2">
            {shown.length === 0 ? (
              <Empty title="Nothing here yet" text="Payments will show up as soon as your AI makes a request." />
            ) : (
              shown.map((e) => <ActivityRow key={e.execution_id} e={e} onClick={() => setOpen(e)} />)
            )}
          </Card>

          <Card className="h-fit">
            {open ? (
              <div className="flex flex-col gap-gutter-sm">
                <h2 className="font-title text-title-md text-on-surface">Payment {shortRef(open.execution_id)}</h2>
                {amountOf(open) !== null && (
                  <p className="font-headline text-headline-md text-on-surface">{money(amountOf(open))}</p>
                )}
                <p className="font-title text-title-sm text-on-surface">{plainStatus(open).label}</p>
                <p className="font-body text-body-sm text-on-surface-variant">{plainStatus(open).detail}</p>
                <p className="font-body text-body-sm text-on-surface">Why: {plainReason(open.reason_codes)}</p>
                {open.decision_receipt && (
                  <p className="font-body text-body-sm text-on-surface-variant pt-gutter-sm border-t border-outline-variant">
                    A tamper-proof record of this decision was saved for your auditors.
                  </p>
                )}
              </div>
            ) : (
              <p className="font-body text-body-sm text-on-surface-variant">Select a payment to see the details.</p>
            )}
          </Card>
        </div>
      </div>
    </ConsoleLayout>
  );
}
