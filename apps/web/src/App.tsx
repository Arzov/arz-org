import { Check, Copy, LogOut } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { ApiError, failureMessage, readSession, request, setActiveOrganization, type Organization, type User } from './api';
import { organizationKey, threeLetters } from './Definitions';
import { copyText } from './MessageActions';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Notice } from './ui/Notice';
import { ThemeToggle, useTheme } from './ui/Theme';
import { Workspace } from './Workspace';
import { clearChatDrafts } from './chatDrafts';

/** Mounted only outside the workspace, which has its own toggle, so each reads the remembered choice when it appears. */
function AuthThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return <ThemeToggle theme={theme} onToggle={toggleTheme} />;
}

function AuthPanel({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return <section className="auth-panel" aria-labelledby="auth-title">
    <p className="eyebrow">{eyebrow}</p>
    <h1 id="auth-title">{title}</h1>
    {children}
  </section>;
}

function SignIn({ onAuthenticated, notice, initialEmail = '' }: { onAuthenticated: (user: User) => void; notice: string; initialEmail?: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  /** After a correct password on an account with two-step verification, the code is asked for. */
  const [needsCode, setNeedsCode] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError('');
    const credentials = { email: email.trim(), password, ...needsCode ? { code: code.replace(/\s+/g, '') } : {} };
    try {
      await request('/api/auth/sign-in/email', credentials);
    } catch (error) {
      setCode('');
      if (error instanceof ApiError && error.mfaRequired) {
        // The password was right: ask for the code, and say what was wrong with the last one.
        setNeedsCode(true);
        setError(needsCode && error.detail ? error.detail : '');
      } else if (needsCode && error instanceof ApiError && error.status === 429) {
        setError(error.detail ?? 'Too many wrong codes. Wait a few minutes and try again.');
      } else {
        setNeedsCode(false);
        setPassword('');
        setError(failureMessage(error, needsCode ? 'That code is not right. Try again, or use a backup code.' : 'Unable to sign in. Check your email and password, then try again.'));
      }
      setPending(false);
      return;
    }
    try {
      const user = await readSession();
      if (!user) throw new Error('Session unavailable');
      onAuthenticated(user);
    } catch {
      // Signed in, but the browser did not keep the session: not a wrong code.
      setNeedsCode(false);
      setPassword('');
      setCode('');
      setError('You signed in, but this browser did not keep the session. Check that it accepts cookies for this address, then try again.');
    } finally {
      setPending(false);
    }
  }

  return <AuthPanel eyebrow="Your workspace" title="Welcome to Zorg">
    <p className="muted">Sign in to work with your CEO agent, tasks and repositories.</p>
    {notice && <p className="notice" role="status">{notice}</p>}
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending}>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} />
        <label htmlFor="password">Password</label>
        <input id="password" type="password" autoComplete="current-password" required readOnly={needsCode} value={password} onChange={event => setPassword(event.target.value)} />
        {needsCode && <>
          <label htmlFor="sign-in-code">Verification code</label>
          <input id="sign-in-code" inputMode="numeric" autoComplete="one-time-code" required autoFocus value={code} onChange={event => setCode(event.target.value)} />
          <p className="form-note">Enter the 6-digit code from your authenticator app, or a backup code.</p>
        </>}
        <button className="primary" type="submit">{pending ? 'Signing in…' : 'Sign in'}</button>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
    <p className="form-note">Access is invitation-only. Contact your administrator if you need an account.</p>
  </AuthPanel>;
}

function ChangePassword({ user, onAuthenticated, disabled, onPendingChange }: {
  user: User;
  onAuthenticated: (user: User) => void;
  disabled: boolean;
  onPendingChange: (pending: boolean) => void;
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || disabled) return;
    setPending(true);
    onPendingChange(true);
    setError('');
    const passwords = { currentPassword, newPassword };
    setCurrentPassword('');
    setNewPassword('');
    try {
      await request('/api/account/password', passwords);
      let next = await readSession();
      if (!next) {
        await request('/api/auth/sign-in/email', { email: user.email, password: passwords.newPassword });
        next = await readSession();
      }
      if (!next || next.mustChangePassword) throw new Error('Password rotation not confirmed');
      onAuthenticated(next);
    } catch (error) {
      setError(failureMessage(error, 'Unable to confirm your password change. Use your current password and a stronger new password. If it already changed, sign out and sign in again.'));
    } finally {
      setPending(false);
      onPendingChange(false);
    }
  }

  return <AuthPanel eyebrow="Secure first access" title="Change your password">
    <p className="muted">Replace your initial password before accessing the catalog.</p>
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending || disabled}>
        <label htmlFor="current-password">Current password</label>
        <input id="current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} />
        <label htmlFor="new-password">New password</label>
        <input id="new-password" type="password" autoComplete="new-password" required minLength={8} aria-describedby="password-guidance" value={newPassword} onChange={event => setNewPassword(event.target.value)} />
        <p id="password-guidance" className="form-note">Use a unique password of at least 8 characters. The server validates password strength.</p>
        <button className="primary" type="submit">{pending ? 'Changing password…' : 'Change password'}</button>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  </AuthPanel>;
}

function AcceptInvitation({ token, organization, role, onDone }: { token: string; organization: string; role?: string; onDone: (notice: string) => void }) {
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError('');
    const chosenPassword = password;
    setPassword('');
    try {
      await request('/api/invitations/accept', { token, password: chosenPassword });
      onDone('Invitation accepted. Sign in with your invited email and new password.');
    } catch (error) {
      setError(failureMessage(error, 'Unable to accept this invitation. It may be expired or already used, or your password may not meet the requirements. Ask your administrator for help.'));
    } finally {
      setPending(false);
    }
  }

  return <AuthPanel eyebrow="You’re invited" title="Join your workspace">
    <p className="muted">Set a password to join {organization} as {roleWord(role)}. This invitation works once.</p>
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending}>
        <label htmlFor="invite-password">New password</label>
        <input id="invite-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={event => setPassword(event.target.value)} />
        <p className="form-note">Choose a unique password of at least 8 characters.</p>
        <button className="primary" type="submit">{pending ? 'Accepting invitation…' : 'Accept invitation'}</button>
        <button className="text-button" type="button" onClick={() => onDone('Invitation dismissed. Open your invitation link again to accept it.')}>Return to sign in</button>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  </AuthPanel>;
}



async function setupRequired(signal: AbortSignal) {
  try {
    const data = await (await request('/api/setup', undefined, signal)).json() as { required?: unknown };
    return data.required === true;
  } catch {
    return false;
  }
}

const setupTokenCommand = 'docker compose exec api cat /data/setup-token';

/** A shell command shown as code with a button that copies it. */
function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2_000);
    return () => clearTimeout(timer);
  }, [copied]);
  return <span className="command-copy">
    <code>{command}</code>
    <button type="button" className="ghost icon-button small" aria-label={copied ? 'Copied' : 'Copy command'} title={copied ? 'Copied' : 'Copy command'}
      onClick={() => void copyText(command).then(setCopied)}>{copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}</button>
  </span>;
}

/** First run: the one-time setup token creates the instance owner and the first organization. */
function Setup({ onDone }: { onDone: (notice: string) => void }) {
  const [form, setForm] = useState({ token: '', name: '', email: '', password: '', confirmation: '', organization: '', key: '' });
  const [keyEdited, setKeyEdited] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const update = (field: keyof typeof form) => (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setForm(current => ({ ...current, [field]: value }));
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirmation) { setError('The passwords do not match.'); return; }
    setPending(true);
    try {
      await request('/api/setup', { token: form.token.trim(), name: form.name.trim(), email: form.email.trim(), password: form.password, organization: { name: form.organization.trim(), key: form.key } });
      onDone('Zorg is ready. Sign in with the account you just created.');
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      if (status === 409) onDone('This server is already set up.');
      else setError(status === 403 ? 'The setup token is not valid.'
        : status === 400 ? 'Check the details and try again. Passwords need 8 to 128 characters; the organization key needs 2 to 32 lowercase letters, numbers or hyphens and starts with a letter.'
        : failureMessage(error, 'Unable to set up Zorg. Try again.'));
      setPending(false);
    }
  }

  return <AuthPanel eyebrow="First run" title="Set up Zorg">
    <p className="muted">Create the owner account and your first organization. Everyone else joins by invitation.</p>
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending}>
        <Field id="setup-token" label="Setup token" hint={<>Run this on the server, then paste its output here:<CopyCommand command={setupTokenCommand} /></>}>
          <input id="setup-token" autoComplete="off" required aria-describedby="setup-token-hint" value={form.token} onChange={update('token')} />
        </Field>
        <Field id="setup-name" label="Your name"><input id="setup-name" autoComplete="name" required value={form.name} onChange={update('name')} /></Field>
        <Field id="setup-email" label="Email"><input id="setup-email" type="email" autoComplete="username" required value={form.email} onChange={update('email')} /></Field>
        <Field id="setup-password" label="Password" hint="8 to 128 characters.">
          <input id="setup-password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} aria-describedby="setup-password-hint" value={form.password} onChange={update('password')} />
        </Field>
        <Field id="setup-confirmation" label="Confirm password"><input id="setup-confirmation" type="password" autoComplete="new-password" required value={form.confirmation} onChange={update('confirmation')} /></Field>
        <Field id="setup-organization" label="Organization name">
          <input id="setup-organization" autoComplete="organization" required value={form.organization}
            onChange={event => { const organization = event.target.value; setForm(current => ({ ...current, organization, key: keyEdited ? current.key : organizationKey(organization) })); }} />
        </Field>
        <Field id="setup-key" label="Organization key" hint="Three uppercase letters, like ACM.">
          <input id="setup-key" className="mono" autoComplete="off" required minLength={3} maxLength={3} pattern="[A-Z]{3}" aria-describedby="setup-key-hint" value={form.key}
            onChange={event => { const key = threeLetters(event.target.value); setKeyEdited(true); setForm(current => ({ ...current, key })); }} />
        </Field>
        <button className="primary" type="submit">{pending ? 'Setting up…' : 'Set up Zorg'}</button>
      </fieldset>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  </AuthPanel>;
}

const invalidInvitation = 'This invitation is invalid or has expired.';
interface InvitationPreview { organization: { name: string }; email: string; role?: 'admin' | 'collaborator'; existingAccount: boolean }
const roleWord = (role?: string) => role === 'admin' ? 'an admin' : 'a collaborator';

/** An invitation for an email that already has an account: sign in as that email, then join. */
function JoinInvitation({ token, invitation, onJoined }: { token: string; invitation: InvitationPreview; onJoined: () => void }) {
  const [session, setSession] = useState<User | null | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const organization = invitation.organization.name;
  const mismatch = `This invitation is for ${invitation.email}. Sign out and sign in with that account.`;
  const invited = (user: User) => user.email.toLowerCase() === invitation.email.toLowerCase();

  useEffect(() => { void readSession().then(setSession, () => setSession(null)); }, []);

  async function join() {
    setPending(true);
    setError('');
    try {
      const response = await request('/api/invitations/join', { token });
      const data = await response.json() as { organization: Organization };
      setActiveOrganization(data.organization.id);
      onJoined();
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      setError(status === 403 ? mismatch : status === 400 || status === 404 ? invalidInvitation : failureMessage(error, `Unable to join ${organization}. Try again.`));
      setPending(false);
    }
  }

  async function signOut() {
    await request('/api/auth/sign-out', {}).catch(() => undefined);
    setSession(null);
  }

  if (session === undefined) return <p className="loading" role="status">Checking your session…</p>;
  if (session === null) return <SignIn initialEmail={invitation.email} notice={`Sign in as ${invitation.email} to join ${organization}.`}
    onAuthenticated={user => { setSession(user); if (invited(user)) void join(); }} />;
  return <AuthPanel eyebrow="You’re invited" title={`Join ${organization}`}>
    {invited(session) ? <>
      <p className="muted">You are signed in as {session.email}. Join {organization} as {roleWord(invitation.role)} to work in its workspace.</p>
      <Button variant="primary" disabled={pending} onClick={() => void join()}>{pending ? 'Joining…' : 'Join organization'}</Button>
    </> : <>
      <Notice tone="warning">{mismatch}</Notice>
      <Button variant="primary" onClick={() => void signOut()}>Sign out</Button>
    </>}
    {error && <Notice tone="error">{error}</Notice>}
  </AuthPanel>;
}

function Invitation({ token, onDone, onJoined }: { token: string; onDone: (notice: string) => void; onJoined: () => void }) {
  const [invitation, setInvitation] = useState<InvitationPreview | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void request(`/api/invitations/${encodeURIComponent(token)}`).then(async response => setInvitation(await response.json() as InvitationPreview)).catch(error => {
      setError(error instanceof ApiError && error.status === 404 ? invalidInvitation : failureMessage(error, 'Unable to open this invitation. Try again later.'));
    });
  }, [token]);

  if (error) return <AuthPanel eyebrow="You’re invited" title="Invitation unavailable">
    <Notice tone="error">{error}</Notice>
    <button className="text-button" type="button" onClick={() => onDone('')}>Return to sign in</button>
  </AuthPanel>;
  if (!invitation) return <p className="loading" role="status">Opening your invitation…</p>;
  if (!invitation.existingAccount) return <AcceptInvitation token={token} organization={invitation.organization.name} role={invitation.role} onDone={onDone} />;
  return <JoinInvitation token={token} invitation={invitation} onJoined={onJoined} />;
}

export function App() {
  const [invitationToken, setInvitationToken] = useState<string | null>(() => new URLSearchParams(window.location.hash.slice(1)).get('invite'));
  const [session, setSession] = useState<User | null | undefined>(undefined);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [sessionError, setSessionError] = useState('');
  // Unsent chat messages belong to the person who typed them: signing out, or an expired session, drops them.
  useEffect(() => { if (session === null) clearChatDrafts(); }, [session]);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [rotatingPassword, setRotatingPassword] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const expireSession = useCallback(() => {
    setSession(null);
    setNotice('Your session expired. Please sign in again.');
  }, []);

  // Layout effects run before every request effect, so the token leaves browser history before the first call.
  useLayoutEffect(() => {
    if (new URLSearchParams(window.location.hash.slice(1)).has('invite')) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }, []);

  useEffect(() => {
    if (invitationToken) return;
    const controller = new AbortController();
    setSession(undefined);
    setSessionError('');
    void readSession(controller.signal).then(async user => {
      const required = user ? false : await setupRequired(controller.signal);
      if (controller.signal.aborted) return;
      setSetupNeeded(required);
      setSession(user);
    }).catch(error => {
      if (!controller.signal.aborted) setSessionError(failureMessage(error, 'Unable to check your session. Check your connection and try again.'));
    });
    return () => controller.abort();
  }, [attempt, invitationToken]);

  async function signOut() {
    if (signingOut || rotatingPassword) return;
    setSigningOut(true);
    setSignOutError('');
    try {
      await request('/api/auth/sign-out', {});
      setSession(null);
      setNotice('You have signed out.');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setSession(null);
      else setSignOutError(failureMessage(error, 'Unable to sign out. Please try again.'));
    } finally {
      setSigningOut(false);
    }
  }

  // Everyone works inside an organization: without one there is no workspace to show.
  if (session && !session.mustChangePassword && !invitationToken && !session.organization) return <div className="app-shell">
    <main id="main" className="auth-panel" tabIndex={-1}>
      <h1>No organization yet</h1>
      <p className="muted">You don't belong to any organization in Zorg. Ask an admin to invite you, then open the invitation link.</p>
      <button type="button" disabled={signingOut} onClick={() => void signOut()}><LogOut size={16} aria-hidden="true" />{signingOut ? 'Signing out…' : 'Sign out'}</button>
      {signOutError && <p className="error" role="alert">{signOutError}</p>}
    </main>
  </div>;

  if (session && !session.mustChangePassword && !invitationToken) return <div className="app-shell is-workspace">
    <a className="skip-link" href="#main" onClick={event => { event.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
    {/* Keyed by organization so every page reloads its data after a switch. */}
    <Workspace key={session.organization?.id} user={session} onSessionExpired={expireSession} onSessionChange={setSession} onSessionReload={() => { void readSession().then(next => setSession(next)).catch(() => expireSession()); }} accountControls={<>
      <button className="workspace-signout" type="button" aria-label={signingOut ? 'Signing out…' : 'Sign out'} disabled={signingOut} onClick={() => void signOut()}><LogOut size={16} aria-hidden="true" /><span className="nav-label">{signingOut ? 'Signing out…' : 'Sign out'}</span></button>
      {signOutError && <p className="error" role="alert">{signOutError}</p>}
    </>} />
  </div>;

  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="topbar">
      <div className="brand"><span className="brand-mark" aria-hidden="true">Z</span><span>Zorg</span></div>
      <div className="topbar-actions"><AuthThemeToggle />
      {session && !invitationToken && <div className="account"><span>{session.email} <span className="role-badge">{session.role}</span></span><button type="button" disabled={signingOut || rotatingPassword} onClick={() => void signOut()}>{signingOut ? 'Signing out…' : 'Sign out'}</button></div>}</div>
    </header>
    <main id="main" tabIndex={-1}>
      {signOutError && <p className="error" role="alert">{signOutError}</p>}
      {invitationToken ? <Invitation token={invitationToken} onDone={message => { setInvitationToken(null); setNotice(message); }} onJoined={() => { setNotice(''); setInvitationToken(null); }} />
        : sessionError ? <section className="auth-panel"><h1>Workspace unavailable</h1><p role="alert" className="error">{sessionError}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Retry session check</button></section>
        : session === undefined ? <p className="loading" role="status">Checking your session…</p>
        : session === null ? setupNeeded ? <Setup onDone={message => { setSetupNeeded(false); setNotice(message); }} /> : <SignIn onAuthenticated={setSession} notice={notice} />
        : session.mustChangePassword ? <ChangePassword user={session} onAuthenticated={setSession} disabled={signingOut} onPendingChange={setRotatingPassword} />
        : null}
    </main>
    <footer>Zorg</footer>
  </div>;
}
