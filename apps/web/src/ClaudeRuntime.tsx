import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { ClaudeStatus } from '../../../packages/runner/src/claude-auth';
import { ApiError, failureMessage, request } from './api';
import { DeviceConnection } from './DeviceConnection';
import { GitIdentityCard } from './GitIdentity';
import { GitHubOrganization, type GitHubLink } from './GitHubOrganization';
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

/** Administrator page: connect the agent runtimes and GitHub. Everything is stored in private runtime volumes. */
type Tab = 'organization' | 'mine';
const tabs: { key: Tab; label: string }[] = [{ key: 'organization', label: 'Organization' }, { key: 'mine', label: 'Mine' }];

/** Connectors: the organization's GitHub link (admins only) and the person's own subscriptions and GitHub. */
export function RuntimePage({ admin = false, onSessionExpired }: { admin?: boolean; onSessionExpired: () => void }) {
  // Only admins see the organization's GitHub; members see their own connectors directly.
  const [tab, setTab] = useState<Tab>(admin ? 'organization' : 'mine');
  const [github, setGithub] = useState<GitHubLink | null>(null);
  const [githubConnected, setGithubConnected] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<RuntimeUsage[] | null>(null);
  const [loadingUsage, setLoadingUsage] = useState(false);
  const [usageError, setUsageError] = useState('');
  const loadUsage = useCallback(async (refresh = false) => {
    setLoadingUsage(true); setUsageError('');
    try { setUsage(((await (await request(`/api/runtime/usage${refresh ? '?refresh=true' : ''}`)).json()) as { usage: RuntimeUsage[] }).usage); }
    catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      else setUsageError(failureMessage(caught, 'Unable to read provider usage.'));
    } finally { setLoadingUsage(false); }
  }, [onSessionExpired]);
  useEffect(() => { void loadUsage(); }, [loadUsage]);
  // Members never see the organization's GitHub card; they only need to know whether they belong to it.
  useEffect(() => {
    if (admin) return;
    void request('/api/organization/github').then(async response => setGithub(await response.json() as GitHubLink)).catch(caught => {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
    });
  }, [admin, onSessionExpired]);
  const of = (harness: RuntimeUsage['harness']) => usage?.find(entry => entry.harness === harness);
  // Nothing waits for the organization's GitHub: GitHub decides access. A member outside the linked organization is only warned.
  const githubWarning = github?.login && github.membership === 'not-member'
    ? `Your GitHub account is not a member of the ${github.login} organization on GitHub, so you may not reach its repositories. You can still connect and work with any repository you can access.` : undefined;
  return <div className="runtime-page">
    <PageHeader title="Connectors" description={`${admin ? "The organization's GitHub, and your" : 'Your'} own subscriptions and GitHub. Agents in your chats run with yours; nobody else can use them.`}
      actions={tab === 'mine' && <Button icon={RefreshCw} disabled={loadingUsage} onClick={() => void loadUsage(true)}>{loadingUsage ? 'Reading usage…' : 'Refresh usage'}</Button>} />
    {admin && <div className="tabs" role="tablist" aria-label="Connector groups">{tabs.map(entry => <button key={entry.key} type="button" role="tab" id={`connectors-tab-${entry.key}`} aria-controls="connectors-panel" aria-selected={tab === entry.key}
      className={tab === entry.key ? 'is-active' : undefined} onClick={() => setTab(entry.key)}>{entry.label}</button>)}</div>}
    <div id="connectors-panel" {...admin ? { role: 'tabpanel', 'aria-labelledby': `connectors-tab-${tab}` } : {}}>
      {/* Both panels stay mounted so the organization link is known when the GitHub card is shown; members never see this one. */}
      {admin && <div hidden={tab !== 'organization'}><GitHubOrganization admin onSessionExpired={onSessionExpired} onLink={setGithub} /></div>}
      <div hidden={tab !== 'mine'}>
        {usageError && <Notice tone="error">{usageError}</Notice>}
        <ClaudeRuntime onSessionExpired={onSessionExpired} usage={of('claude')} />
        <DeviceConnection name="codex" title="Codex" icon={OpenAIIcon} description="Your ChatGPT plan, signed in with a one-time device code." usage={of('codex')} onSessionExpired={onSessionExpired} />
        <OpenCodeProviders onSessionExpired={onSessionExpired} usage={of('opencode')} />
        <DeviceConnection name="github" title="GitHub" icon={GitHubIcon} description="Your GitHub account: you and your agents see the repositories you can access."
          note="You and your agents use this login for git and gh, with exactly your permissions on GitHub." warning={githubWarning} onSessionExpired={onSessionExpired} onConnected={connected => setGithubConnected(connected)} />
        {/* Connecting GitHub takes that account's name and email, so the card reads them again. */}
        <GitIdentityCard key={String(githubConnected)} onSessionExpired={onSessionExpired} />
      </div>
    </div>
  </div>;
}
