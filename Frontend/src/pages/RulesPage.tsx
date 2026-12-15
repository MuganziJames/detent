import { useEffect, useState, type FormEvent } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { Card, PageHeader, ghostBtn, primaryBtn } from '../components/ConsoleUI';
import { getPolicyParams, simulatePolicy, updatePolicyParams, type SimulateResult } from '../lib/api';

export function RulesPage() {
  const [mode, setMode] = useState<'enforce' | 'shadow'>('enforce');
  const [limit, setLimit] = useState('500');
  const [cap, setCap] = useState('50000');
  const [msg, setMsg] = useState('');

  // Inline policy dry-run simulator state.
  const [simAmount, setSimAmount] = useState('750');
  const [simApproved, setSimApproved] = useState(true);
  const [simVendorMatch, setSimVendorMatch] = useState(true);
  const [simHold, setSimHold] = useState(false);
  const [simResult, setSimResult] = useState<SimulateResult | null>(null);
  const [simBusy, setSimBusy] = useState(false);

  useEffect(() => {
    getPolicyParams('POL-BOUNDED-PAYOUT@v1')
      .then((ov) => {
        if (ov.mode === 'shadow' || ov.mode === 'enforce') setMode(ov.mode);
        const ceil = Number(ov.params?.autonomous_ceiling_minor);
        if (!Number.isNaN(ceil) && ceil >= 0) setLimit(String(Math.round(ceil / 100)));
        const vcap = Number(ov.params?.vendor_30d_cap_minor);
        if (!Number.isNaN(vcap) && vcap >= 0) setCap(String(Math.round(vcap / 100)));
      })
      .catch(() => {});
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

  async function runSimulation() {
    setSimBusy(true);
    try {
      const res = await simulatePolicy({
        tool: 'payouts.disburse_invoice',
        input: {
          invoice_id: 'inv_sim_1',
          recipient: simVendorMatch ? 'vendor_acme_01' : 'different_vendor_99',
          amount_minor: Math.round(Number(simAmount || 0) * 100),
        },
        state: {
          erp_invoices: {
            status: simApproved ? 'approved' : 'draft',
            open_dispute: false,
            verified_vendor: 'vendor_acme_01',
            payable_balance_minor: 5000000,
          },
          crm_accounts: {
            payout_hold: simHold,
          },
        },
        budgets: { vendor_30d_reserved_minor: 0 },
        params_override: {
          autonomous_ceiling_minor: Math.round(Number(limit || 0) * 100),
          vendor_30d_cap_minor: Math.round(Number(cap || 0) * 100),
        },
      });
      setSimResult(res);
    } finally {
      setSimBusy(false);
    }
  }

  const field =
    'px-gutter-sm py-gutter-sm rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface';

  const simVerdictLabel = (v: string) => {
    if (v === 'ALLOW') return { text: 'Allowed automatically', cls: 'bg-success-container text-on-success-container' };
    if (v === 'ESCALATE') return { text: 'Paused for human approval', cls: 'bg-warning-container text-on-warning-container' };
    if (v === 'OBSERVE') return { text: 'Logged in Watch-only mode', cls: 'bg-surface-container text-on-surface' };
    return { text: 'Stopped by safety rule', cls: 'bg-error-container text-on-error-container' };
  };

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <PageHeader
          title="Safety rules"
          subtitle="Decide how much freedom your AI assistants have, and test any scenario live before saving."
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md">
          <form onSubmit={save} className="lg:col-span-2 flex flex-col gap-gutter-md">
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
                { id: 'shadow', t: 'Watch only', d: 'Let everything through, but record what would have been stopped.' },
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

          {/* Inline Dry-Run Simulator */}
          <Card className="h-fit flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-md text-on-surface">Test a payment</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Try these numbers against your rules right now. Nothing is saved or sent.
            </p>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">Payment amount (USD)</span>
              <input type="number" min="0" value={simAmount} onChange={(e) => setSimAmount(e.target.value)} className={field} />
            </label>
            <label className="flex items-center gap-2 font-body text-body-sm text-on-surface cursor-pointer">
              <input type="checkbox" checked={simApproved} onChange={(e) => setSimApproved(e.target.checked)} />
              Invoice approved in finance system
            </label>
            <label className="flex items-center gap-2 font-body text-body-sm text-on-surface cursor-pointer">
              <input type="checkbox" checked={simVendorMatch} onChange={(e) => setSimVendorMatch(e.target.checked)} />
              Payee matches verified vendor
            </label>
            <label className="flex items-center gap-2 font-body text-body-sm text-on-surface cursor-pointer">
              <input type="checkbox" checked={simHold} onChange={(e) => setSimHold(e.target.checked)} />
              Account has a payment hold
            </label>
            <button type="button" disabled={simBusy} onClick={runSimulation} className={ghostBtn}>
              Check what happens
            </button>

            {simResult && (
              <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-outline-variant">
                <div className={`p-gutter-sm rounded font-label text-label-md ${simVerdictLabel(simResult.verdict).cls}`}>
                  {simVerdictLabel(simResult.verdict).text}
                </div>
                {simResult.rule_traces && simResult.rule_traces.length > 0 && (
                  <ul className="flex flex-col gap-1 font-mono text-mono-sm text-on-surface-variant">
                    {simResult.rule_traces.map((t) => (
                      <li key={t.rule_id}>
                        {t.rule_id}: {t.outcome}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Card>
        </div>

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
