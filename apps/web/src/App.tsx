import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, failureMessage, readSession, request, type User } from './api';
import { Workspace } from './Workspace';

function AuthPanel({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return <section className="auth-panel" aria-labelledby="auth-title">
    <p className="eyebrow">{eyebrow}</p>
    <h1 id="auth-title">{title}</h1>
    {children}
  </section>;
}

function SignIn({ onAuthenticated, notice }: { onAuthenticated: (user: User) => void; notice: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError('');
    const credentials = { email: email.trim(), password };
    setPassword('');
    try {
      await request('/api/auth/sign-in/email', credentials);
      const user = await readSession();
      if (!user) throw new Error('Session unavailable');
      onAuthenticated(user);
    } catch (error) {
      setError(failureMessage(error, 'Unable to sign in. Check your email and password, then try again.'));
    } finally {
      setPending(false);
    }
  }

  return <AuthPanel eyebrow="Your workspace" title="Welcome to Arzov Control">
    <p className="muted">Sign in to explore your organization’s approved projects, agents, and skills.</p>
    {notice && <p className="notice" role="status">{notice}</p>}
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending}>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} />
        <label htmlFor="password">Password</label>
        <input id="password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />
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
        <input id="new-password" type="password" autoComplete="new-password" required minLength={12} aria-describedby="password-guidance" value={newPassword} onChange={event => setNewPassword(event.target.value)} />
        <p id="password-guidance" className="form-note">Use a unique password of at least 12 characters. The server validates password strength.</p>
        <button className="primary" type="submit">{pending ? 'Changing password…' : 'Change password'}</button>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  </AuthPanel>;
}

function AcceptInvitation({ token, onDone }: { token: string; onDone: (notice: string) => void }) {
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
    <p className="muted">Set a password to accept your single-use collaborator invitation.</p>
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending}>
        <label htmlFor="invite-password">New password</label>
        <input id="invite-password" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={event => setPassword(event.target.value)} />
        <p className="form-note">Choose a unique password of at least 12 characters.</p>
        <button className="primary" type="submit">{pending ? 'Accepting invitation…' : 'Accept invitation'}</button>
        <button className="text-button" type="button" onClick={() => onDone('Invitation dismissed. Open your invitation link again to accept it.')}>Return to sign in</button>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  </AuthPanel>;
}

export function App() {
  const [invitationToken, setInvitationToken] = useState<string | null>(() => new URLSearchParams(window.location.hash.slice(1)).get('invite'));
  const [session, setSession] = useState<User | null | undefined>(undefined);
  const [sessionError, setSessionError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [rotatingPassword, setRotatingPassword] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const expireSession = useCallback(() => {
    setSession(null);
    setNotice('Your session expired. Please sign in again.');
  }, []);

  useEffect(() => {
    // The token is already held in component memory before removing it from browser history.
    if (new URLSearchParams(window.location.hash.slice(1)).has('invite')) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
    if (invitationToken) return;
    const controller = new AbortController();
    setSession(undefined);
    setSessionError('');
    void readSession(controller.signal).then(user => {
      if (!controller.signal.aborted) setSession(user);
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

  if (session && !session.mustChangePassword && !invitationToken) return <div className="app-shell is-workspace">
    <a className="skip-link" href="#main" onClick={event => { event.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
    <Workspace user={session} onSessionExpired={expireSession} accountControls={<>
      <button className="workspace-signout" type="button" disabled={signingOut} onClick={() => void signOut()}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
      {signOutError && <p className="error" role="alert">{signOutError}</p>}
    </>} />
  </div>;

  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="topbar">
      <div className="brand"><span className="brand-mark" aria-hidden="true">A</span><span>Arzov <span className="brand-light">Control</span></span></div>
      <span className="slice-badge">First slice · Local workspace</span>
      {session && !invitationToken && <div className="account"><span>{session.email} <span className="role-badge">{session.role}</span></span><button type="button" disabled={signingOut || rotatingPassword} onClick={() => void signOut()}>{signingOut ? 'Signing out…' : 'Sign out'}</button></div>}
    </header>
    <main id="main" tabIndex={-1}>
      {signOutError && <p className="error" role="alert">{signOutError}</p>}
      {invitationToken ? <AcceptInvitation token={invitationToken} onDone={message => { setInvitationToken(null); setNotice(message); }} />
        : sessionError ? <section className="auth-panel"><h1>Workspace unavailable</h1><p role="alert" className="error">{sessionError}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Retry session check</button></section>
        : session === undefined ? <p className="loading" role="status">Checking your session…</p>
        : session === null ? <SignIn onAuthenticated={setSession} notice={notice} />
        : session.mustChangePassword ? <ChangePassword user={session} onAuthenticated={setSession} disabled={signingOut} onPendingChange={setRotatingPassword} />
        : null}
    </main>
    <footer>Arzov Control <span aria-hidden="true">/</span> Approved definitions. A clear starting point.</footer>
  </div>;
}
