import { FolderGit2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { User } from './api';
import { BranchModelEditor, BranchModelSummary, branchModelProblem, cleanBranchModel } from './BranchModel';
import type { CatalogData, Project, Repository } from './Catalog';
import { Confirm, keyFrom, recorded, send, typedKey, useWrite, type RecordedTask } from './Definitions';
import { Modal } from './Modal';
import type { CustomBranchModel } from '../../../packages/domain/src/branch-model';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Menu } from './ui/Menu';
import { Notice } from './ui/Notice';
import { PageHeader } from './ui/PageHeader';

const RESERVED_PREFIX = 'ORG';
const projectPath = (project: Project) => `/api/projects/${encodeURIComponent(project.key)}`;
const prefixFrom = (name: string) => name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);

function prefixProblem(prefix: string) {
  if (prefix === RESERVED_PREFIX) return 'ORG is reserved for organization and app changes.';
  if (!/^[A-Z]{2,5}$/.test(prefix)) return 'Use 2 to 5 uppercase letters.';
  return '';
}

function ProjectEditor({ project, onClose, onSaved, onSessionExpired }: { project?: Project; onClose: () => void; onSaved: (message: string) => void; onSessionExpired: () => void }) {
  const [draft, setDraft] = useState({ name: project?.name ?? '', key: project?.key ?? '', prefix: project?.acronym ?? '', description: project?.description ?? '' });
  const [edited, setEdited] = useState({ key: false, prefix: false });
  const { pending, error, run } = useWrite(onSessionExpired);
  const keyProblem = project || /^[a-z][a-z0-9-]{1,31}$/.test(draft.key) ? '' : 'Use 2 to 32 lowercase letters, numbers or hyphens, starting with a letter.';
  const problem = prefixProblem(draft.prefix);
  const ready = !!draft.name.trim() && !keyProblem && !problem;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = { name: draft.name.trim(), prefix: draft.prefix, description: draft.description.trim() };
    const result = await run(() => project ? send<{ task: RecordedTask }>(projectPath(project), body, 'PUT') : send<{ task: RecordedTask }>('/api/projects', { key: draft.key, ...body }), 'Unable to save the project.');
    if (result) onSaved(recorded('Saved.', result.task));
  }

  return <Modal title={project ? `Edit ${project.name}` : 'New project'} onClose={onClose} busy={pending}>
    <form onSubmit={submit} aria-busy={pending}><fieldset disabled={pending}>
      <div className="field-pair">
        <Field id="project-name" label="Name"><input id="project-name" maxLength={80} required value={draft.name} onChange={event => {
          const name = event.target.value;
          setDraft(current => ({ ...current, name, key: project || edited.key ? current.key : keyFrom(name, 32), prefix: project || edited.prefix ? current.prefix : prefixFrom(name) }));
        }} /></Field>
        {!project && <Field id="project-key" label="Key" hint={keyProblem || 'Lowercase identifier; it cannot change later.'}>
          <input id="project-key" className="mono" maxLength={32} required aria-describedby="project-key-hint" value={draft.key}
            onChange={event => { const key = typedKey(event.target.value, 32); setEdited(current => ({ ...current, key: true })); setDraft(current => ({ ...current, key })); }} /></Field>}
      </div>
      <Field id="project-prefix" label="Task prefix" hint={<>{problem || <>Next task: <code>{draft.prefix}-{project ? 'n' : '1'}</code></>}{project && ' Changing the prefix applies to new tasks; issued identifiers never change.'}</>}>
        <input id="project-prefix" className="mono" maxLength={5} required aria-describedby="project-prefix-hint" value={draft.prefix}
          onChange={event => { const prefix = event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5); setEdited(current => ({ ...current, prefix: true })); setDraft(current => ({ ...current, prefix })); }} /></Field>
      <Field id="project-description" label="Description"><textarea id="project-description" rows={3} maxLength={400} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} /></Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="form-actions"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" disabled={!ready}>{pending ? 'Saving…' : 'Save project'}</Button></div>
    </fieldset></form>
  </Modal>;
}

function RepositoryEditor({ project, repository, onClose, onSaved, onSessionExpired }: { project: Project; repository?: Repository; onClose: () => void; onSaved: (message: string) => void; onSessionExpired: () => void }) {
  const [draft, setDraft] = useState({ github: repository?.github ?? '', layer: repository?.layer ?? '', purpose: repository?.purpose ?? '' });
  const [model, setModel] = useState<CustomBranchModel | undefined>(repository?.branchModel);
  const { pending, error, run } = useWrite(onSessionExpired);
  const githubProblem = !draft.github || /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(draft.github) ? '' : 'Use owner/name, for example Arzov/arz-org.';
  const problem = branchModelProblem(model);
  const ready = !!draft.github && !githubProblem && !!draft.layer.trim() && !!draft.purpose.trim() && !problem;
  const base = `${projectPath(project)}/repositories`;
  const title = repository ? `Edit ${repository.github}` : `Add repository to ${project.name}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = { github: draft.github, layer: draft.layer.trim(), purpose: draft.purpose.trim(), ...model ? { branchModel: cleanBranchModel(model) } : {} };
    const result = await run(() => repository ? send<{ task: RecordedTask }>(`${base}/${encodeURIComponent(repository.id)}`, body, 'PUT') : send<{ task: RecordedTask }>(base, body), 'Unable to save the repository.');
    if (result) onSaved(recorded('Saved.', result.task));
  }

  return <Modal title={title} onClose={onClose} busy={pending}>
    <form onSubmit={submit} aria-busy={pending}><fieldset disabled={pending}>
      <Field id="repository-github" label="Repository" hint={githubProblem || 'GitHub owner/name.'}>
        <input id="repository-github" className="mono" required aria-describedby="repository-github-hint" value={draft.github} onChange={event => setDraft({ ...draft, github: event.target.value.trim() })} /></Field>
      <Field id="repository-layer" label="Layer"><input id="repository-layer" maxLength={80} required value={draft.layer} onChange={event => setDraft({ ...draft, layer: event.target.value })} /></Field>
      <Field id="repository-purpose" label="Purpose"><textarea id="repository-purpose" rows={2} maxLength={400} required value={draft.purpose} onChange={event => setDraft({ ...draft, purpose: event.target.value })} /></Field>
      <BranchModelEditor value={model} onChange={setModel} />
      {problem && <Notice tone="warning">{problem}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="form-actions"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" disabled={!ready}>{pending ? 'Saving…' : 'Save repository'}</Button></div>
    </fieldset></form>
  </Modal>;
}

/** Projects: the task prefix, what each is about and what each repository is for. Admins change them; ORG is reserved. */
export function ProjectsPage({ data, user, onSessionExpired, onChanged }: { data: CatalogData; user: User; onSessionExpired: () => void; onChanged: () => void }) {
  const admin = user.role === 'admin';
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<{ project?: Project } | null>(null);
  const [repository, setRepository] = useState<{ project: Project; repository?: Repository } | null>(null);
  const [removing, setRemoving] = useState<{ project: Project; repository: Repository } | null>(null);
  const removal = useWrite(onSessionExpired);
  const projects = data.projects.filter(project => !project.system);
  const system = data.projects.find(project => project.system) ?? { key: 'org', name: 'Organization', acronym: RESERVED_PREFIX };

  function saved(message: string) { setEditing(null); setRepository(null); setRemoving(null); setNotice(message); onChanged(); }
  const open = <T,>(set: (value: T) => void) => (value: T) => { setNotice(''); set(value); };
  async function remove(target: { project: Project; repository: Repository }) {
    const result = await removal.run(() => send<{ task: RecordedTask }>(`${projectPath(target.project)}/repositories/${encodeURIComponent(target.repository.id)}`, undefined, 'DELETE'), 'Unable to remove the repository.');
    if (result) saved(recorded(`${target.repository.github} was removed.`, result.task));
  }

  return <div className="catalog">
    <PageHeader title="Projects" description="Each task belongs to one project; its prefix starts the task identifier."
      actions={admin && <Button variant="primary" icon={Plus} onClick={() => open(setEditing)({})}>New project</Button>} />
    {notice && <Notice tone="success">{notice}</Notice>}
    <ul className="project-list">{projects.map(project => <li className="card project-card" key={project.key}>
      <div className="project-card-header">
        <span className="project-icon" aria-hidden="true">{(project.acronym ?? project.name).slice(0, 5).toUpperCase()}</span>
        <div><h2>{project.name}</h2><p>{project.description || 'No description yet.'}</p></div>
        {admin && <Button icon={Pencil} aria-label={`Edit ${project.name}`} onClick={() => open(setEditing)({ project })}>Edit</Button>}
      </div>
      {project.repositories?.length ? <ul className="repository-purposes" aria-label={`${project.name} repositories`}>{project.repositories.map(entry => <li key={entry.id}>
        <FolderGit2 size={16} aria-hidden="true" />
        <div><a href={`https://github.com/${entry.github}`} target="_blank" rel="noopener noreferrer">{entry.github.split('/')[1]}</a> <Badge tone="solid">{entry.layer}</Badge><p>{entry.purpose}</p><BranchModelSummary model={entry.branchModel} /></div>
        {admin && <Menu label={`Actions for ${entry.github}`} actions={[
          { label: 'Edit repository', icon: Pencil, onSelect: () => open(setRepository)({ project, repository: entry }) },
          { label: 'Remove repository', icon: Trash2, danger: true, onSelect: () => { removal.setError(''); open(setRemoving)({ project, repository: entry }); } },
        ]} />}
      </li>)}</ul> : <p className="muted">No repositories registered.</p>}
      {admin && <div className="card-actions"><Button icon={Plus} aria-label={`Add repository to ${project.name}`} onClick={() => open(setRepository)({ project })}>Add repository</Button></div>}
    </li>)}</ul>
    {!projects.length && <p className="muted">No projects yet.</p>}
    <section className="system-scope" aria-labelledby="system-scope-title">
      <h2 id="system-scope-title" className="section-title">System scope</h2>
      <div className="card project-card"><div className="project-card-header">
        <code className="project-icon">{system.acronym}</code>
        <div><h3>{system.name}</h3><p>Reserved for organization and app changes</p></div>
        <Badge>Read-only</Badge>
      </div></div>
    </section>
    {editing && <ProjectEditor project={editing.project} onSessionExpired={onSessionExpired} onClose={() => setEditing(null)} onSaved={saved} />}
    {repository && <RepositoryEditor project={repository.project} repository={repository.repository} onSessionExpired={onSessionExpired} onClose={() => setRepository(null)} onSaved={saved} />}
    {removing && <Confirm title={`Remove ${removing.repository.github}?`} action="Remove repository" pending={removal.pending} error={removal.error} onClose={() => setRemoving(null)} onConfirm={() => void remove(removing)}>
      <p>The repository leaves {removing.project.name}. Tasks keep their references. The change is recorded as an ORG task.</p>
    </Confirm>}
  </div>;
}
