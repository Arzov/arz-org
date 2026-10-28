import { GitCommitHorizontal } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, failureMessage, request } from './api';
import { Button } from './ui/Button';
import { ConnectorCard } from './ui/ConnectorCard';

interface Identity { name: string; email: string; from: 'github' | 'custom' }
const path = '/api/runtime/github/identity';

/** Who the person's commits are signed as: their GitHub account's name and email until they (or their agent) change it. */
export function GitIdentityCard({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [identity, setIdentity] = useState<Identity | null | undefined>(undefined);
  const [editing, setEditing] = useState<{ name: string; email: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void request(path).then(async response => setIdentity((await response.json() as { identity: Identity | null }).identity)).catch(failure => {
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired();
    });
  }, [onSessionExpired]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setPending(true); setError('');
    try {
      setIdentity((await (await request(path, editing!, undefined, 'PUT')).json() as { identity: Identity }).identity);
      setEditing(null);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired();
      else setError(failure instanceof ApiError && failure.detail ? failure.detail : failureMessage(failure, 'Unable to change the Git identity.'));
    } finally { setPending(false); }
  }

  if (identity === undefined) return null;
  return <ConnectorCard id="git-identity" icon={GitCommitHorizontal} title="Git identity" state={identity ? { label: identity.from === 'github' ? 'From your GitHub account' : 'Set by you', tone: 'neutral' } : null}>
    {identity ? <p><code>{identity.name} &lt;{identity.email}&gt;</code></p> : <p className="muted">Connect GitHub to take its name and email, or set them yourself.</p>}
    <p className="form-note">Your commits, and your agents' commits, are signed with it. Your agent can change it when you ask; your organization's skills may say which email to use.</p>
    {editing ? <form className="identity-form" onSubmit={save}>
      <label htmlFor="git-identity-name">Name</label>
      <input id="git-identity-name" autoComplete="name" required maxLength={100} value={editing.name} onChange={event => setEditing({ ...editing, name: event.target.value })} />
      <label htmlFor="git-identity-email">Email</label>
      <input id="git-identity-email" type="email" autoComplete="email" required maxLength={254} value={editing.email} onChange={event => setEditing({ ...editing, email: event.target.value })} />
      <div className="form-actions"><Button type="submit" variant="primary" disabled={pending}>Save</Button><Button onClick={() => { setEditing(null); setError(''); }}>Cancel</Button></div>
    </form> : <div className="form-actions"><Button onClick={() => setEditing({ name: identity?.name ?? '', email: identity?.email ?? '' })}>{identity ? 'Change' : 'Set it'}</Button></div>}
    {error && <p className="error" role="alert">{error}</p>}
  </ConnectorCard>;
}
