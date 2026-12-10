import { useState } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { Card, PageHeader } from '../components/ConsoleUI';

export function SettingsPage() {
  const [email, setEmail] = useState(true);
  const [slack, setSlack] = useState(false);
  const [weekly, setWeekly] = useState(true);

  const toggles = [
    { t: 'Email me when a payment needs approval', v: email, s: setEmail },
    { t: 'Message me on Slack (coming soon)', v: slack, s: setSlack },
    { t: 'Send me a weekly summary', v: weekly, s: setWeekly },
  ];

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <PageHeader title="Settings" subtitle="Manage your account and how we keep you informed." />
        <Card className="flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-md text-on-surface">Your account</h2>
          <p className="font-body text-body-sm text-on-surface-variant">Signed in as Finance Admin</p>
          <p className="font-body text-body-sm text-on-surface-variant">Organization: Default workspace</p>
        </Card>
        <Card className="flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-md text-on-surface">Notifications</h2>
          {toggles.map((x) => (
            <label key={x.t} className="flex items-center justify-between gap-gutter-md cursor-pointer">
              <span className="font-body text-body-md text-on-surface">{x.t}</span>
              <input type="checkbox" checked={x.v} onChange={(e) => x.s(e.target.checked)} className="w-5 h-5" />
            </label>
          ))}
        </Card>
      </div>
    </ConsoleLayout>
  );
}
