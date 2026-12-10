import { ConsoleLayout } from '../components/ConsoleLayout';

const CONNECTED_ADAPTERS = [
  {
    name: 'payouts.disburse_invoice',
    adapter: 'customer-payout-adapter',
    consistency: 'SERIALIZED + FENCED (erp_invoices)',
    reversibility: 'irreversible',
    capabilities: 'Idempotency-Key · Lookup Reconcile · ETag Pre-Commit Lock',
  },
  {
    name: 'erp_invoices',
    adapter: 'state-provider-erp',
    consistency: 'FENCED (ETag / If-Match)',
    reversibility: 'pre_commit_reservation',
    capabilities: 'max_age_ms: 30000 · singleflight coalesced',
  },
  {
    name: 'crm_accounts',
    adapter: 'state-provider-crm',
    consistency: 'OBSERVED (read-only)',
    reversibility: 'read_only',
    capabilities: 'max_age_ms: 60000 · payout_hold check',
  },
];

export function ConnectedAppsPage() {
  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <div>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Connected Apps &amp; Manifests
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Version-pinned tool manifests, verified execution capabilities, and MCP 2026-07-28
            ingress endpoints.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
          {CONNECTED_ADAPTERS.map((app) => (
            <article
              key={app.name}
              className="p-gutter-md rounded-md bg-surface-container-lowest border border-outline-variant flex flex-col gap-gutter-sm"
            >
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="font-mono text-mono-md text-on-surface">{app.name}</span>
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-success" aria-label="Active" />
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                Adapter: <code className="font-mono text-on-surface">{app.adapter}</code>
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Consistency: <span className="font-label text-on-surface">{app.consistency}</span>
              </p>
              <p className="font-mono text-mono-sm text-on-surface-variant pt-gutter-xs border-t border-outline-variant">
                {app.capabilities}
              </p>
            </article>
          ))}
        </div>
      </div>
    </ConsoleLayout>
  );
}
