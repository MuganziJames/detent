import { useEffect, useState, type FormEvent } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { Card, PageHeader, ghostBtn, primaryBtn } from '../components/ConsoleUI';
import {
  listConnectors,
  probeConnector,
  revokeConnectorCredential,
  upsertConnectorCredential,
  type ConnectorStatus,
  type ProbeResult,
} from '../lib/api';

export function ConnectedAppsPage() {
  const [connectors, setConnectors] = useState<ConnectorStatus[]>([]);
  const [editing, setEditing] = useState<ConnectorStatus | null>(null);
  const [secret, setSecret] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [authType, setAuthType] = useState<'bearer' | 'basic' | 'custom_header'>('bearer');
  const [probes, setProbes] = useState<Record<string, ProbeResult>>({});
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const list = await listConnectors();
    setConnectors(list);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  function openEditor(c: ConnectorStatus) {
    setEditing(c);
    setSecret('');
    setBaseUrl(c.base_url || '');
    setAuthType(c.auth_type || 'bearer');
    setNotice('');
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!editing || !secret.trim()) return;
    setBusy(true);
    setNotice('');
    try {
      const updated = await upsertConnectorCredential(editing.connector_id, {
        display_name: editing.display_name,
        base_url: baseUrl.trim(),
        auth_type: authType,
        secret: secret.trim(),
      });
      setNotice(`Saved encrypted key for ${updated.display_name} (${updated.masked_preview}, v${updated.key_version}).`);
      setEditing(null);
      setSecret('');
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not save credential.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(c: ConnectorStatus) {
    setBusy(true);
    setNotice('');
    try {
      await revokeConnectorCredential(c.connector_id);
      setNotice(`Revoked key for ${c.display_name}. Outbound calls will fail closed until rotated.`);
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not revoke credential.');
    } finally {
      setBusy(false);
    }
  }

  async function handleProbe(c: ConnectorStatus) {
    setBusy(true);
    try {
      const res = await probeConnector(c.connector_id);
      setProbes((prev) => ({ ...prev, [c.connector_id]: res }));
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <PageHeader
          title="Connected apps"
          subtitle="Store your payment and finance API keys inside Detent's encrypted vault. Your AI agents never see or hold these secrets."
        />

        {notice && (
          <div className="p-gutter-sm rounded bg-surface-container-lowest border border-outline-variant font-body text-body-sm text-on-surface">
            {notice}
          </div>
        )}

        {editing && (
          <Card className="flex flex-col gap-gutter-md border-primary">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface">
                {editing.configured ? 'Rotate key' : 'Connect key'}: {editing.display_name}
              </h2>
              <button type="button" onClick={() => setEditing(null)} className="font-label text-label-sm text-on-surface-variant cursor-pointer">
                Cancel
              </button>
            </div>
            <form onSubmit={handleSave} className="flex flex-col gap-gutter-sm">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface">API secret (encrypted with AES-256-GCM)</span>
                  <input
                    type="password"
                    required
                    placeholder="sk_live_..."
                    value={secret}
                    onChange={(e) => setSecret(e.target.value)}
                    className="px-gutter-sm py-gutter-sm rounded border border-outline-variant bg-surface font-mono text-mono-sm text-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface">Authentication type</span>
                  <select
                    value={authType}
                    onChange={(e) => setAuthType(e.target.value as 'bearer' | 'basic' | 'custom_header')}
                    className="px-gutter-sm py-gutter-sm rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface"
                  >
                    <option value="bearer">Bearer token</option>
                    <option value="custom_header">API key header (X-API-Key)</option>
                    <option value="basic">Basic auth</option>
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Upstream API URL (optional, used for Test connection)</span>
                <input
                  type="url"
                  placeholder="https://api.your-erp.internal/health"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  className="px-gutter-sm py-gutter-sm rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface"
                />
              </label>
              <div className="flex items-center gap-gutter-sm pt-1">
                <button type="submit" disabled={busy} className={primaryBtn}>
                  Encrypt &amp; save
                </button>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Secrets are never shown in plaintext again after saving.
                </span>
              </div>
            </form>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {connectors.map((c) => {
            const probe = probes[c.connector_id];
            return (
              <Card key={c.connector_id} className="flex flex-col justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <h2 className="font-title text-title-md text-on-surface">{c.display_name}</h2>
                    <span
                      className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                        c.configured
                          ? 'bg-success-container text-on-success-container'
                          : c.revoked
                            ? 'bg-error-container text-on-error-container'
                            : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {c.configured ? 'Vaulted' : c.revoked ? 'Revoked' : 'Sandbox mode'}
                    </span>
                  </div>
                  <p className="font-mono text-mono-sm text-on-surface-variant">
                    {c.configured ? `${c.masked_preview} · AES-256-GCM · v${c.key_version}` : 'No external secret stored yet'}
                  </p>
                  {c.base_url && (
                    <p className="font-body text-body-sm text-on-surface-variant truncate">{c.base_url}</p>
                  )}
                  {probe && (
                    <p
                      className={`font-body text-body-sm ${
                        probe.ok ? 'text-success' : 'text-error'
                      }`}
                    >
                      {probe.ok ? 'Connected' : 'Failed'}: {probe.message} ({probe.latency_ms}ms)
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-gutter-xs pt-gutter-sm border-t border-outline-variant">
                  <button type="button" disabled={busy} onClick={() => openEditor(c)} className={primaryBtn}>
                    {c.configured ? 'Rotate key' : 'Add key'}
                  </button>
                  {c.configured && (
                    <>
                      <button type="button" disabled={busy} onClick={() => handleProbe(c)} className={ghostBtn}>
                        Test connection
                      </button>
                      <button type="button" disabled={busy} onClick={() => handleRevoke(c)} className={ghostBtn}>
                        Revoke
                      </button>
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </ConsoleLayout>
  );
}
