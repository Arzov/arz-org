import { Bot, Building2, FolderGit2, Folder, Globe, Menu as MenuIcon, MessageSquare, Moon, PanelLeftClose, PanelLeftOpen, Plug, Puzzle, ShieldCheck, SquareKanban, Sun, Users, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { Role, User } from './api';
import { AgentsPage } from './Agents';
import { useCatalog } from './Catalog';
import { MembersPage } from './Members';
import { OverviewPage } from './Overview';
import { WorkspacesPage } from './Workspaces';
import { PublishingPage } from './Publishing';
import { SecurityPage } from './Security';
import { OrganizationSwitcher } from './OrganizationSwitcher';
import { ProjectsPage } from './Projects';
import { SkillsPage } from './Skills';
import { Chat } from './Chat';
import { RuntimePage } from './ClaudeRuntime';
import { TaskBoard } from './TaskBoard';
import { useFocusScope } from './Modal';
import { UsageButton } from './UsageButton';
import type { Task } from './tasks';
import { taskChatPrompt, type TaskChatDraft } from './taskChat';
import { PanelResizer, usePanelSettings } from './ui/PanelSettings';

const routes = [
  { key: 'overview', label: 'Overview', icon: Building2 },
  { key: 'chat', label: 'Chat', icon: MessageSquare },
  { key: 'tasks', label: 'Tasks', icon: SquareKanban },
  { key: 'workspaces', label: 'Workspaces', icon: FolderGit2 },
  { key: 'projects', label: 'Projects', icon: Folder },
  { key: 'agents', label: 'Agents', icon: Bot },
  { key: 'skills', label: 'Skills', icon: Puzzle },
  { key: 'members', label: 'Members', icon: Users },
  { key: 'connectors', label: 'Connectors', icon: Plug },
  { key: 'security', label: 'Security', icon: ShieldCheck },
  { key: 'publishing', label: 'Publishing', icon: Globe },
] as const;
type Route = typeof routes[number]['key'];
function readRoute(): Route {
  const hash = window.location.hash.slice(1);
  return routes.some(route => route.key === hash) ? hash as Route : 'tasks';
}
function initialTheme(): 'light' | 'dark' {
  try { return localStorage.getItem('arz-theme') === 'dark' ? 'dark' : 'light'; }
  catch { return 'light'; }
}

/** `onSessionChange` receives the session after switching organization or changing your own role. */
export function Workspace({ user, onSessionExpired, onSessionChange, onSessionReload, accountControls }: { user: User; onSessionExpired: () => void; onSessionChange?: (user: User) => void; onSessionReload?: () => void; accountControls?: ReactNode }) {
  const [route, setRoute] = useState<Route>(readRoute);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigation = usePanelSettings('navigation', 236, 180, 360);
  const [theme, setTheme] = useState(initialTheme);
  const scope = JSON.stringify([user.id, user.organization?.id ?? null]);
  const [handoff, setHandoff] = useState<{ scope: string; draft: TaskChatDraft } | null>(null);
  useEffect(() => { setHandoff(null); }, [scope]);
  useEffect(() => { if (route !== 'chat') setHandoff(null); }, [route]);
  function workInChat(task: Task) {
    taskChatPrompt(task);
    setHandoff({ scope, draft: { id: crypto.randomUUID(), taskId: task.id, identifier: task.identifier, projectKey: task.projectKey } });
    window.location.hash = '#chat';
    setRoute('chat'); setSidebarOpen(false);
  }
  const sidebar = useFocusScope(sidebarOpen, () => setSidebarOpen(false));
  const { data, error, retry } = useCatalog(onSessionExpired);
  useEffect(() => {
    const changed = () => { setRoute(readRoute()); setSidebarOpen(false); };
    changed();
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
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
  const navigationState = navigation.collapsed ? ' navigation-collapsed' : '';
  const resizingState = navigation.resizing ? ' is-resizing' : '';
  const current = routes.find(item => item.key === route)!;
  function changeOwnRole(role: Role) {
    onSessionChange?.({ ...user, role, organizations: user.organizations.map(organization => organization.id === user.organization?.id ? { ...organization, role } : organization) });
  }

  return <div className={`workspace-shell${navigationState}${resizingState}`}>
    {sidebarOpen && <button type="button" className="sidebar-scrim" data-focus-dismiss="" tabIndex={-1} aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
    <div ref={sidebar} id="workspace-sidebar" className={`workspace-sidebar${sidebarOpen ? ' is-open' : ''}`} style={{ width: navigation.width, flexBasis: navigation.width }} role={sidebarOpen ? 'dialog' : 'complementary'} aria-modal={sidebarOpen || undefined} aria-label="Workspace sidebar" tabIndex={-1}>
      <div className="workspace-brand"><OrganizationSwitcher user={user} onSessionChange={onSessionChange} onSessionExpired={onSessionExpired} /><button type="button" className="mobile-nav-close ghost icon-button" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)}><X size={16} aria-hidden="true" /></button></div>
      <p className="nav-caption">Workspace</p>
      <nav aria-label="Workspace">{routes.filter(item => item.key !== 'publishing' || user.instanceOwner).map(item => <a key={item.key} href={`#${item.key}`} aria-current={route === item.key ? 'page' : undefined} aria-label={navigation.collapsed ? item.label : undefined} title={navigation.collapsed ? item.label : undefined} onClick={() => { setRoute(item.key); setSidebarOpen(false); }}><span className="nav-icon" aria-hidden="true"><item.icon size={16} /></span><span className="nav-label">{item.label}</span></a>)}</nav>
      <div className="sidebar-bottom"><p className="sidebar-boundary">Intentional, persisted work.</p><button className="theme-toggle" type="button" aria-label={navigation.collapsed ? `Theme: ${theme === 'light' ? 'Light' : 'Dark'}` : undefined} title={navigation.collapsed ? `Theme: ${theme === 'light' ? 'Light' : 'Dark'}` : undefined} onClick={toggleTheme}>{theme === 'light' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />} <span className="nav-label">Theme: {theme === 'light' ? 'Light' : 'Dark'}</span></button>
        <div className="workspace-account"><span className="avatar" aria-hidden="true">{user.email.slice(0, 1).toUpperCase()}</span><div><span className="account-email">{user.email}</span><span className="account-role">{user.role}</span></div></div>{accountControls}
      </div>
    </div>
    <PanelResizer label="navigation" side="right" width={navigation.width} initialWidth={navigation.initialWidth} min={navigation.min} max={navigation.max}
      onChange={navigation.setWidth} onStart={navigation.beginResize} onEnd={navigation.endResize} />
    <div className="workspace-body"><header className="workspace-header"><button className="mobile-nav-toggle ghost icon-button" type="button" aria-label="Open sidebar" aria-expanded={sidebarOpen} aria-controls="workspace-sidebar" onClick={() => setSidebarOpen(true)}><MenuIcon size={18} aria-hidden="true" /></button><button className="desktop-nav-toggle ghost icon-button" type="button" aria-label={navigation.collapsed ? 'Expand navigation' : 'Collapse navigation'} aria-expanded={!navigation.collapsed} aria-controls="workspace-sidebar" onClick={navigation.toggle} title={navigation.collapsed ? 'Expand navigation' : 'Collapse navigation'}>{navigation.collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}</button><span className="breadcrumb-org">{user.organization?.name ?? 'Arzov Org'}</span><span className="breadcrumb-divider" aria-hidden="true">/</span><span>{current.label}</span><UsageButton onSessionExpired={onSessionExpired} /></header>
      <main id="main" className={`workspace-content${route === 'tasks' ? ' tasks-content' : route === 'chat' ? ' chat-content' : ''}`} tabIndex={-1}>
        {error ? <section className="auth-panel"><h1>Catalog unavailable</h1><p role="alert" className="error">{error}</p><button type="button" onClick={retry}>Retry catalog</button></section>
          : !data ? <p role="status" className="loading">Loading the organization catalog…</p>
          : route === 'tasks' ? <TaskBoard key={scope} catalog={data} user={user} onSessionExpired={onSessionExpired} onCatalogChanged={retry} onWorkInChat={workInChat} />
          : route === 'chat' ? <Chat key={scope} catalog={data} onSessionExpired={onSessionExpired} taskDraft={handoff?.scope === scope ? handoff.draft : undefined} onTaskDraftConsumed={() => setHandoff(null)} />
           : route === 'connectors' ? <RuntimePage onSessionExpired={onSessionExpired} />
          : route === 'security' ? <SecurityPage user={user} onChanged={() => onSessionReload?.()} onSessionExpired={onSessionExpired} />
          : route === 'publishing' && user.instanceOwner ? <PublishingPage onSessionExpired={onSessionExpired} />
          : route === 'workspaces' ? <WorkspacesPage onSessionExpired={onSessionExpired} />
          : route === 'overview' ? <OverviewPage user={user} onSessionExpired={onSessionExpired} onChanged={() => onSessionReload?.()} />
          : route === 'members' ? <MembersPage user={user} onSessionExpired={onSessionExpired} onRoleChange={changeOwnRole} />
          : route === 'agents' ? <AgentsPage data={data} user={user} onSessionExpired={onSessionExpired} onChanged={retry} />
          : route === 'projects' ? <ProjectsPage data={data} user={user} onSessionExpired={onSessionExpired} onChanged={retry} />
          : <SkillsPage data={data} user={user} onSessionExpired={onSessionExpired} onChanged={retry} />}
      </main>
    </div>
  </div>;
}
