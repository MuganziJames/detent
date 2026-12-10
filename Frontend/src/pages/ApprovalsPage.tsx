import { useState } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { Card, Empty, OfflineNotice, PageHeader, ghostBtn, primaryBtn } from '../components/ConsoleUI';
import { submitApproval } from '../lib/api';
import { amountOf, money, plainReason, shortRef } from '../lib/plain';
import { useExecutions } from '../lib/useExecutions';

export function ApprovalsPage() {
  const { items, offline, reload } = useExecutions();
  const [notice, setNotice] = useState('');
  const pending = items.filter((e) => e.state === 'AWAITING_APPROVAL');

  async function decide(id: string, decision: 'APPROVED' | 'REJECTED') {
    setNotice('');
    try {
      await submitApproval({
        approval_id: `appr_${Date.now()}`,
        execution_id: id,
        session_id: 'console_sess_1',
        approver_id: 'treasury_officer_1',
        decision,
      });
      setNotice(decision === 'APPROVED' ? 'Approved. The payment is being sent after one last safety check.' : 'Declined. No money was sent.');
      await reload();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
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
          <div className="p-gutter-sm rounded bg-surface-container-lowest border border-outline-variant font-body text-body-sm text-on-surface">
            {notice}
          </div>
        )}

        {pending.length === 0 ? (
          <Empty title="You are all caught up" text="No payments are waiting for you right now." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            {pending.map((e) => (
              <Card key={e.execution_id} className="flex flex-col gap-gutter-md">
                <div>
                  <p className="font-headline text-headline-md text-on-surface">{money(amountOf(e)) || 'Payment'}</p>
                  <p className="font-title text-title-sm text-on-surface-variant">Request {shortRef(e.execution_id)}</p>
                </div>
                <p className="font-body text-body-sm text-on-surface">{plainReason(e.reason_codes)}</p>
                <div className="flex gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                  <button type="button" className={primaryBtn} onClick={() => decide(e.execution_id, 'APPROVED')}>
                    Approve Payout
                  </button>
                  <button type="button" className={ghostBtn} onClick={() => decide(e.execution_id, 'REJECTED')}>
                    Decline
                  </button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </ConsoleLayout>
  );
}
