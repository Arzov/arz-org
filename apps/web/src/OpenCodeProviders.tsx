import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, failureMessage, request } from './api';

const GO = '/api/runtime/opencode/providers/opencode-go';

/** OpenCode Go subscription: an API key from opencode.ai/auth, sent once and never shown again. */
export function OpenCodeProviders({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const act = useCallback(async (path: string, body?: object, method?: 'PUT' | 'DELETE') => {
    setPending(true); setError('');
    try {
      const data = await (await request(path, body, undefined, method)).json() as { providers: { provider: string }[] };
      setConnected(data.providers.some(entry => entry.provider === 'opencode-go'));
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      else setError(caught instanceof ApiError && caught.status === 400 ? 'The API key was rejected.' : failureMessage(caught, 'Unable to update the OpenCode connection.'));
    } finally { setPending(false); }
  }, [onSessionExpired]);

  useEffect(() => { void act('/api/runtime/opencode'); }, [act]);

  async function connect(event: FormEvent) {
    event.preventDefault();
    await act(GO, { apiKey }, 'PUT');
    setApiKey('');
  }

  return <section className="runtime-card" aria-labelledby="opencode-title"><h2 id="opencode-title">OpenCode Go</h2>
    <p className="muted">Create an API key for your OpenCode Go subscription at <a href="https://opencode.ai/auth" target="_blank" rel="noopener noreferrer">opencode.ai/auth</a> and paste it here. Without it, OpenCode can still use the free OpenCode Zen models.</p>
    {connected !== null && (connected
      ? <><p className="notice" role="status">Connected to OpenCode Go</p>
        <div className="form-actions"><button type="button" disabled={pending} onClick={() => void act(GO, undefined, 'DELETE')}>Disconnect</button></div></>
      : <><p className="notice" role="status">Not connected</p>
        <form onSubmit={connect}>
          <label htmlFor="opencode-go-key">OpenCode Go API key</label>
          <input id="opencode-go-key" type="password" autoComplete="off" value={apiKey} onChange={event => setApiKey(event.target.value)} />
          <div className="form-actions"><button className="primary" type="submit" disabled={pending || !apiKey}>Connect OpenCode Go</button></div>
        </form></>)}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}
