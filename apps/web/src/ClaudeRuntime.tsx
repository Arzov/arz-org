import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { ClaudeStatus } from '../../../packages/runner/src/claude-auth';
import { ApiError, failureMessage, request } from './api';
import { DeviceConnection } from './DeviceConnection';
import { GitIdentityCard } from './GitIdentity';
import { GoogleCloudCard } from './GoogleCloud';
import { GoogleDriveCard } from './GoogleDrive';
import { useProviderUsage } from './providerUsage';
import type { RuntimeUsage } from '../../../packages/domain/src/runtimes';
import { ClaudeIcon, GitHubIcon, OpenAIIcon } from './ui/BrandIcons';
import { Button } from './ui/Button';
import { ConnectorCard } from './ui/ConnectorCard';
import { Notice } from './ui/Notice';
import { PageHeader } from './ui/PageHeader';
import { OpenCodeProviders } from './OpenCodeProviders';

const base = '/api/runtime/claude';

export function ClaudeRuntime({ onSessionExpired, usage }: { onSessionExpired: () => void; usage?: RuntimeUsage | null }) {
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

  const state = !status ? null : !status.available ? { label: 'Not installed', tone: 'warning' as const }
    : status.loggedIn ? { label: `Connected as ${status.email ?? 'an unknown account'}`, tone: 'success' as const } : { label: 'Not connected', tone: 'neutral' as const };
  return <ConnectorCard id="claude" icon={ClaudeIcon} title="Claude Code" state={state} usage={usage}>
    <p className="muted">Your Claude subscription, used by the agents in your chats. The login stays in your private runtime home.{status?.loggedIn ? ` ${status.authMethod}${status.subscriptionType ? ` · ${status.subscriptionType}` : ''}.` : ''}</p>
    {status && !status.available && <p className="notice is-warning">Claude Code CLI is not installed in this runtime. Rebuild the container image.</p>}
    {status?.loginPending && !url && <p className="form-note">A sign-in is in progress. Connect again to reopen its link, or cancel it.</p>}
    {status?.available && !url && <div className="form-actions">
      {status.loggedIn ? <button type="button" disabled={pending} onClick={() => void act(`${base}/logout`, {}, 'Unable to disconnect Claude.')}>Disconnect</button>
        : <button className="primary" type="button" disabled={pending} onClick={() => void connect()}>Connect Claude</button>}
      {status.loginPending && <button type="button" className="ghost" disabled={pending} onClick={() => void cancel()}>Cancel sign-in</button>}
    </div>}
    {url && <form className="device-code" onSubmit={submit}>
      <ol><li><a href={url} target="_blank" rel="noopener noreferrer">Open Claude sign-in</a> and authorize this installation.</li><li>Paste the code Claude shows you.</li></ol>
      <label htmlFor="claude-code">Authorization code</label>
      <input id="claude-code" autoComplete="off" spellCheck={false} value={code} onChange={event => setCode(event.target.value)} />
      <div className="form-actions"><button type="button" className="ghost" disabled={pending} onClick={() => void cancel()}>Cancel sign-in</button>
        <button className="primary" type="submit" disabled={pending || !code.trim()}>Complete sign-in</button></div>
    </form>}
    {error && <p className="error" role="alert">{error}</p>}
  </ConnectorCard>;
}

/** Each person connects and uses their own provider accounts. */
export function RuntimePage({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [githubConnected, setGithubConnected] = useState<boolean | null>(null);
  // The last reading appears at once; opening the page always asks every provider for a fresh one.
  const { usage, updating, error: usageError, load: loadUsage, refresh: refreshUsage } = useProviderUsage(onSessionExpired);
  useEffect(() => { void loadUsage().then(() => refreshUsage()); }, [loadUsage, refreshUsage]);
  const of = (harness: RuntimeUsage['harness']) => usage?.find(entry => entry.harness === harness);
  return <div className="runtime-page">
    <PageHeader title="Connectors" description="Connect your own subscriptions and GitHub account. Agents in your chats use your connections and permissions; nobody else can use them."
      actions={<Button icon={RefreshCw} aria-busy={updating.length > 0} className={updating.length ? 'is-refreshing' : ''} disabled={updating.length > 0} onClick={() => void refreshUsage()}>Refresh usage</Button>} />
    {/* With values on screen a failed refresh keeps them quietly; an error shows only when there is nothing to show. */}
    {usageError && !usage?.length && <Notice tone="error">{usageError}</Notice>}
    <ClaudeRuntime onSessionExpired={onSessionExpired} usage={of('claude')} />
    <DeviceConnection name="codex" title="Codex" icon={OpenAIIcon} description="Your ChatGPT plan, signed in with a one-time device code." usage={of('codex')} onSessionExpired={onSessionExpired} />
    <OpenCodeProviders onSessionExpired={onSessionExpired} usage={of('opencode')} onUsageRefresh={() => refreshUsage('opencode')} />
    <DeviceConnection name="github" title="GitHub" icon={GitHubIcon} description="Your GitHub account: you and your agents see the repositories you can access."
      note="You and your agents use this login for git and gh, with exactly your permissions on GitHub." onSessionExpired={onSessionExpired} onConnected={connected => setGithubConnected(connected)} />
    <GoogleCloudCard onSessionExpired={onSessionExpired} />
    <GoogleDriveCard onSessionExpired={onSessionExpired} />
    {/* Connecting GitHub takes that account's name and email, so the card reads them again. */}
    <GitIdentityCard key={String(githubConnected)} onSessionExpired={onSessionExpired} />
  </div>;
}
