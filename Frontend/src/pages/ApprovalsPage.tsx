import { useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { Card, Empty, OfflineNotice, PageHeader, ghostBtn, primaryBtn } from '../components/ConsoleUI';
import { submitApproval } from '../lib/api';
import { amountOf, money, plainReason, shortRef } from '../lib/plain';
import { useExecutions } from '../lib/useExecutions';

export function ApprovalsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { items, offline, loading, reload } = useExecutions('AWAITING_APPROVAL');
  const [notice, setNotice] = useState('');
  const [now, setNow] = useState(Date.now);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const pending = items.filter((e) => e.state === 'AWAITING_APPROVAL');
  const selected = pending.find((e) => e.execution_id === searchParams.get('execution'));
  const [approver, setApprover] = useState('');


  async function decide(id: string, decision: 'APPROVED' | 'REJECTED') {
    setSubmitting(id);
    setNotice('');
    try {
      const outcome = await submitApproval({
        approval_id: `appr_${Date.now()}`,
        execution_id: id,
        session_id: 'console_sess_1',
        approver_id: approver.trim(),
        decision,
        reason: reasons[id]?.trim(),
      });
      setNotice('Decision recorded. Execution state is ' + outcome.state + '.');
      setReasons((previous) => ({ ...previous, [id]: '' }));
      setSearchParams({});
      await reload();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-10">
        <PageHeader
          title="Approvals"
          subtitle="Review who requested an action, why it paused, and the exact details before recording your decision."
        />
        {offline && <OfflineNotice />}
        {notice && (
          <div role="status" className="p-gutter-sm rounded bg-surface-container-lowest border border-outline-variant font-body text-body-sm text-on-surface">
            {notice}
          </div>
        )}

        {loading ? <p role="status">Loading approval requests?</p> : pending.length === 0 ? (
          <Empty title="You are all caught up" text="No payments are waiting for you right now." />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-[320px_minmax(0,1fr)] gap-8 items-start">
            <nav aria-label="Requests awaiting approval" className="flex flex-col gap-3">
              {pending.map((item) => <button key={item.execution_id} type="button"
                aria-current={selected?.execution_id === item.execution_id ? 'true' : undefined}
                className={'p-5 text-left rounded-lg border ' + (selected?.execution_id === item.execution_id ? 'border-tertiary bg-tertiary-container' : 'border-outline-variant bg-white')}
                onClick={() => setSearchParams({ execution: item.execution_id })}>
                <span className="block font-title">{money(amountOf(item))} ? {item.tool?.startsWith('refunds') ? 'Refund' : 'Payout'}</span>
                <span className="block text-body-sm mt-2">{item.agent_id || 'Agent unavailable'}</span>
                <span className="block text-body-sm text-on-surface-variant mt-1">{shortRef(item.execution_id)} ? Review request ?</span>
              </button>)}
            </nav>
            {!selected && <Empty title="Choose a request to review" text="Open a request to see its requester, policy reason, payload, and decision controls." />}
            {(selected ? [selected] : []).map((e) => {
              const seconds = e.expires_at ? Math.max(0, Math.ceil((Date.parse(e.expires_at) - now) / 1000)) : null;
              const disabled = offline || submitting !== null || seconds === 0 || !approver.trim();
              return (
                <Card key={e.execution_id} className="flex flex-col gap-gutter-md">
                  <div>
                    <p className="font-headline text-headline-md text-on-surface">{money(amountOf(e)) || 'Payment'}</p>
                    <p className="font-title text-title-sm text-on-surface-variant">Request {shortRef(e.execution_id)}</p>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-6 py-6 border-y border-outline-variant">
                    <div><span className="block text-body-sm text-on-surface-variant">Requesting agent</span><p>{e.agent_id || 'Unavailable'}</p></div>
                    <div><span className="block text-body-sm text-on-surface-variant">Requested on behalf of</span><p>{e.principal_id || 'Unavailable'}</p></div>
                    <div className="sm:col-span-2"><span className="block text-body-sm text-on-surface-variant">Why review is required</span><p>{plainReason(e.reason_codes)}</p></div>
                  </div>
                  <p className="p-4 rounded bg-tertiary-container text-on-tertiary-container">After approval, Detent fetches fresh records and checks the policy again before sending the action.</p>
                  <p>{seconds === null ? 'No expiry recorded' : seconds === 0 ? 'Expired' :
                    'Expires in ' + Math.floor(seconds / 60) + 'm ' + (seconds % 60) + 's'}</p>
                  <details open>
                    <summary className="cursor-pointer">Review request payload</summary>
                    <p className="font-mono text-body-sm">{e.tool}</p>
                    <pre className="overflow-auto whitespace-pre-wrap break-all">{JSON.stringify(e.input, null, 2) ?? 'Payload unavailable'}</pre>
                  </details>
                  <label className="flex flex-col gap-2">
                    Your approver ID
                    <input className="rounded border border-outline-variant p-3" value={approver} onChange={(event) => setApprover(event.target.value)} placeholder="Enter your reviewer identity" />
                  </label>
                  <label className="flex flex-col gap-1">
                    Decision reason (optional)
                    <textarea className="rounded border border-outline-variant p-2" value={reasons[e.execution_id] ?? ''}
                      onChange={(event) => setReasons({ ...reasons, [e.execution_id]: event.target.value })} />
                  </label>
                  <div className="flex gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                    <button type="button" disabled={disabled} className={primaryBtn} onClick={() => decide(e.execution_id, 'APPROVED')}>
                      {submitting ? "Recording decision?" : "Approve request"}
                    </button>
                    <button type="button" disabled={disabled} className={ghostBtn} onClick={() => decide(e.execution_id, 'REJECTED')}>
                      Decline
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </ConsoleLayout>
  );
}
