import { useEffect, useState, type FormEvent } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { Card, PageHeader, primaryBtn } from '../components/ConsoleUI';
import { getPolicyParams, updatePolicyParams } from '../lib/api';

export function RulesPage() {
  const [mode, setMode] = useState<'enforce' | 'shadow'>('enforce');
  const [limit, setLimit] = useState('500');
  const [cap, setCap] = useState('50000');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    getPolicyParams('POL-BOUNDED-PAYOUT@v1')
      .then((ov) => {
        if (ov.mode === 'shadow' || ov.mode === 'enforce') setMode(ov.mode);
        const ceil = Number(ov.params?.autonomous_ceiling_minor);
        if (!Number.isNaN(ceil) && ceil >= 0) setLimit(String(Math.round(ceil / 100)));
        const vcap = Number(ov.params?.vendor_30d_cap_minor);
        if (!Number.isNaN(vcap) && vcap >= 0) setCap(String(Math.round(vcap / 100)));
      })
      .catch(() => {
        // Keep defaults when backend is offline.
      });
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg('');
    try {
      await updatePolicyParams('POL-BOUNDED-PAYOUT@v1', {
        tenant_id: 'default',
        mode,
        updated_by: 'console-admin',
        params: {
          autonomous_ceiling_minor: Math.round(Number(limit) * 100),
          vendor_30d_cap_minor: Math.round(Number(cap) * 100),
          approvers: ['treasury-ops'],
        },
      });
      setMsg('Saved. Your new rules apply to the very next payment.');
    } catch {
      setMsg('We could not save your changes. Please try again.');
    }
  }

  const field =
    'px-gutter-sm py-gutter-sm rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface';

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <PageHeader title="Safety rules" subtitle="Decide how much freedom your AI assistants have. Changes take effect immediately." />

        <form onSubmit={save} className="flex flex-col gap-gutter-md">
          <Card className="flex flex-col gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-title text-title-sm text-on-surface">Automatic approval limit</span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Payments up to this amount are sent automatically. Anything higher waits for a person.
              </span>
              <div className="flex items-center gap-gutter-xs">
                <span className="font-title text-title-md text-on-surface">$</span>
                <input type="number" min="0" value={limit} onChange={(e) => setLimit(e.target.value)} className={`${field} w-40`} />
              </div>
            </label>
            <label className="flex flex-col gap-gutter-xs pt-gutter-md border-t border-outline-variant">
              <span className="font-title text-title-sm text-on-surface">Monthly limit per vendor</span>
              <span className="font-body text-body-sm text-on-surface-variant">
                The most any single vendor can receive in 30 days, no matter how many invoices they send.
              </span>
              <div className="flex items-center gap-gutter-xs">
                <span className="font-title text-title-md text-on-surface">$</span>
                <input type="number" min="0" value={cap} onChange={(e) => setCap(e.target.value)} className={`${field} w-40`} />
              </div>
            </label>
          </Card>

          <Card className="flex flex-col gap-gutter-sm">
            <span className="font-title text-title-sm text-on-surface">How strict should we be?</span>
            {[
              { id: 'enforce', t: 'Protect me', d: 'Stop or hold payments that break a rule.' },
              { id: 'shadow', t: 'Watch only', d: 'Let everything through, but tell me what would have been stopped. Good for trying new rules.' },
            ].map((o) => (
              <label key={o.id} className="flex items-start gap-gutter-sm cursor-pointer">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === o.id}
                  onChange={() => setMode(o.id as 'enforce' | 'shadow')}
                  className="mt-1"
                />
                <span>
                  <span className="font-label text-label-md text-on-surface block">{o.t}</span>
                  <span className="font-body text-body-sm text-on-surface-variant">{o.d}</span>
                </span>
              </label>
            ))}
          </Card>

          <div className="flex flex-wrap items-center gap-gutter-md">
            <button type="submit" className={primaryBtn}>Save changes</button>
            {msg && <span className="font-body text-body-sm text-on-surface-variant">{msg}</span>}
          </div>
        </form>

        <Card>
          <h2 className="font-title text-title-md text-on-surface pb-gutter-sm">Always on</h2>
          <ul className="font-body text-body-sm text-on-surface-variant flex flex-col gap-gutter-xs list-disc pl-gutter-md">
            <li>Only invoices approved in your finance system can be paid.</li>
            <li>Invoices with an open dispute are never paid.</li>
            <li>Accounts on a payment hold are skipped.</li>
            <li>The bank details must match the verified vendor on file.</li>
          </ul>
        </Card>
      </div>
    </ConsoleLayout>
  );
}
