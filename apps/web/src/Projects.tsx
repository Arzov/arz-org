import { FolderGit2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { User } from './api';
import { BranchModelSummary } from './BranchModel';
import type { CatalogData, Project, Repository } from './Catalog';
import { Confirm, recorded, send, THREE_LETTERS, threeLetters, useWrite, type RecordedTask } from './Definitions';
import { Modal } from './Modal';
import { ACCESS_LABELS, useRepositoryAccess } from './access';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Menu } from './ui/Menu';
import { Notice } from './ui/Notice';
import { PageHeader } from './ui/PageHeader';
import { SearchSelect } from './ui/SearchSelect';
import { useMyRepositories } from './useMyRepositories';

const RESERVED_PREFIX = 'ORG';
const projectPath = (project: Project) => `/api/projects/${encodeURIComponent(project.key)}`;
function prefixProblem(prefix: string) {
  if (prefix === RESERVED_PREFIX) return 'ORG is reserved for organization and app changes.';
  if (!THREE_LETTERS.test(prefix)) return 'Use 3 uppercase letters.';
  return '';
}

function ProjectEditor({ project, onClose, onSaved, onSessionExpired }: { project?: Project; onClose: () => void; onSaved: (message: string) => void; onSessionExpired: () => void }) {
  const [draft, setDraft] = useState({ name: project?.name ?? '', key: project?.key ?? '', prefix: project?.acronym ?? '', description: project?.description ?? '' });
  const [edited, setEdited] = useState(false);
  const { pending, error, run } = useWrite(onSessionExpired);
  // A new project's key is its first task prefix; afterwards only the prefix can change.
  const problem = prefixProblem(project ? draft.prefix : draft.key);
  const ready = !!draft.name.trim() && !problem;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = { name: draft.name.trim(), prefix: project ? draft.prefix : draft.key, description: draft.description.trim() };
    const result = await run(() => project ? send<{ task: RecordedTask }>(projectPath(project), body, 'PUT') : send<{ task: RecordedTask }>('/api/projects', { key: draft.key, ...body }), 'Unable to save the project.');
    if (result) onSaved(recorded('Saved.', result.task));
  }

  return <Modal title={project ? `Edit ${project.name}` : 'New project'} onClose={onClose} busy={pending}>
    <form onSubmit={submit} aria-busy={pending}><fieldset disabled={pending}>
      <div className="field-pair">
        <Field id="project-name" label="Name"><input id="project-name" maxLength={80} required value={draft.name} onChange={event => {
          const name = event.target.value;
          setDraft(current => ({ ...current, name, key: project || edited ? current.key : threeLetters(name) }));
        }} /></Field>
        {!project && <Field id="project-key" label="Key" hint={<>{problem || <>Three uppercase letters; also the task prefix. Next task: <code>{draft.key}-1</code></>}</>}>
          <input id="project-key" className="mono" minLength={3} maxLength={3} pattern="[A-Z]{3}" required aria-describedby="project-key-hint" value={draft.key}
            onChange={event => { const key = threeLetters(event.target.value); setEdited(true); setDraft(current => ({ ...current, key })); }} /></Field>}
      </div>
      {project && <Field id="project-prefix" label="Task prefix" hint={<>{problem || <>Next task: <code>{draft.prefix}-n</code></>} Changing the prefix applies to new tasks; issued identifiers never change.</>}>
        <input id="project-prefix" className="mono" minLength={3} maxLength={3} pattern="[A-Z]{3}" required aria-describedby="project-prefix-hint" value={draft.prefix}
          onChange={event => { const prefix = threeLetters(event.target.value); setDraft(current => ({ ...current, prefix })); }} /></Field>}
      <Field id="project-description" label="Description"><textarea id="project-description" rows={3} maxLength={400} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} /></Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="form-actions"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" disabled={!ready}>{pending ? 'Saving…' : 'Save project'}</Button></div>
    </fieldset></form>
  </Modal>;
}

function RepositoryEditor({ project, repository, registered, onClose, onSaved, onSessionExpired }: { project: Project; repository?: Repository; registered: string[]; onClose: () => void; onSaved: (message: string) => void; onSessionExpired: () => void }) {
  const [draft, setDraft] = useState({ github: repository?.github ?? '', purpose: repository?.purpose ?? '' });
  const { pending, error, run } = useWrite(onSessionExpired);
  // The repositories this person's own GitHub login reaches; one already registered elsewhere cannot be added twice.
  const mine = useMyRepositories(onSessionExpired);
  const taken = new Set(registered.map(name => name.toLowerCase()));
  const options = [...repository && !mine.repositories?.some(entry => entry.fullName.toLowerCase() === repository.github.toLowerCase()) ? [{ fullName: repository.github }] : [], ...mine.repositories ?? []]
    .map(entry => { const used = taken.has(entry.fullName.toLowerCase()) && entry.fullName.toLowerCase() !== repository?.github.toLowerCase();
      return { value: entry.fullName, label: used ? `${entry.fullName} · already registered` : entry.fullName, disabled: used }; });
  const ready = !!draft.github && !!draft.purpose.trim();
  const base = `${projectPath(project)}/repositories`;
  const title = repository ? `Edit ${repository.github}` : `Add repository to ${project.name}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = { github: draft.github, purpose: draft.purpose.trim() };
    const result = await run(() => repository ? send<{ task: RecordedTask }>(`${base}/${encodeURIComponent(repository.id)}`, body, 'PUT') : send<{ task: RecordedTask }>(base, body), 'Unable to save the repository.');
    if (result) onSaved(recorded('Saved.', result.task));
  }

  return <Modal title={title} onClose={onClose} busy={pending}>
    <form onSubmit={submit} aria-busy={pending}><fieldset disabled={pending}>
      <Field id="repository-github" label="Repository" hint={mine.error || 'Repositories your GitHub account can see.'}>
        {mine.repositories === null ? <p role="status" className="muted">Loading your repositories…</p>
          : <SearchSelect id="repository-github" ariaLabel="Repository" searchLabel="Search repositories" placeholder="Choose a repository" value={draft.github}
            onChange={github => setDraft({ ...draft, github })} options={options} />}
      </Field>
      <Field id="repository-purpose" label="Purpose"><textarea id="repository-purpose" rows={2} maxLength={400} required value={draft.purpose} onChange={event => setDraft({ ...draft, purpose: event.target.value })} /></Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="form-actions"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" disabled={!ready}>{pending ? 'Saving…' : 'Save repository'}</Button></div>
    </fieldset></form>
  </Modal>;
}

/** ORG's project identity is reserved; administrators may manage its registered repositories. */
export function ProjectsPage({ data, user, onSessionExpired, onChanged }: { data: CatalogData; user: User; onSessionExpired: () => void; onChanged: () => void }) {
  const admin = user.role === 'admin';
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<{ project?: Project } | null>(null);
  const [repository, setRepository] = useState<{ project: Project; repository?: Repository } | null>(null);
  const [removing, setRemoving] = useState<{ project: Project; repository: Repository } | null>(null);
  const [removingProject, setRemovingProject] = useState<Project | null>(null);
  const removal = useWrite(onSessionExpired);
  const projectRemoval = useWrite(onSessionExpired);
  // Registering a repository never grants access: each person sees what GitHub lets them do.
  const access = useRepositoryAccess(onSessionExpired);
  const projects = data.projects.filter(project => !project.system && project.key !== 'ORG');

  function saved(message: string) { setEditing(null); setRepository(null); setRemoving(null); setRemovingProject(null); setNotice(message); onChanged(); }
  const open = <T,>(set: (value: T) => void) => (value: T) => { setNotice(''); set(value); };
  async function removeProject(target: Project) {
    const result = await projectRemoval.run(() => send<{ task: RecordedTask }>(projectPath(target), undefined, 'DELETE'), 'Unable to delete the project.');
    if (result) saved(recorded(`${target.name} was deleted.`, result.task));
  }
  async function remove(target: { project: Project; repository: Repository }) {
    const result = await removal.run(() => send<{ task: RecordedTask }>(`${projectPath(target.project)}/repositories/${encodeURIComponent(target.repository.id)}`, undefined, 'DELETE'), 'Unable to remove the repository.');
    if (result) saved(recorded(`${target.repository.github} was removed.`, result.task));
  }

  function repositoryControls(project: Project) {
    return <>
      {project.repositories?.length ? <ul className="repository-purposes" aria-label={`${project.name} repositories`}>{project.repositories.map(entry => <li key={entry.id}>
        <FolderGit2 size={16} aria-hidden="true" />
        <div><a href={`https://github.com/${entry.github}`} target="_blank" rel="noopener noreferrer">{entry.github.split('/')[1]}</a>{ACCESS_LABELS[access.access[entry.github]!] && <> <Badge tone={ACCESS_LABELS[access.access[entry.github]!]!.tone}>{ACCESS_LABELS[access.access[entry.github]!]!.label}</Badge></>}<p>{entry.purpose}</p>
          {access.access[entry.github] === 'none' && <p className="notice is-warning">Your GitHub account cannot access {entry.github}. Ask the repository owner or GitHub organization admin to grant access. Adding a project reference does not grant GitHub access.</p>}
          <BranchModelSummary model={entry.branchModel} /></div>
        {admin && <Menu label={`Actions for ${entry.github}`} actions={[
          { label: 'Edit repository', icon: Pencil, onSelect: () => open(setRepository)({ project, repository: entry }) },
          { label: 'Remove repository', icon: Trash2, danger: true, onSelect: () => { removal.setError(''); open(setRemoving)({ project, repository: entry }); } },
        ]} />}
      </li>)}</ul> : <p className="muted">No repositories registered.</p>}
      {admin && <div className="card-actions"><Button icon={Plus} aria-label={`Add repository to ${project.name}`} onClick={() => open(setRepository)({ project })}>Add repository</Button></div>}
    </>;
  }

  return <div className="catalog">
    <PageHeader title="Projects" description="Each task belongs to one project; its prefix starts the task identifier."
      actions={<><Button icon={RefreshCw} disabled={access.checking} onClick={access.refresh}>Check my access</Button>{admin && <Button variant="primary" icon={Plus} onClick={() => open(setEditing)({})}>New project</Button>}</>} />
    {notice && <Notice tone="success">{notice}</Notice>}
    <ul className="project-list">{projects.map(project => <li className="card project-card" key={project.key}>
      <div className="project-card-header">
        <span className="project-icon" aria-hidden="true">{(project.acronym ?? project.name).slice(0, 5).toUpperCase()}</span>
        <div><h2>{project.name}</h2><p>{project.description || 'No description yet.'}</p></div>
        {admin && <Button icon={Pencil} aria-label={`Edit ${project.name}`} onClick={() => open(setEditing)({ project })}>Edit</Button>}
        {admin && <Button icon={Trash2} aria-label={`Delete ${project.name}`} onClick={() => { projectRemoval.setError(''); open(setRemovingProject)(project); }}>Delete</Button>}
      </div>
      {repositoryControls(project)}
    </li>)}</ul>
    {!projects.length && <p className="muted">No projects yet.</p>}
    {editing && <ProjectEditor project={editing.project} onSessionExpired={onSessionExpired} onClose={() => setEditing(null)} onSaved={saved} />}
    {repository && <RepositoryEditor project={repository.project} repository={repository.repository} registered={data.projects.flatMap(entry => (entry.repositories ?? []).map(registered => registered.github))} onSessionExpired={onSessionExpired} onClose={() => setRepository(null)} onSaved={saved} />}
    {removing && <Confirm title={`Remove ${removing.repository.github}?`} action="Remove repository" pending={removal.pending} error={removal.error} onClose={() => setRemoving(null)} onConfirm={() => void remove(removing)}>
      <p>The repository leaves {removing.project.name}. Tasks keep their references. The change is recorded as an ORG task.</p>
    </Confirm>}
    {removingProject && <Confirm title={`Delete ${removingProject.name}?`} action="Delete project" pending={projectRemoval.pending} error={projectRemoval.error} onClose={() => setRemovingProject(null)} onConfirm={() => void removeProject(removingProject)}>
      <p>The project and its repository registrations are removed. It is recorded as an ORG task. A project that still has tasks or chats cannot be deleted.</p>
    </Confirm>}
  </div>;
}
