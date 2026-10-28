import { Terminal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiError, failureMessage, request } from './api';
import { Button } from './ui/Button';
import { ConnectorCard, type ConnectorState } from './ui/ConnectorCard';
import { Notice } from './ui/Notice';

interface Access { mode: 'read' | 'write'; sandbox: { available: boolean; detail: string } }

/** Whether agents only read, or may run commands and change files inside a private sandbox: an admin's decision. */
export function AgentAccess({ admin, onSessionExpired }: { admin: boolean; onSessionExpired: () => void }) {
  const [access, setAccess] = useState<Access | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function send(body?: { mode: 'read' | 'write' }) {
    setPending(true);
    setError('');
    try {
      const next = await (await request('/api/organization/agent-access', body, undefined, body ? 'PUT' : undefined)).json() as Access;
      if (next.mode !== 'read' && next.mode !== 'write') throw new Error('Invalid agent access response');
      setAccess(next);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired();
      else if (access) setError(failure instanceof ApiError && failure.detail ? failure.detail : failureMessage(failure, 'Unable to change agent access. Try again.'));
    } finally { setPending(false); }
  }
  useEffect(() => { void send(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!access) return null;
  const state: ConnectorState = access.mode === 'write' ? { label: 'Can run commands', tone: 'warning' } : { label: 'Read-only', tone: 'neutral' };
  return <ConnectorCard id="agent-access" icon={Terminal} title="Agent access" state={state}>
    <p className="muted">{access.mode === 'write'
      ? 'Agents run commands and change files in a private sandbox: each run sees only its own folders, never other people\'s homes or the app\'s data. git and gh use the signed-in person\'s own GitHub login, so GitHub\'s permissions apply.'
      : 'Agents can read files and tasks but cannot change anything. Letting them run commands needs a sandbox on this server.'}</p>
    {!access.sandbox.available && <p className="form-note">Sandbox unavailable on this server: {access.sandbox.detail}</p>}
    {error && <Notice tone="error">{error}</Notice>}
    {admin && (access.mode === 'write'
      ? <Button onClick={() => void send({ mode: 'read' })} disabled={pending}>Back to read-only</Button>
      : <Button variant="primary" onClick={() => void send({ mode: 'write' })} disabled={pending || !access.sandbox.available}>Let agents run commands</Button>)}
  </ConnectorCard>;
}
