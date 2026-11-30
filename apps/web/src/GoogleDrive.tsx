import { Copy } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, failureMessage, request } from './api';
import { GoogleDriveIcon } from './ui/BrandIcons';
import { Button } from './ui/Button';
import { ConnectorCard } from './ui/ConnectorCard';

interface DriveStatus {
  configured: boolean; connected: boolean; needsReconnect: boolean; account: string | null;
  /** Only for an administrator: how the client is set up and what Google needs to be told. */
  admin?: { source: 'organization' | 'instance' | null; clientId: string | null; updatedAt: string | null; redirectUri: string; redirectUris?: string[]; scopes: string[] };
}
const path = '/api/connections/google-drive';
const OUTCOMES: Record<string, { tone: 'notice' | 'error'; text: string }> = {
  connected: { tone: 'notice', text: 'Google Drive is connected.' },
  denied: { tone: 'error', text: 'Drive access was not allowed. Connect again and allow it.' },
  error: { tone: 'error', text: 'Google Drive could not be connected. Try again.' },
};

/** What Google sent the browser back with, read once and removed from the address. */
function takeOutcome() {
  try {
    const url = new URL(window.location.href);
    const outcome = url.searchParams.get('google');
    if (!outcome) return null;
    url.searchParams.delete('google');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    return OUTCOMES[outcome] ?? null;
  } catch { return null; }
}

/**
 * Google Drive for the person, with the organization's own Google OAuth client behind it: an administrator adds the client once
 * (Zorg ships none), and everyone then connects with their own Google account, so Google decides what each can reach.
 */
export function GoogleDriveCard({ onSessionExpired, navigate = url => window.location.assign(url) }: { onSessionExpired: () => void; navigate?: (url: string) => void }) {
  const [status, setStatus] = useState<DriveStatus | null>(null);
  const [outcome] = useState(takeOutcome);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ clientId: '', clientSecret: '' });
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);

  const fail = useCallback((caught: unknown, fallback: string) => {
    if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
    else setError(caught instanceof ApiError && caught.detail ? caught.detail : failureMessage(caught, fallback));
  }, [onSessionExpired]);
  const load = useCallback(async () => {
    try { setStatus(await (await request(path)).json() as DriveStatus); }
    catch (caught) { fail(caught, 'Unable to read the Google Drive connection.'); }
  }, [fail]);
  useEffect(() => { void load(); }, [load]);

  async function act(name: string, work: () => Promise<void>) {
    setPending(name); setError(''); setNote('');
    try { await work(); } catch (caught) { fail(caught, 'That did not work.'); } finally { setPending(''); }
  }
  const connect = () => act('connect', async () => {
    const { url } = await (await request(`${path}/connect`, {})).json() as { url: string };
    navigate(url);
  });
  const disconnect = () => act('disconnect', async () => { await request(`${path}/disconnect`, {}); await load(); });
  const saveClient = (event: FormEvent) => { event.preventDefault(); void act('save', async () => {
    const result = await (await request(`${path}/client`, form, undefined, 'PUT')).json() as { validated: boolean };
    setEditing(false); setForm({ clientId: '', clientSecret: '' });
    setNote(result.validated ? 'Saved. Google recognized the client.' : 'Saved, but Google could not be reached to check it. Try connecting to confirm.');
    await load();
  }); };
  const removeClient = () => act('remove', async () => { await request(`${path}/client`, undefined, undefined, 'DELETE'); await load(); });
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* Copying is a convenience. */ }
  }

  if (!status) return error ? <p className="error" role="alert">{error}</p> : null;
  const admin = status.admin;
  const state = status.connected ? { label: 'Connected', tone: 'success' as const } : status.needsReconnect ? { label: 'Reconnect needed', tone: 'warning' as const } : { label: status.configured ? 'Not connected' : 'Not set up', tone: 'neutral' as const };
  const setup = admin && (editing || !status.configured);
  return <ConnectorCard id="google-drive" icon={GoogleDriveIcon} title="Google Drive" state={state}>
    <p>Your Google account's drives and shared drives: you and your agents reach the files your account can, nothing more.</p>
    {outcome && <p className={outcome.tone === 'error' ? 'error' : 'notice'} role="status">{outcome.text}</p>}
    {status.connected && <p><code>{status.account}</code></p>}
    {status.needsReconnect && <p className="notice is-warning" role="status">Google ended this connection (access was revoked or expired). Connect again to keep using Drive.</p>}
    {!status.configured && !admin && <p className="form-note">Google Drive is not set up for this organization yet. The owner of this instance has to add its Google OAuth client first.</p>}
    {status.configured && <div className="form-actions">
      {status.connected
        // Google asks which account to use, so another one can replace this connection without disconnecting first.
        ? <><Button disabled={pending === 'connect'} onClick={() => void connect()}>{pending === 'connect' ? 'Opening Google…' : 'Change account'}</Button>
          <Button disabled={pending === 'disconnect'} onClick={() => void disconnect()}>Disconnect</Button></>
        : <Button variant="primary" disabled={pending === 'connect'} onClick={() => void connect()}>{pending === 'connect' ? 'Opening Google…' : status.needsReconnect ? 'Reconnect Google Drive' : 'Connect Google Drive'}</Button>}
    </div>}
    {admin && status.configured && !editing && <p className="form-note">
      Client <code>{admin.clientId}</code> ({admin.source === 'instance' ? 'set by the server operator' : 'set by your organization'}).{' '}
      <button type="button" className="link-button" onClick={() => { setEditing(true); setError(''); setNote(''); }}>{admin.source === 'organization' ? 'Change' : 'Use your own'}</button>
      {admin.source === 'organization' && <>{' · '}<button type="button" className="link-button" disabled={pending === 'remove'} onClick={() => void removeClient()}>Remove</button></>}
    </p>}
    {admin && status.configured && !editing && (admin.redirectUris ?? []).length > 0 && <div className="form-note drive-redirects">
      <p>Google only signs in through redirect URIs registered on this client (Google Cloud → Credentials → the OAuth client → Authorized redirect URIs). Register every address people use, or Google answers <code>redirect_uri_mismatch</code>:</p>
      <ul>{admin.redirectUris!.map(uri => <li key={uri}><span className="drive-redirect"><code>{uri}</code><Button icon={Copy} onClick={() => void copy(uri)}>Copy</Button></span></li>)}</ul>
    </div>}
    {setup && <form className="identity-form drive-setup" onSubmit={saveClient} aria-label="Google OAuth client">
      <p><strong>Set up Google Drive for your organization</strong> (once, in Google Cloud):</p>
      <ol className="drive-steps">
        <li>Create a project and enable the <em>Google Drive API</em>.</li>
        <li>On the OAuth consent screen choose <em>Internal</em> (Google Workspace) and add the Drive scope <code>{admin.scopes[0]}</code>.</li>
        <li>Create an OAuth client of type <em>Web application</em> and add this redirect URI:
          <span className="drive-redirect"><code>{admin.redirectUri}</code><Button icon={Copy} onClick={() => void copy(admin.redirectUri)}>{copied ? 'Copied' : 'Copy'}</Button></span></li>
        <li>Paste its client ID and secret here. If your Workspace restricts third-party apps, an administrator also has to trust this client.</li>
      </ol>
      <label htmlFor="drive-client-id">Client ID</label>
      <input id="drive-client-id" required autoComplete="off" spellCheck={false} placeholder="123…apps.googleusercontent.com" value={form.clientId} onChange={event => setForm({ ...form, clientId: event.target.value })} />
      <label htmlFor="drive-client-secret">Client secret</label>
      <input id="drive-client-secret" required type="password" autoComplete="off" value={form.clientSecret} onChange={event => setForm({ ...form, clientSecret: event.target.value })} />
      <div className="form-actions"><Button type="submit" variant="primary" disabled={pending === 'save'}>{pending === 'save' ? 'Checking with Google…' : 'Save client'}</Button>
        {status.configured && <Button onClick={() => { setEditing(false); setError(''); }}>Cancel</Button>}</div>
      <p className="form-note">The secret is stored encrypted and is never shown again.</p>
    </form>}
    {note && <p className="notice" role="status">{note}</p>}
    {error && <p className="error" role="alert">{error}</p>}
  </ConnectorCard>;
}
