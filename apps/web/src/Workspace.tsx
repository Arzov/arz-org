import { useEffect, useState, type ReactNode } from 'react';
import type { User } from './api';
import { Catalog, InviteCollaborator, useCatalog } from './Catalog';
import { Chat } from './Chat';
import { RuntimePage } from './ClaudeRuntime';
import { Repositories } from './Repositories';
import { TaskBoard } from './TaskBoard';
import { useFocusScope } from './Modal';

const routes = [
  { key: 'chat', label: 'Chat', icon: '✎' },
  { key: 'tasks', label: 'Tasks', icon: '▦' },
  { key: 'repositories', label: 'Repositories', icon: '⌥' },
  { key: 'projects', label: 'Projects', icon: '▤' },
  { key: 'agents', label: 'Agents', icon: '◇' },
  { key: 'skills', label: 'Skills', icon: '⊞' },
  { key: 'overview', label: 'Overview', icon: '◫' },
  { key: 'collaborators', label: 'Collaborators', icon: '♧' },
  { key: 'connectors', label: 'Connectors', icon: '⚙' },
] as const;
type Route = typeof routes[number]['key'];
const adminOnly = new Set<string>(['collaborators', 'connectors']);
function readRoute(role: User['role']): Route {
  const hash = window.location.hash.slice(1);
  return routes.some(route => route.key === hash) && (!adminOnly.has(hash) || role === 'admin') ? hash as Route : 'tasks';
}
function initialTheme(): 'light' | 'dark' {
  try { return localStorage.getItem('arz-theme') === 'dark' ? 'dark' : 'light'; }
  catch { return 'light'; }
}

export function Workspace({ user, onSessionExpired, accountControls }: { user: User; onSessionExpired: () => void; accountControls?: ReactNode }) {
  const [route, setRoute] = useState<Route>(() => readRoute(user.role));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState(initialTheme);
  const sidebar = useFocusScope(sidebarOpen, () => setSidebarOpen(false));
  const { data, error, retry } = useCatalog(onSessionExpired);
  useEffect(() => {
    const changed = () => { setRoute(readRoute(user.role)); setSidebarOpen(false); };
    changed();
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, [user.role]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => { delete document.documentElement.dataset.theme; };
  }, [theme]);
  useEffect(() => {
    if (!sidebarOpen) return;
    function resize() { if (window.innerWidth > 720) setSidebarOpen(false); }
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [sidebarOpen]);
  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try { localStorage.setItem('arz-theme', next); } catch { /* Storage is optional; never block navigation. */ }
  }
  const current = routes.find(item => item.key === route)!;

  return <div className="workspace-shell">
    {sidebarOpen && <button type="button" className="sidebar-scrim" data-focus-dismiss="" tabIndex={-1} aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
    <div ref={sidebar} id="workspace-sidebar" className={`workspace-sidebar${sidebarOpen ? ' is-open' : ''}`} role={sidebarOpen ? 'dialog' : 'complementary'} aria-modal={sidebarOpen || undefined} aria-label="Workspace sidebar" tabIndex={-1}>
      <div className="workspace-brand"><span className="workspace-monogram" aria-hidden="true">A</span><div><strong>Arzov</strong><span>Organization workspace</span></div><button type="button" className="mobile-nav-close" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)}>×</button></div>
      <p className="nav-caption">WORKSPACE</p>
      <nav aria-label="Workspace">{routes.filter(item => !adminOnly.has(item.key) || user.role === 'admin').map(item => <a key={item.key} href={`#${item.key}`} aria-current={route === item.key ? 'page' : undefined} onClick={() => { setRoute(item.key); setSidebarOpen(false); }}><span className="nav-icon" aria-hidden="true">{item.icon}</span>{item.label}</a>)}</nav>
      <div className="sidebar-bottom"><p className="sidebar-boundary">One organization.<br />Intentional, persisted work.</p><button className="theme-toggle" type="button" onClick={toggleTheme}><span aria-hidden="true">{theme === 'light' ? '◐' : '◑'}</span> Theme: {theme === 'light' ? 'Light' : 'Dark'}</button>
        <div className="workspace-account"><span className="avatar" aria-hidden="true">{user.email.slice(0, 1).toUpperCase()}</span><div><span className="account-email">{user.email}</span><span className="account-role">{user.role}</span></div></div>{accountControls}
      </div>
    </div>
    <div className="workspace-body"><header className="workspace-header"><button className="mobile-nav-toggle" type="button" aria-label="Open sidebar" aria-expanded={sidebarOpen} aria-controls="workspace-sidebar" onClick={() => setSidebarOpen(true)}>☰</button><span className="breadcrumb-org">Arzov</span><span className="breadcrumb-divider" aria-hidden="true">/</span><span>{current.label}</span><span className="header-note">Shared workspace</span></header>
      <main id="main" className={`workspace-content${route === 'tasks' || route === 'chat' ? ' tasks-content' : ''}`} tabIndex={-1}>
        {error ? <section className="auth-panel"><h1>Catalog unavailable</h1><p role="alert" className="error">{error}</p><button type="button" onClick={retry}>Retry catalog</button></section>
          : !data ? <p role="status" className="loading">Loading the approved catalog…</p>
          : route === 'tasks' ? <TaskBoard catalog={data} user={user} onSessionExpired={onSessionExpired} />
          : route === 'chat' ? <Chat catalog={data} onSessionExpired={onSessionExpired} />
          : route === 'connectors' ? <RuntimePage onSessionExpired={onSessionExpired} />
          : route === 'repositories' ? <Repositories onSessionExpired={onSessionExpired} />
          : route === 'collaborators' ? <div className="collaborators-page"><h1>Collaborators</h1><p className="muted">Invitation-only access to the shared Arzov workspace.</p><InviteCollaborator onSessionExpired={onSessionExpired} /><p className="form-note">This slice supports creating invitations, not listing or managing existing accounts.</p></div>
          : <Catalog data={data} view={route} user={user} onSessionExpired={onSessionExpired} />}
      </main>
    </div>
  </div>;
}
