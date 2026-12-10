import { useEffect, useState } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { executePayout, listExecutions, type ExecutionOutcome } from '../lib/api';

const SAMPLE_EXECUTIONS: ExecutionOutcome[] = [
  {
    execution_id: 'exec_sample_01',
    state: 'COMMITTED',
    verdict: 'ALLOW',
    reason_codes: ['policy_passed'],
    upstream_ref: 'pay_exec_sample_01',
  },
  {
    execution_id: 'exec_sample_02',
    state: 'AWAITING_APPROVAL',
    verdict: 'ESCALATE',
    reason_codes: ['rule_matched:bounded_autonomy_ceiling'],
  },
];

export function ConsolePage() {
  const [executions, setExecutions] = useState<ExecutionOutcome[]>(SAMPLE_EXECUTIONS);
  const [selected, setSelected] = useState<ExecutionOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  async function refresh() {
    try {
      const live = await listExecutions();
      if (live.length > 0) setExecutions(live);
    } catch {
      // Keep sample rows when backend is offline.
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function runLiveCall(amountMinor: number, invoiceId: string) {
    setBusy(true);
    setStatusMsg('');
    try {
      const res = await executePayout({
        invoice_id: invoiceId,
        recipient: 'vendor_acme_01',
        amount_minor: amountMinor,
        idempotency_key: `ui_${Date.now()}`,
      });
      setExecutions((prev) => [res, ...prev]);
      setSelected(res);
      setStatusMsg(`Executed ${res.execution_id}: ${res.state} (${res.verdict})`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Backend unreachable on localhost:8080');
    } finally {
      setBusy(false);
    }
  }

  const verdictBadge = (v: string) => {
    if (v === 'ALLOW') return 'bg-success-container text-on-success-container';
    if (v === 'ESCALATE') return 'bg-warning-container text-on-warning-container';
    return 'bg-error-container text-on-error-container';
  };

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
              Live Guardrail Console
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Real-time transaction verification stream and cryptographic decision receipts.
            </p>
          </div>
          <div className="flex flex-wrap gap-gutter-sm">
            <button
              type="button"
              disabled={busy}
              onClick={() => runLiveCall(40000, 'inv_1001')}
              className="px-gutter-md py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-md cursor-pointer disabled:opacity-50"
            >
              Simulate $400 Payout
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => runLiveCall(120000, 'inv_2002')}
              className="px-gutter-md py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-md cursor-pointer disabled:opacity-50"
            >
              Simulate $1,200 Escalation
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="p-gutter-sm rounded bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface">
            {statusMsg}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <div className="p-gutter-md rounded-md bg-surface-container-lowest border border-outline-variant">
            <span className="font-label text-label-sm text-on-surface-variant">TOTAL EXECUTIONS</span>
            <p className="font-headline text-headline-md text-on-surface tabular-nums pt-1">
              {executions.length}
            </p>
          </div>
          <div className="p-gutter-md rounded-md bg-surface-container-lowest border border-outline-variant">
            <span className="font-label text-label-sm text-on-surface-variant">COMMITTED</span>
            <p className="font-headline text-headline-md text-success tabular-nums pt-1">
              {executions.filter((e) => e.state === 'COMMITTED').length}
            </p>
          </div>
          <div className="p-gutter-md rounded-md bg-surface-container-lowest border border-outline-variant">
            <span className="font-label text-label-sm text-on-surface-variant">AWAITING APPROVAL</span>
            <p className="font-headline text-headline-md text-warning tabular-nums pt-1">
              {executions.filter((e) => e.state === 'AWAITING_APPROVAL').length}
            </p>
          </div>
          <div className="p-gutter-md rounded-md bg-surface-container-lowest border border-outline-variant">
            <span className="font-label text-label-sm text-on-surface-variant">DENIED / REFUSED</span>
            <p className="font-headline text-headline-md text-error tabular-nums pt-1">
              {executions.filter((e) => e.state === 'DENIED' || e.state === 'REFUSED').length}
            </p>
          </div>
        </div>

        {/* Stream Table */}
        <div className="rounded-md bg-surface-container-lowest border border-outline-variant overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th className="p-gutter-md font-label text-label-md text-on-surface-variant">Execution ID</th>
                <th className="p-gutter-md font-label text-label-md text-on-surface-variant">State</th>
                <th className="p-gutter-md font-label text-label-md text-on-surface-variant">Verdict</th>
                <th className="p-gutter-md font-label text-label-md text-on-surface-variant">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {executions.map((item) => (
                <tr
                  key={item.execution_id}
                  onClick={() => setSelected(item)}
                  className="hover:bg-surface-container-low cursor-pointer transition-colors duration-state-change"
                >
                  <td className="p-gutter-md font-mono text-mono-sm text-on-surface">{item.execution_id}</td>
                  <td className="p-gutter-md font-mono text-mono-sm text-on-surface-variant">{item.state}</td>
                  <td className="p-gutter-md">
                    <span className={`px-2 py-0.5 rounded-full font-label text-label-sm ${verdictBadge(item.verdict)}`}>
                      {item.verdict}
                    </span>
                  </td>
                  <td className="p-gutter-md font-body text-body-sm text-on-surface-variant">
                    {(item.reason_codes || []).join(', ') || 'policy_passed'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Receipt Inspector */}
        {selected && (
          <div className="p-gutter-md rounded-md bg-surface-container-lowest border border-outline-variant flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-on-surface">
                Inspector: {selected.execution_id}
              </h2>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="font-label text-label-sm text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                Close
              </button>
            </div>
            <pre className="p-gutter-md rounded bg-inverse-surface text-white/90 font-mono text-mono-sm overflow-x-auto">
              {JSON.stringify(selected, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </ConsoleLayout>
  );
}
