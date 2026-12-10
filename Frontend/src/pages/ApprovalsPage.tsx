import { useEffect, useState } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { listExecutions, submitApproval, type ExecutionOutcome } from '../lib/api';

export function ApprovalsPage() {
  const [pending, setPending] = useState<ExecutionOutcome[]>([]);
  const [notice, setNotice] = useState('');

  async function load() {
    try {
      const all = await listExecutions();
      setPending(all.filter((e) => e.state === 'AWAITING_APPROVAL'));
    } catch {
      setPending([]);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function decide(executionId: string, decision: 'APPROVED' | 'REJECTED') {
    setNotice('');
    try {
      const res = await submitApproval({
        approval_id: `appr_${Date.now()}`,
        execution_id: executionId,
        session_id: 'console_sess_1',
        approver_id: 'treasury_officer_1',
        decision,
      });
      setNotice(`${executionId}: ${decision} -> ${res.state} (${res.verdict})`);
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Approval request failed');
    }
  }

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <div>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Approvals Queue
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Every approval is single-use, enforces Segregation of Duties, and triggers fresh
            RE_EVALUATING before execution.
          </p>
        </div>

        {notice && (
          <div className="p-gutter-sm rounded bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface">
            {notice}
          </div>
        )}

        {pending.length === 0 ? (
          <div className="p-gutter-xl rounded-md bg-surface-container-lowest border border-outline-variant text-center flex flex-col gap-gutter-xs">
            <p className="font-title text-title-md text-on-surface">No pending escalations</p>
            <p className="font-body text-body-sm text-on-surface-variant">
              Trigger a $1,200 Escalation from the Live Console to test single-use approval and
              post-approval re-evaluation.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            {pending.map((item) => (
              <article
                key={item.execution_id}
                className="p-gutter-md rounded-md bg-surface-container-lowest border border-outline-variant flex flex-col gap-gutter-md"
              >
                <div className="flex items-start justify-between gap-gutter-sm">
                  <div>
                    <h2 className="font-mono text-mono-md text-on-surface">{item.execution_id}</h2>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {(item.reason_codes || []).join(', ')}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                    AWAITING_APPROVAL
                  </span>
                </div>

                <div className="flex items-center gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                  <button
                    type="button"
                    onClick={() => decide(item.execution_id, 'APPROVED')}
                    className="px-gutter-md py-gutter-xs rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-md cursor-pointer"
                  >
                    Approve Payout
                  </button>
                  <button
                    type="button"
                    onClick={() => decide(item.execution_id, 'REJECTED')}
                    className="px-gutter-md py-gutter-xs rounded bg-surface text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-md cursor-pointer"
                  >
                    Deny
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </ConsoleLayout>
  );
}
