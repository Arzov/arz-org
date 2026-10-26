import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { ClaudeStatus } from '../../../packages/runner/src/claude-auth';
import { ApiError, failureMessage, request } from './api';

const base = '/api/runtime/claude';

export function ClaudeRuntime({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [status, setStatus] = useState<ClaudeStatus | null>(null);
  const [url, setUrl] = useState('');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const act = useCallback(async (path: string, body: object | undefined, failure: string) => {
    setPending(true); setError('');
    try {
      const data = await (await request(path, body)).json() as { status?: ClaudeStatus; url?: string };
      if (data.status) setStatus(data.status);
      return data;
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      else setError(caught instanceof ApiError && (caught.status < 500 || caught.status === 503) ? failure : failureMessage(caught, failure));
    } finally { setPending(false); }
  }, [onSessionExpired]);

  useEffect(() => { void act(base, undefined, 'Unable to read the Claude Code status.'); }, [act]);

  async function connect() {
    const data = await act(`${base}/login`, {}, 'Claude sign-in could not start.');
    if (data?.url) setUrl(data.url);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const data = await act(`${base}/login/code`, { code }, 'The code was not accepted. Start a new sign-in.');
    setCode('');
    if (data) setUrl('');
  }
  async function cancel() {
    await act(`${base}/login/cancel`, {}, 'Unable to cancel the sign-in.');
    setUrl(''); setCode('');
  }

  return <div className="collaborators-page"><h1>Runtime</h1>
    <p className="muted">The CEO and Worker run Claude Code inside this installation. Connect one Claude account; its login stays in the private runtime volume.</p>
    {status && (!status.available ? <p className="notice">Claude Code CLI is not installed in this runtime. Rebuild the container image.</p>
      : status.loggedIn ? <p className="notice" role="status">Connected as {status.email ?? 'an unknown account'} · {status.authMethod}{status.subscriptionType ? ` · ${status.subscriptionType}` : ''}</p>
      : <p className="notice" role="status">Not connected</p>)}
    {status?.loginPending && !url && <p className="form-note">A sign-in is in progress. Connect again to reopen its link, or cancel it.</p>}
    {status?.available && !url && <div className="form-actions">
      {status.loggedIn ? <button type="button" disabled={pending} onClick={() => void act(`${base}/logout`, {}, 'Unable to disconnect Claude.')}>Disconnect</button>
        : <button className="primary" type="button" disabled={pending} onClick={() => void connect()}>Connect Claude</button>}
      {status.loginPending && <button type="button" disabled={pending} onClick={() => void cancel()}>Cancel sign-in</button>}
    </div>}
    {url && <form onSubmit={submit}>
      <p>1. <a href={url} target="_blank" rel="noopener noreferrer">Open Claude sign-in</a> and authorize this installation.</p>
      <p>2. Paste the code Claude shows you.</p>
      <label htmlFor="claude-code">Authorization code</label>
      <input id="claude-code" autoComplete="off" spellCheck={false} value={code} onChange={event => setCode(event.target.value)} />
      <div className="form-actions"><button type="button" disabled={pending} onClick={() => void cancel()}>Cancel sign-in</button>
        <button className="primary" type="submit" disabled={pending || !code.trim()}>Complete sign-in</button></div>
    </form>}
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}
