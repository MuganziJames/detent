import { Link, useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { ActivityRow, Card, Empty, OfflineNotice, PageHeader, ghostBtn, primaryBtn } from '../components/ConsoleUI';
import {
  compensateExecution,
  getTimeline,
  verifyReceipt,
  type ExecutionOutcome,
  type TimelineEvent,
  type VerifyReceiptResponse,
} from '../lib/api';
import { amountOf, money, plainReason, plainStatus, shortRef } from '../lib/plain';
import { useExecutions } from '../lib/useExecutions';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'good', label: 'Paid' },
  { id: 'wait', label: 'Needs approval' },
  { id: 'bad', label: 'Stopped' },
] as const;

const STATE_LABELS: Record<string, string> = {
  RECEIVED: 'Request received',
  EVALUATING: 'Checked safety rules',
  AWAITING_APPROVAL: 'Paused for human approval',
  RE_EVALUATING: 'Re-checked live records',
  RESERVING: 'Locked invoice & budget',
  SIGNING_DECISION: 'Signed proof record',
  EXECUTING: 'Sent to payment rail',
  COMMITTED: 'Paid',
  DENIED: 'Stopped by rule',
  REFUSED: 'Stopped for safety',
  UNKNOWN_OUTCOME: 'Double-checking timeout',
  COMPENSATING: 'Reversing payment',
  COMPENSATED: 'Reversed cleanly',
  ESCALATED: 'Escalated to team',
};

export function ActivityPage() {
 const [searchParams] = useSearchParams();
  const { items, offline, reload } = useExecutions();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [open, setOpen] = useState<ExecutionOutcome | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [verifyRes, setVerifyRes] = useState<VerifyReceiptResponse | null>(null);
  const [actionMsg, setActionMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
 const requested=items.find((item) => item.execution_id===searchParams.get("execution"));
 if(requested) setOpen(requested);
 }, [items, searchParams]);

  const shown = items.filter((e) => filter === 'all' || plainStatus(e).tone === filter);

  useEffect(() => {
    setVerifyRes(null);
    setActionMsg('');
    if (!open) {
      setTimeline([]);
      return;
    }
    getTimeline(open.execution_id).then(setTimeline).catch(() => setTimeline([]));
  }, [open?.execution_id]);

  async function handleCompensate() {
    if (!open) return;
    setBusy(true);
    setActionMsg('');
    try {
      const updated = await compensateExecution(open.execution_id, 'operator_requested_reversal');
      setOpen(updated);
      setActionMsg('Payment reversed cleanly and monthly budget refunded.');
      await reload();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Could not reverse this payment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(tamper: boolean) {
    if (!open?.decision_receipt) return;
    setBusy(true);
    try {
      const receipt = tamper
        ? { ...open.decision_receipt, canonicalJson: open.decision_receipt.canonicalJson + 'X' }
        : open.decision_receipt;
      setVerifyRes(await verifyReceipt(receipt));
    } catch {
      setVerifyRes({ valid: false, error: 'Verification service unreachable.' });
    } finally {
      setBusy(false);
    }
  }

  const canReverse = open && open.state === 'COMMITTED' && open.tool === 'refunds.issue_refund';

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-10">
        <PageHeader
          title="Activity"
          subtitle="Every payment your AI requested, step-by-step history, one-click reversals, and live cryptographic proof verification."
        />
        {offline && <OfflineNotice />}
 {open?.state === "AWAITING_APPROVAL" && <Link className={primaryBtn} to={"/console/approvals?execution=" + encodeURIComponent(open.execution_id)}>Review this request</Link>}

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
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-1">
                  <h2 className="font-title text-title-md text-on-surface">
                    {open.tool === 'refunds.issue_refund' ? 'Refund' : 'Payment'} {shortRef(open.execution_id)}
                  </h2>
                  {amountOf(open) !== null && (
                    <p className="font-headline text-headline-md text-on-surface">{money(amountOf(open))}</p>
                  )}
                  <p className="font-title text-title-sm text-on-surface">{plainStatus(open).label}</p>
                  <p className="font-body text-body-sm text-on-surface-variant">{plainStatus(open).detail}</p>
                  <p className="font-body text-body-sm">Requested by {open.agent_id || "Unknown agent"} on behalf of {open.principal_id || "Unknown principal"}</p>
                  <p className="font-body text-body-sm text-on-surface">Why: {plainReason(open.reason_codes)}</p>
                </div>

                {canReverse && (
                  <div className="pt-gutter-sm border-t border-outline-variant flex flex-col gap-gutter-xs">
                    <button type="button" disabled={busy} onClick={handleCompensate} className={primaryBtn}>
                      Reverse refund
                    </button>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      Refunds can be undone cleanly and release the reserved monthly budget.
                    </span>
                  </div>
                )}
                {actionMsg && <p className="font-body text-body-sm text-on-surface">{actionMsg}</p>}

                {/* Step-by-Step Timeline */}
                {timeline.length > 0 && (
                  <div className="pt-gutter-sm border-t border-outline-variant flex flex-col gap-gutter-xs">
                    <h3 className="font-label text-label-sm text-on-surface-variant">STEP-BY-STEP HISTORY</h3>
                    <ol className="flex flex-col gap-1.5">
                      {timeline.map((ev, idx) => (
                        <li key={idx} className="font-body text-body-sm text-on-surface flex items-center justify-between gap-2">
                          <span>{STATE_LABELS[ev.to_state] ?? ev.to_state}</span>
                          <span className="font-mono text-mono-sm text-on-surface-variant">
                            {new Date(ev.at).toLocaleTimeString()}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* Live Receipt Verifier */}
                {open.decision_receipt && (
                  <div className="pt-gutter-sm border-t border-outline-variant flex flex-col gap-gutter-xs">
                    <h3 className="font-label text-label-sm text-on-surface-variant">TAMPER-PROOF RECORD</h3>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Signed with Ed25519 so auditors can verify this decision offline.
                    </p>
                    <div className="flex flex-wrap gap-gutter-xs">
                      <button type="button" disabled={busy} onClick={() => handleVerify(false)} className={ghostBtn}>
                        Verify proof
                      </button>
                      <button type="button" disabled={busy} onClick={() => handleVerify(true)} className={ghostBtn}>
                        Test 1-byte tamper
                      </button>
                    </div>
                    {verifyRes && (
                      <div
                        className={`p-gutter-sm rounded font-body text-body-sm ${
                          verifyRes.valid
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-error-container text-on-error-container'
                        }`}
                      >
                        {verifyRes.valid ? (
                          <>
                            <p className="font-label text-label-md">Verified authentic</p>
                            <p>Signer: {verifyRes.signer_id}</p>
                            <p className="font-mono text-mono-sm truncate">SHA-256: {verifyRes.content_sha256}</p>
                          </>
                        ) : (
                          <>
                            <p className="font-label text-label-md">Tampering detected</p>
                            <p>Signature check failed. The record was altered after signing.</p>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="font-body text-body-sm text-on-surface-variant">
                Select any payment to inspect its history, verify its signed proof, or reverse a refund.
              </p>
            )}
          </Card>
        </div>
      </div>
    </ConsoleLayout>
  );
}
