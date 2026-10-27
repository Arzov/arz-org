import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, failureMessage, request } from './api';

interface Definition { key: string; name: string }
export interface CatalogData {
  organization: Definition;
  revision: string;
  projects: (Definition & { acronym?: string })[];
  agents: (Definition & { role: string; reportsTo?: string; profiles?: string[]; skills?: string[]; instructionHash?: string })[];
  skills: (Definition & { description?: string; project?: string; contentHash?: string })[];
}

export function InviteCollaborator({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [invitation, setInvitation] = useState<{ link: string; expiresAt: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError('');
    setInvitation(null);
    try {
      const response = await request('/api/invitations', { email: email.trim(), name: name.trim() });
      const data = await response.json() as { invitationToken: string; expiresAt: string };
      if (!data.invitationToken || !data.expiresAt) throw new Error('Invalid invitation response');
      const url = new URL(window.location.pathname, window.location.origin);
      url.hash = new URLSearchParams({ invite: data.invitationToken }).toString();
      setInvitation({ link: url.href, expiresAt: data.expiresAt });
      setEmail('');
      setName('');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setError(failureMessage(error, 'Unable to create an invitation. Check the details and your administrator access.'));
    } finally {
      setPending(false);
    }
  }

  return <section className="invite-panel" aria-labelledby="invite-title">
    <div><h2 id="invite-title">Invite a collaborator</h2><p className="muted">Create a single-use link. Share it privately; it expires and works once.</p></div>
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending}>
        <label htmlFor="invite-name">Collaborator name</label>
        <input id="invite-name" autoComplete="off" required value={name} onChange={event => setName(event.target.value)} />
        <label htmlFor="invite-email">Collaborator email</label>
        <input id="invite-email" type="email" autoComplete="off" required value={email} onChange={event => setEmail(event.target.value)} />
        <button type="submit" className="primary">{pending ? 'Creating invitation…' : 'Create invitation'}</button>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
    {invitation && <div className="invitation-result" role="status">
      <h3>Single-use invitation ready</h3>
      <p>Copy this link and share it privately. It is shown only here and disappears when you leave or dismiss it.</p>
      <label htmlFor="invitation-link">Private invitation link</label>
      <input id="invitation-link" readOnly value={invitation.link} onFocus={event => event.target.select()} />
      <p className="form-note">Expires: <time dateTime={invitation.expiresAt}>{invitation.expiresAt}</time></p>
      <button type="button" onClick={() => setInvitation(null)}>Dismiss private link</button>
    </div>}
  </section>;
}

export function useCatalog(onSessionExpired: () => void) {
  const [data, setData] = useState<CatalogData | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    void request('/api/catalog', undefined, controller.signal).then(async response => {
      const catalog = await response.json() as CatalogData;
      if (!catalog.organization || !Array.isArray(catalog.projects) || !Array.isArray(catalog.agents) || !Array.isArray(catalog.skills) || typeof catalog.revision !== 'string') throw new Error('Invalid catalog response');
      if (!controller.signal.aborted) setData(catalog);
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setError(failureMessage(error, 'Unable to load the approved catalog. Check your connection and access, then try again.'));
    });
    return () => controller.abort();
  }, [attempt, onSessionExpired]);

  return { data, error, retry: () => setAttempt(value => value + 1) };
}

export type DefinitionView = 'overview' | 'projects' | 'agents' | 'skills';

export function Catalog({ data, view = 'overview' }: { data: CatalogData; view?: DefinitionView }) {
  const SectionTitle = view === 'overview' ? 'h2' : 'h1';
  const counts = [['projects', 'Projects', data.projects.length], ['agents', 'Agents', data.agents.length], ['skills', 'Skills', data.skills.length]] as const;
  return <div className="catalog">
    {view === 'overview' && <section className="overview" aria-labelledby="workspace-title">
      <div><h1 id="workspace-title">{data.organization.name} workspace</h1><p className="muted">The projects, agents and skills the CEO works with.</p></div>
      <ul className="metric-links" aria-label="Catalog sections">{counts.map(([key, label, count]) => <li key={key}><a href={`#${key}`}><span>{label}</span><strong>{count}</strong></a></li>)}</ul>
    </section>}
    {(view === 'overview' || view === 'projects') && <section aria-labelledby="projects-title"><div className="section-heading"><SectionTitle id="projects-title">Projects</SectionTitle><span>Task scopes</span></div>
      <ul className="card-grid project-grid">{data.projects.map(project => <li className="card" key={project.key}><span className="project-icon" aria-hidden="true">{(project.acronym ?? project.name).slice(0, 3).toUpperCase()}</span><h3>{project.name}</h3><code>{project.key}</code></li>)}</ul>
      {!data.projects.length && <p className="muted">No projects in this snapshot.</p>}
    </section>}
    {(view === 'overview' || view === 'agents') && <section aria-labelledby="agents-title"><div className="section-heading"><SectionTitle id="agents-title">Agents</SectionTitle><span>Primary agents run in Chat; subagents only through delegation</span></div>
      <ul className="card-grid">{data.agents.map(agent => <li className="card" key={agent.key}><div className="card-title"><h3>{agent.name}</h3><span className="role-badge">{agent.reportsTo ? `Subagent of ${agent.reportsTo}` : 'Primary'}</span></div><dl className="metadata">
        {agent.profiles && <div><dt>Runtimes</dt><dd>{agent.profiles.join(', ')}</dd></div>}
        {agent.skills && <div><dt>Skills</dt><dd><ul className="chip-list">{agent.skills.map(skill => <li key={skill} className="chip">{skill.split('/').pop()}</li>)}</ul></dd></div>}
        {agent.instructionHash && <div><dt>Instructions</dt><dd><code className="hash" title={agent.instructionHash}>{agent.instructionHash}</code></dd></div>}
      </dl></li>)}</ul>
      {!data.agents.length && <p className="muted">No agents in this snapshot.</p>}
    </section>}
    {(view === 'overview' || view === 'skills') && <section aria-labelledby="skills-title"><div className="section-heading"><SectionTitle id="skills-title">Skills</SectionTitle><span>Reusable capabilities</span></div>
      <ul className="skill-list">{data.skills.map(skill => <li className="skill-row" key={skill.key}><div><h3>{skill.name}</h3>{skill.description && <p>{skill.description}</p>}{skill.contentHash && <code className="hash" title={skill.contentHash}>{skill.contentHash}</code>}</div>{skill.project && <span className="role-badge">{skill.project}</span>}</li>)}</ul>
      {!data.skills.length && <p className="muted">No skills in this snapshot.</p>}
    </section>}
    <p className="revision">Snapshot <code>{data.revision}</code></p>
  </div>;
}
