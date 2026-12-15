import { useEffect, useState } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { Card, Empty, OfflineNotice, PageHeader, ghostBtn, primaryBtn } from '../components/ConsoleUI';
import { submitApproval } from '../lib/api';
import { amountOf, money, plainReason, shortRef } from '../lib/plain';
import { useExecutions } from '../lib/useExecutions';

export function ApprovalsPage() {
  const { items, offline, reload } = useExecutions('AWAITING_APPROVAL');
  const [notice, setNotice] = useState('');
  const [now, setNow] = useState(Date.now);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const pending = items.filter((e) => e.state === 'AWAITING_APPROVAL');

  async function decide(id: string, decision: 'APPROVED' | 'REJECTED') {
    setSubmitting(id);
    setNotice('');
    try {
      const outcome = await submitApproval({
        approval_id: `appr_${Date.now()}`,
        execution_id: id,
        session_id: 'console_sess_1',
        approver_id: 'treasury_officer_1',
        decision,
        reason: reasons[id]?.trim(),
      });
      setNotice('Decision recorded. Execution state is ' + outcome.state + '.');
      setReasons((previous) => ({ ...previous, [id]: '' }));
      await reload();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <PageHeader
          title="Approvals"
          subtitle="Bigger payments wait here for a person to say yes or no. Nothing moves until you decide."
        />
        {offline && <OfflineNotice />}
        {notice && (
          <div role="status" className="p-gutter-sm rounded bg-surface-container-lowest border border-outline-variant font-body text-body-sm text-on-surface">
            {notice}
          </div>
        )}

        {pending.length === 0 ? (
          <Empty title="You are all caught up" text="No payments are waiting for you right now." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            {pending.map((e) => {
              const seconds = e.expires_at ? Math.max(0, Math.ceil((Date.parse(e.expires_at) - now) / 1000)) : null;
              const disabled = offline || submitting !== null || seconds === 0;
              return (
                <Card key={e.execution_id} className="flex flex-col gap-gutter-md">
                  <div>
                    <p className="font-headline text-headline-md text-on-surface">{money(amountOf(e)) || 'Payment'}</p>
                    <p className="font-title text-title-sm text-on-surface-variant">Request {shortRef(e.execution_id)}</p>
                  </div>
                  <p className="font-body text-body-sm text-on-surface">{plainReason(e.reason_codes)}</p>
                  <p>{seconds === null ? 'No expiry recorded' : seconds === 0 ? 'Expired' :
                    'Expires in ' + Math.floor(seconds / 60) + 'm ' + (seconds % 60) + 's'}</p>
                  <details>
                    <summary className="cursor-pointer">Review request payload</summary>
                    <p className="font-mono text-body-sm">{e.tool}</p>
                    <pre className="overflow-auto whitespace-pre-wrap break-all">{JSON.stringify(e.input, null, 2) ?? 'Payload unavailable'}</pre>
                  </details>
                  <label className="flex flex-col gap-1">
                    Decision reason (optional)
                    <textarea className="rounded border border-outline-variant p-2" value={reasons[e.execution_id] ?? ''}
                      onChange={(event) => setReasons({ ...reasons, [e.execution_id]: event.target.value })} />
                  </label>
                  <div className="flex gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                    <button type="button" disabled={disabled} className={primaryBtn} onClick={() => decide(e.execution_id, 'APPROVED')}>
                      Approve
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
