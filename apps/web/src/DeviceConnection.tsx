import { ExternalLink, LoaderCircle, Plug } from 'lucide-react';
import type { IconComponent } from './ui/BrandIcons';
import { useCallback, useEffect, useState } from 'react';
import type { ConnectionStatus } from '../../../packages/runner/src/device-login';
import { ApiError, failureMessage, request } from './api';
import type { RuntimeUsage } from '../../../packages/domain/src/runtimes';
import { ConnectorCard } from './ui/ConnectorCard';

/** Device-code sign-in (Codex, GitHub): the user opens a link and types the code shown here. */
export function DeviceConnection({ name, title, icon, description, note, warning, usage, onSessionExpired, onConnected, pollMs = 3000 }: {
  name: 'codex' | 'github'; title: string; icon?: IconComponent; description: string; note?: string; warning?: string; usage?: RuntimeUsage | null; onSessionExpired: () => void;
  /** Called whenever the connection turns on or off. */
  onConnected?: (connected: boolean) => void; pollMs?: number;
}) {
  const base = `/api/runtime/${name}`;
  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  const [login, setLogin] = useState<{ url: string; code: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const act = useCallback(async (path: string, body: object | undefined, failure: string) => {
    setPending(true); setError('');
    try {
      const data = await (await request(path, body)).json() as { status?: ConnectionStatus; url?: string; code?: string };
      if (data.status) setStatus(data.status);
      return data;
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      else setError(caught instanceof ApiError && caught.status < 500 || (caught instanceof ApiError && caught.status === 503 && body) ? failure : failureMessage(caught, failure));
    } finally { setPending(false); }
  }, [onSessionExpired]);

  useEffect(() => { void act(base, undefined, `Unable to read the ${title} status.`); }, [act, base, title]);
  // Connected with permissions missing: the person can add them, and the code is shown until they are.
  const lacking = status?.connected ? status.missingScopes ?? [] : [];
  const settled = !!status?.connected && !lacking.length;
  useEffect(() => {
    if (!login || settled) return;
    const timer = setInterval(() => { void act(base, undefined, `Unable to read the ${title} status.`); }, pollMs);
    return () => clearInterval(timer);
  }, [login, settled, act, base, title, pollMs]);
  useEffect(() => { if (settled) setLogin(null); }, [settled]);
  useEffect(() => { if (status) onConnected?.(status.connected); }, [status?.connected]); // eslint-disable-line react-hooks/exhaustive-deps

  async function connect(upgrade = false) {
    const data = await act(`${base}/login`, upgrade ? { upgrade: true } : {}, 'Sign-in could not start.');
    if (data?.url && data.code) setLogin({ url: data.url, code: data.code });
  }

  const state = !status ? null : !status.installed ? { label: 'Not installed', tone: 'warning' as const }
    : status.connected ? { label: `Connected as ${status.account ?? 'an account'}`, tone: lacking.length ? 'warning' as const : 'success' as const } : { label: 'Not connected', tone: 'neutral' as const };
  return <ConnectorCard id={name} icon={icon ?? Plug} title={title} state={state} usage={usage}>
    <p className="muted">{description}</p>
    {note && <p className="form-note">{note}</p>}
    {warning && <p className="notice is-warning">{warning}</p>}
    {status && !status.installed && <p className="notice is-warning">{title} CLI is not installed in this runtime. Rebuild the container image.</p>}
    {lacking.length > 0 && !login && <p className="notice is-warning" role="status">This sign-in lacks permissions your agents need: <code>{lacking.join(', ')}</code>. Without <code>workflow</code> they cannot push changes to GitHub Actions workflows. Update the permissions to add them; your repositories stay connected.</p>}
    {login && !settled ? <div className="device-code">
      <ol><li><a href={login.url} target="_blank" rel="noopener noreferrer">Open sign-in page <ExternalLink size={12} aria-hidden="true" /></a></li>
        <li>Enter this code: <code className="device-code-value">{login.code}</code></li></ol>
      <div className="form-actions is-split"><span className="device-waiting"><LoaderCircle className="spinner" size={14} aria-hidden="true" />Waiting for authorization…</span>
        <button type="button" className="ghost" disabled={pending} onClick={() => { void act(`${base}/login/cancel`, {}, 'Unable to cancel the sign-in.'); setLogin(null); }}>Cancel sign-in</button></div>
    </div> : status?.installed && <div className="form-actions">
      {status.connected ? <>
        {lacking.length > 0 && <button className="primary" type="button" disabled={pending} onClick={() => void connect(true)}>Update permissions</button>}
        <button type="button" disabled={pending} onClick={() => void act(`${base}/logout`, {}, `Unable to disconnect ${title}.`)}>Disconnect</button></>
        : <button className="primary" type="button" disabled={pending} onClick={() => void connect()}>Connect {title}</button>}
    </div>}
    {error && <p className="error" role="alert">{error}</p>}
  </ConnectorCard>;
}
