import { useEffect, useState, type FormEvent } from 'react';
import { ConsoleLayout } from '../components/ConsoleLayout';
import { Card, PageHeader, primaryBtn } from '../components/ConsoleUI';
import { createApiKey, listApiKeys, revokeApiKey, type APIKeyRecord } from '../lib/api';

export function SettingsPage() {
  const [email, setEmail] = useState(true);
  const [weekly, setWeekly] = useState(true);
  const [keys, setKeys] = useState<APIKeyRecord[]>([]);
  const [keyName, setKeyName] = useState('');
  const [keyRole, setKeyRole] = useState<'execute' | 'approve' | 'admin'>('execute');
  const [newKey, setNewKey] = useState<APIKeyRecord | null>(null);
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    listApiKeys().then(setKeys).catch(() => {});
  }, []);

  async function handleCreateKey(e: FormEvent) {
    e.preventDefault();
    if (!keyName.trim()) return;
    setErrMsg('');
    try {
      const created = await createApiKey(keyName.trim(), keyRole);
      setNewKey(created);
      setKeyName('');
      setKeys((prev) => [created, ...prev]);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not create API key.');
    }
  }

  async function handleRevoke(keyId: string) {
    setErrMsg('');
    try {
      await revokeApiKey(keyId);
      setKeys((prev) => prev.filter((k) => k.key_id !== keyId));
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not revoke key.');
    }
  }

  return (
    <ConsoleLayout>
      <div className="flex flex-col gap-gutter-lg">
        <PageHeader title="Settings" subtitle="Manage your workspace, notifications, and scoped access keys for your AI assistants." />

        <Card className="flex flex-col gap-gutter-md">
          <div>
            <h2 className="font-title text-title-md text-on-surface">Access keys</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Give each AI assistant or team member a scoped key so agents that request payments cannot approve their own requests.
            </p>
          </div>

          <form onSubmit={handleCreateKey} className="flex flex-wrap items-end gap-gutter-sm">
            <label className="flex flex-col gap-1 flex-1 min-w-48">
              <span className="font-label text-label-sm text-on-surface">Key name</span>
              <input
                type="text"
                required
                placeholder="e.g. Accounts payable bot"
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                className="px-gutter-sm py-gutter-sm rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">Permission</span>
              <select
                value={keyRole}
                onChange={(e) => setKeyRole(e.target.value as 'execute' | 'approve' | 'admin')}
                className="px-gutter-sm py-gutter-sm rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface"
              >
                <option value="execute">Request payments</option>
                <option value="approve">Approve payments</option>
                <option value="admin">Full admin</option>
              </select>
            </label>
            <button type="submit" className={primaryBtn}>Create key</button>
          </form>

          {errMsg && <p className="font-body text-body-sm text-error">{errMsg}</p>}
          {newKey?.plaintext_key && (
            <div className="p-gutter-sm rounded bg-success-container text-on-success-container flex flex-col gap-1">
              <p className="font-label text-label-md">Copy your new key now. It will not be shown again.</p>
              <code className="font-mono text-mono-sm break-all">{newKey.plaintext_key}</code>
            </div>
          )}

          {keys.length > 0 && (
            <div className="divide-y divide-outline-variant border-t border-outline-variant pt-gutter-xs">
              {keys.map((k) => (
                <div key={k.key_id} className="py-gutter-xs flex items-center justify-between gap-gutter-sm">
                  <div>
                    <p className="font-title text-title-sm text-on-surface">{k.name}</p>
                    <p className="font-mono text-mono-sm text-on-surface-variant">{k.prefix}...</p>
                  </div>
                  <div className="flex items-center gap-gutter-sm">
                    <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label text-label-sm">
                      {k.role}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRevoke(k.key_id)}
                      className="font-label text-label-sm text-error hover:underline cursor-pointer"
                    >
                      Revoke
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-md text-on-surface">Notifications</h2>
          <label className="flex items-center justify-between gap-gutter-md cursor-pointer">
            <span className="font-body text-body-md text-on-surface">Email me when a payment needs approval</span>
            <input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} className="w-5 h-5" />
          </label>
          <label className="flex items-center justify-between gap-gutter-md cursor-pointer">
            <span className="font-body text-body-md text-on-surface">Send me a weekly summary</span>
            <input type="checkbox" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} className="w-5 h-5" />
          </label>
        </Card>
      </div>
    </ConsoleLayout>
  );
}
