import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, failureMessage, request } from './api';
import type { RuntimeUsage } from '../../../packages/domain/src/runtimes';
import { OpenCodeIcon } from './ui/BrandIcons';
import { ConnectorCard } from './ui/ConnectorCard';

interface ConnectionStatus { connected: boolean; configured: boolean }

/** One OpenCode key drives every internal provider; the provider IDs stay hidden from the person. */
export function OpenCodeProviders({ onSessionExpired, usage, onUsageRefresh }: { onSessionExpired: () => void; usage?: RuntimeUsage | null; onUsageRefresh?: () => Promise<void> | void }) {
  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await (await request('/api/runtime/opencode')).json() as { status: ConnectionStatus };
      setStatus(data.status);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      else setError(failureMessage(caught, 'Unable to read the OpenCode connection.'));
    }
  }, [onSessionExpired]);
  useEffect(() => { void load(); }, [load]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setPending(true); setError('');
    try {
      const data = await (await request('/api/runtime/opencode/key', { apiKey }, undefined, 'PUT')).json() as { status: ConnectionStatus };
      setStatus(data.status);
      setApiKey('');
      await onUsageRefresh?.();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      else if (caught instanceof ApiError && caught.status === 400) setError('The API key was rejected.');
      else setError(failureMessage(caught, 'Unable to connect OpenCode.'));
    } finally { setPending(false); }
  }

  async function disconnect() {
    setPending(true); setError('');
    try {
      const data = await (await request('/api/runtime/opencode/key', {}, undefined, 'DELETE')).json() as { status: ConnectionStatus };
      setStatus(data.status);
      setApiKey('');
      await onUsageRefresh?.();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      else setError(failureMessage(caught, 'Unable to disconnect OpenCode.'));
    } finally { setPending(false); }
  }

  const state = !status ? null : status.connected
    ? { label: 'Connected', tone: 'success' as const }
    : status.configured ? { label: 'Reconnect with one key', tone: 'warning' as const }
      : { label: 'Free models only', tone: 'neutral' as const };

  return <ConnectorCard id="opencode" icon={OpenCodeIcon} title="OpenCode" usage={usage} state={state}>
    <p className="muted">Connect one OpenCode API key for your OpenCode models. The key is sent once and is never shown again.</p>
    {status?.connected
      ? <div className="form-actions"><button type="button" disabled={pending} onClick={() => void disconnect()}>Disconnect</button></div>
      : formOpen
        ? <form className="inline-form" onSubmit={event => void save(event)}>
          <div><label htmlFor="opencode-key">OpenCode API key</label>
            <input id="opencode-key" type="password" autoComplete="off" placeholder="oc_sk_…" value={apiKey} onChange={event => setApiKey(event.target.value)} /></div>
          <button className="primary" type="submit" disabled={pending || !apiKey}>{pending ? 'Connecting…' : 'Connect OpenCode'}</button>
          <button type="button" className="ghost" disabled={pending} onClick={() => { setApiKey(''); setError(''); setFormOpen(false); }}>Cancel</button>
        </form>
        : <div className="form-actions"><button type="button" className="primary" onClick={() => { setError(''); setFormOpen(true); }}>Connect OpenCode</button></div>}
    {status?.configured && !status.connected && <p className="notice is-warning">Existing OpenCode credentials are split. Enter one key to consolidate the connection.</p>}
    {status?.connected && <p className="form-note">Account credit balance is not available through the supported API. Check credits in the <a href="https://opencode.ai/console" target="_blank" rel="noopener noreferrer">OpenCode Console</a>.</p>}
    {error && <p className="error" role="alert">{error}</p>}
  </ConnectorCard>;
}
