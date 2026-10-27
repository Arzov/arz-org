import { useCallback, useEffect, useState } from 'react';
import type { ConnectionStatus } from '../../../packages/runner/src/device-login';
import { ApiError, failureMessage, request } from './api';

/** Device-code sign-in (Codex, GitHub): the user opens a link and types the code shown here. */
export function DeviceConnection({ name, title, description, note, onSessionExpired, pollMs = 3000 }: {
  name: 'codex' | 'github'; title: string; description: string; note?: string; onSessionExpired: () => void; pollMs?: number;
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
  useEffect(() => {
    if (!login || status?.connected) return;
    const timer = setInterval(() => { void act(base, undefined, `Unable to read the ${title} status.`); }, pollMs);
    return () => clearInterval(timer);
  }, [login, status?.connected, act, base, title, pollMs]);
  useEffect(() => { if (status?.connected) setLogin(null); }, [status]);

  async function connect() {
    const data = await act(`${base}/login`, {}, 'Sign-in could not start.');
    if (data?.url && data.code) setLogin({ url: data.url, code: data.code });
  }

  return <section className="runtime-card" aria-labelledby={`${name}-title`}><h2 id={`${name}-title`}>{title}</h2>
    <p className="muted">{description}</p>
    {note && <p className="form-note">{note}</p>}
    {status && (!status.installed ? <p className="notice">{title} CLI is not installed in this runtime. Rebuild the container image.</p>
      : status.connected ? <p className="notice" role="status">Connected as {status.account ?? 'an account'}</p>
      : <p className="notice" role="status">Not connected</p>)}
    {login && !status?.connected ? <div className="device-code">
      <p>1. <a href={login.url} target="_blank" rel="noopener noreferrer">Open sign-in page</a></p>
      <p>2. Enter this code: <code className="device-code-value">{login.code}</code></p>
      <p className="muted">Waiting for authorization…</p>
      <div className="form-actions"><button type="button" disabled={pending} onClick={() => { void act(`${base}/login/cancel`, {}, 'Unable to cancel the sign-in.'); setLogin(null); }}>Cancel sign-in</button></div>
    </div> : status?.installed && <div className="form-actions">
      {status.connected ? <button type="button" disabled={pending} onClick={() => void act(`${base}/logout`, {}, `Unable to disconnect ${title}.`)}>Disconnect</button>
        : <button className="primary" type="button" disabled={pending} onClick={() => void connect()}>Connect {title}</button>}
    </div>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}
