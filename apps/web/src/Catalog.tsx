import { useEffect, useState, type FormEvent } from 'react';
import { FolderGit2 } from 'lucide-react';
import { ApiError, failureMessage, request, type User } from './api';
import { BranchModelSummary, OrganizationStatusBlock } from './Organization';
import type { CustomBranchModel } from '../../../packages/domain/src/branch-model';
import { Badge } from './ui/Badge';
import { PageHeader } from './ui/PageHeader';

interface Definition { key: string; name: string }
export interface CatalogData {
  organization: Definition;
  revision: string;
  projects: (Definition & { acronym?: string; description?: string; repositories?: { github: string; layer: string; purpose: string; branchModel?: CustomBranchModel }[] })[];
  agents: (Definition & { role: string; reportsTo?: string; description?: string; profiles?: string[]; skills?: string[]; instructionHash?: string })[];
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

/** Projects: what each one is about, what each of its repositories is for and how its branches flow. */
export function ProjectsPage({ data, user, onSessionExpired, onSynced }: { data: CatalogData; user: User; onSessionExpired: () => void; onSynced?: () => void }) {
  return <div className="catalog">
    <PageHeader title="Projects" description="Each task belongs to one project. Repositories come from the project registry." />
    <OrganizationStatusBlock user={user} onSessionExpired={onSessionExpired} onSynced={onSynced} />
    <ul className="project-list">{data.projects.map(project => {
      const skills = data.skills.filter(skill => skill.project === project.key).length;
      return <li className="card project-card" key={project.key}>
        <div className="project-card-header">
          <span className="project-icon" aria-hidden="true">{(project.acronym ?? project.name).slice(0, 3).toUpperCase()}</span>
          <div><h2>{project.name}</h2><p>{project.description ?? 'No description yet.'}</p></div>
          <a className="project-skills" href="#skills">{skills} {skills === 1 ? 'skill' : 'skills'}</a>
        </div>
        {project.repositories?.length ? <ul className="repository-purposes" aria-label={`${project.name} repositories`}>{project.repositories.map(repository => <li key={repository.github}>
          <FolderGit2 size={16} aria-hidden="true" />
          <div><a href={`https://github.com/${repository.github}`} target="_blank" rel="noopener noreferrer">{repository.github.split('/')[1]}</a> <Badge tone="solid">{repository.layer}</Badge><p>{repository.purpose}</p><BranchModelSummary model={repository.branchModel} /></div>
        </li>)}</ul> : <p className="muted">No repositories registered.</p>}
      </li>;
    })}</ul>
    {!data.projects.length && <p className="muted">No projects in this snapshot.</p>}
  </div>;
}

/** Skills the agents can load, with what each is for. */
export function SkillsPage({ data }: { data: CatalogData }) {
  return <div className="catalog">
    <PageHeader title="Skills" description="Reusable capabilities agents load on demand." />
    <ul className="skill-list">{data.skills.map(skill => <li className="skill-row" key={skill.key}><div><h2>{skill.name}</h2>{skill.description && <p>{skill.description}</p>}</div>{skill.project && <Badge tone="solid">{data.projects.find(project => project.key === skill.project)?.acronym ?? skill.project}</Badge>}</li>)}</ul>
    {!data.skills.length && <p className="muted">No skills in this snapshot.</p>}
    <p className="revision">Snapshot <code title={data.revision}>{data.revision.slice(0, 12)}</code></p>
  </div>;
}
