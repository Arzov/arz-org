import { useState, type FormEvent } from 'react';
import { ApiError, failureMessage, request, type User } from './api';
import { Button } from './ui/Button';
import { QrCode } from './ui/QrCode';
import { Notice } from './ui/Notice';
import { PageHeader } from './ui/PageHeader';

const unauthorized = (error: unknown) => error instanceof ApiError && error.status === 401;
const reason = (error: unknown, fallback: string) => failureMessage(error, error instanceof ApiError && error.detail ? error.detail : fallback);

/** Turn two-step verification on (secret, first code, backup codes) or off. `onChanged` re-reads the session. */
export function TwoStep({ user, onChanged, onSessionExpired }: { user: User; onChanged: () => void; onSessionExpired: () => void }) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function send(path: string, body: object, method?: 'DELETE'): Promise<Response | undefined> {
    setPending(true);
    setError('');
    try { return await request(path, body, undefined, method); }
    catch (failure) {
      if (unauthorized(failure)) onSessionExpired();
      else setError(reason(failure, 'Something went wrong. Try again.'));
    } finally { setPending(false); }
  }
  async function start(event: FormEvent) {
    event.preventDefault();
    const response = await send('/api/account/mfa/start', { password });
    setPassword('');
    if (response) setSetup(await response.json() as { secret: string; uri: string });
  }
  async function confirm(event: FormEvent) {
    event.preventDefault();
    const response = await send('/api/account/mfa/confirm', { code: code.trim() });
    if (!response) return;
    setBackupCodes((await response.json() as { backupCodes: string[] }).backupCodes);
    setSetup(null);
    setCode('');
  }
  async function disable(event: FormEvent) {
    event.preventDefault();
    const response = await send('/api/account/mfa', { password, code: code.trim() }, 'DELETE');
    setPassword('');
    setCode('');
    if (response) onChanged();
  }

  return <section className="invite-panel" aria-labelledby="two-step-title">
    <div><h2 id="two-step-title">Two-step verification</h2>
      <p className="muted">Add a code from an authenticator app to sign in. Recommended whenever the server is reachable from the internet.</p></div>
    {error && <Notice tone="error">{error}</Notice>}
    {backupCodes ? <div role="status">
      <h3>Save your backup codes</h3>
      <p>Each code works once if you lose your phone. They are shown only now.</p>
      <ul aria-label="Backup codes">{backupCodes.map(entry => <li key={entry}><code>{entry}</code></li>)}</ul>
      <Button variant="primary" onClick={() => { setBackupCodes(null); onChanged(); }}>I saved them</Button>
    </div>
      : setup ? <form onSubmit={confirm} aria-busy={pending}>
        <fieldset disabled={pending}>
          <p>Scan this QR code with your authenticator app, then type the 6-digit code it shows.</p>
          <QrCode value={setup.uri} label="QR code to add Arzov Org to your authenticator app" />
          <p className="form-note">Can't scan it? Enter this key in the app instead, or <a href={setup.uri}>open it directly</a> on this device.</p>
          <label htmlFor="mfa-secret">Setup key</label>
          <input id="mfa-secret" readOnly value={setup.secret} onFocus={event => event.target.select()} />
          <label htmlFor="mfa-code">Code</label>
          <input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={event => setCode(event.target.value)} />
          <button type="submit" className="primary">Turn on</button>
        </fieldset>
      </form>
        : user.mfa ? <form onSubmit={disable} aria-busy={pending}>
          <fieldset disabled={pending}>
            <p>Two-step verification is on.</p>
            <label htmlFor="mfa-off-password">Password</label>
            <input id="mfa-off-password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />
            <label htmlFor="mfa-off-code">Code or backup code</label>
            <input id="mfa-off-code" autoComplete="one-time-code" required value={code} onChange={event => setCode(event.target.value)} />
            <button type="submit">Turn off</button>
          </fieldset>
        </form>
          : <form onSubmit={start} aria-busy={pending}>
            <fieldset disabled={pending}>
              <label htmlFor="mfa-password">Password</label>
              <input id="mfa-password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />
              <button type="submit" className="primary">Set up two-step verification</button>
            </fieldset>
          </form>}
  </section>;
}

/** The account's security page. */
export function SecurityPage({ user, onChanged, onSessionExpired }: { user: User; onChanged: () => void; onSessionExpired: () => void }) {
  return <div className="catalog">
    <PageHeader title="Security" description="Protect your account." />
    <TwoStep user={user} onChanged={onChanged} onSessionExpired={onSessionExpired} />
  </div>;
}
