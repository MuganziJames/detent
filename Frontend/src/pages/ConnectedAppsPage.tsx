import { ConsoleLayout } from '../components/ConsoleLayout';
import { Card, PageHeader } from '../components/ConsoleUI';

const APPS = [
  { name: 'Payments', what: 'Sends money to your vendors.', note: 'Duplicate payments are prevented automatically.', status: 'Connected' },
  { name: 'Finance system (ERP)', what: 'Source of truth for invoices and balances.', note: 'Checked live before every payment.', status: 'Connected' },
  { name: 'Customer records (CRM)', what: 'Tells us if an account is on hold.', note: 'Checked live before every payment.', status: 'Connected' },
  { name: 'Slack', what: 'Sends approval requests to your team.', note: 'Coming soon', status: 'Not connected' },
  { name: 'Email alerts', what: 'Notifies you when something is stopped.', note: 'Coming soon', status: 'Not connected' },
];

export function ConnectedAppsPage() {
  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <PageHeader title="Connected apps" subtitle="The tools Detent watches and checks before any money moves." />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {APPS.map((a) => (
            <Card key={a.name} className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h2 className="font-title text-title-md text-on-surface">{a.name}</h2>
                <span
                  className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                    a.status === 'Connected' ? 'bg-success-container text-on-success-container' : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  {a.status}
                </span>
              </div>
              <p className="font-body text-body-sm text-on-surface">{a.what}</p>
              <p className="font-body text-body-sm text-on-surface-variant">{a.note}</p>
            </Card>
          ))}
        </div>
      </div>
    </ConsoleLayout>
  );
}
