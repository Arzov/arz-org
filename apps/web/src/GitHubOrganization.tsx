import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, failureMessage, request } from './api';
import { Button } from './ui/Button';
import { GitHubIcon } from './ui/BrandIcons';
import { ConnectorCard, type ConnectorState } from './ui/ConnectorCard';
import { Notice } from './ui/Notice';

const unauthorized = (error: unknown) => error instanceof ApiError && error.status === 401;
const reason = (error: unknown, fallback: string) => failureMessage(error, error instanceof ApiError && error.detail ? error.detail : fallback);

export interface GitHubLink { login: string | null; membership: 'unlinked' | 'member' | 'not-member' | 'not-connected' }

/** The organization's linked GitHub organization: admins link and unlink it; every member sees whether they qualify. */
export function GitHubOrganization({ admin, onSessionExpired, onLink }: { admin: boolean; onSessionExpired: () => void; onLink?: (link: GitHubLink) => void }) {
  const [link, setLink] = useState<GitHubLink | null>(null);
  const [login, setLogin] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function send(method: 'PUT' | 'DELETE' | undefined, body?: object) {
    setPending(true);
    setError('');
    try {
      const response = await request('/api/organization/github', body, undefined, method);
      const next = await response.json() as GitHubLink;
      if (typeof next.membership !== 'string') throw new Error('Invalid GitHub organization response');
      setLink(next);
      onLink?.(next);
      setLogin('');
    } catch (failure) {
      if (unauthorized(failure)) onSessionExpired();
      else if (link) setError(reason(failure, 'Unable to update the GitHub organization. Try again.'));
    } finally {
      setPending(false);
    }
  }
  useEffect(() => { void send(undefined); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!link) return null;
  const state: ConnectorState = !link.login ? { label: 'Not linked', tone: 'neutral' } : link.membership === 'member' ? { label: 'Linked', tone: 'success' } : { label: 'Action needed', tone: 'warning' };
  return <ConnectorCard id="github-organization" icon={GitHubIcon} title="GitHub organization" state={state}>
    <p className="muted">Repositories come from this GitHub organization. Every member must belong to it; others are blocked from repositories until they do.</p>
    {link.login && link.membership === 'member' && <p>Linked to {link.login} on GitHub.</p>}
    {link.membership === 'not-member' && <Notice tone="error">Your GitHub account is not a member of {link.login}. Repositories are blocked for you until an admin of that GitHub organization invites you.</Notice>}
    {link.membership === 'not-connected' && <Notice tone="error">Connect your GitHub account in Connectors to use the repositories of {link.login}.</Notice>}
    {error && <Notice tone="error">{error}</Notice>}
    {admin && (link.login
      ? <Button onClick={() => void send('DELETE')} disabled={pending}>Unlink GitHub organization</Button>
      : <form onSubmit={event => { event.preventDefault(); void send('PUT', { login: login.trim() }); }} aria-busy={pending}>
        <fieldset disabled={pending}>
          <label htmlFor="github-organization">GitHub organization name</label>
          <input id="github-organization" autoComplete="off" required value={login} onChange={event => setLogin(event.target.value)} />
          <button type="submit" className="primary">Link GitHub organization</button>
        </fieldset>
      </form>)}
  </ConnectorCard>;
}
