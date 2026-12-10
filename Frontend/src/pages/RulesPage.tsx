import { useState, type FormEvent } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { CodeBlock } from '../components/CodeBlock';
import { updatePolicyParams } from '../lib/api';

const CEL_TEMPLATE = `policy_id: POL-BOUNDED-PAYOUT@v1
target_tool: payouts.disburse_invoice
rules:
  - id: cross_system_and_provenance_check
    expr: >
      state.erp_invoices.status == "approved" &&
      state.erp_invoices.open_dispute == false &&
      state.crm_accounts.payout_hold == false &&
      input.recipient_hmac == state.erp_invoices.verified_vendor_hmac &&
      input.amount_minor <= state.erp_invoices.payable_balance_minor &&
      (budgets.vendor_30d_reserved_minor + input.amount_minor) <= params.vendor_30d_cap_minor
    on_fail: DENY

  - id: bounded_autonomy_ceiling
    expr: input.amount_minor > params.autonomous_ceiling_minor
    on_match: ESCALATE
    approvers_ref: params.approvers`;

export function RulesPage() {
  const [mode, setMode] = useState<'enforce' | 'shadow'>('enforce');
  const [ceilingUsd, setCeilingUsd] = useState('500');
  const [capUsd, setCapUsd] = useState('50000');
  const [savedMsg, setSavedMsg] = useState('');

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSavedMsg('');
    try {
      await updatePolicyParams('POL-BOUNDED-PAYOUT@v1', {
        tenant_id: 'default',
        mode,
        updated_by: 'console-risk-admin',
        params: {
          autonomous_ceiling_minor: Math.round(Number(ceilingUsd) * 100),
          vendor_30d_cap_minor: Math.round(Number(capUsd) * 100),
          approvers: ['treasury-ops'],
        },
      });
      setSavedMsg(`Saved to PostgreSQL policy_params (mode=${mode}, ceiling=$${ceilingUsd}, 30d cap=$${capUsd}).`);
    } catch (err) {
      setSavedMsg(err instanceof Error ? err.message : 'Could not reach backend on localhost:8080');
    }
  }

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <div>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Policy Rules &amp; Parameters
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Engineering owns versioned CEL templates in Git; Risk and Finance tune thresholds live
            without redeploying.
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="p-gutter-md md:p-gutter-lg rounded-md bg-surface-container-lowest border border-outline-variant flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
            <span className="font-mono text-mono-md text-on-surface">POL-BOUNDED-PAYOUT@v1</span>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as 'enforce' | 'shadow')}
              aria-label="Policy enforcement mode"
              className="px-gutter-sm py-gutter-xs rounded border border-outline-variant bg-surface font-label text-label-md text-on-surface"
            >
              <option value="enforce">enforce (fail-closed)</option>
              <option value="shadow">shadow (observe-only)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">
                Autonomous Ceiling (USD)
              </span>
              <input
                type="number"
                min="0"
                value={ceilingUsd}
                onChange={(e) => setCeilingUsd(e.target.value)}
                className="px-gutter-sm py-gutter-sm rounded border border-outline-variant bg-surface font-mono text-mono-md text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">
                30-Day Vendor Cap (USD)
              </span>
              <input
                type="number"
                min="0"
                value={capUsd}
                onChange={(e) => setCapUsd(e.target.value)}
                className="px-gutter-sm py-gutter-sm rounded border border-outline-variant bg-surface font-mono text-mono-md text-on-surface"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs">
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-md cursor-pointer"
            >
              Deploy Parameter Update
            </button>
            {savedMsg && (
              <span className="font-mono text-mono-sm text-on-surface-variant">{savedMsg}</span>
            )}
          </div>
        </form>

        <CodeBlock
          className="my-0"
          tabs={[{ label: 'manifests/payout-control.yaml (Git Template)', lang: 'yaml', code: CEL_TEMPLATE }]}
        />
      </div>
    </ConsoleLayout>
  );
}
