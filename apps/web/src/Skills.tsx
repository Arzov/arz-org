import { Archive, GitFork, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, request, type User } from './api';
import type { CatalogData, Skill } from './Catalog';
import { Confirm, expired, MarkdownField, recorded, send, typedKey, useWrite, VersionHistory, writeFailure, type RecordedTask, type Version } from './Definitions';
import { Markdown } from './Markdown';
import { Modal } from './Modal';
import { bytes, filesProblem, formatBytes, nameProblem, SKILL_FILE, type SkillFile } from './skillFiles';
import { PendingPublications } from './PendingPublications';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Menu, type MenuAction } from './ui/Menu';
import { Notice } from './ui/Notice';
import { PageHeader } from './ui/PageHeader';
import { Select } from './ui/Select';

type Tab = 'organization' | 'personal' | 'builtin';
const tabs: { key: Tab; label: string; empty: string }[] = [
  { key: 'organization', label: 'Organization', empty: 'No organization skills yet.' },
  { key: 'personal', label: 'Mine', empty: 'You have no personal skills yet. Create one to use it in your own chats.' },
  { key: 'builtin', label: 'Built-in', empty: 'No built-in skills.' },
];
interface Detail { skill: Skill; files: Record<string, string>; versions: Version[] }
const TEMPLATE = '## When to use\n\n\n## Steps\n\n';
const skillPath = (skill: Skill) => `/api/skills/${encodeURIComponent(skill.id)}`;
/** SKILL.md first, then the references in path order. */
const fileList = (files: Record<string, string>): SkillFile[] => [
  { path: SKILL_FILE, content: files[SKILL_FILE]! },
  ...Object.keys(files).filter(path => path !== SKILL_FILE).sort().map(path => ({ path, content: files[path]! })),
];

/** Loads one skill's files and versions; failures end in `error`. */
function useSkillDetail(skill: Skill | undefined, onSessionExpired: () => void) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!skill) return;
    const controller = new AbortController();
    void request(skillPath(skill), undefined, controller.signal).then(response => response.json() as Promise<Detail>)
      .then(loaded => { if (!controller.signal.aborted) setDetail({ ...loaded, files: { [SKILL_FILE]: '', ...loaded.files } }); })
      .catch(caught => {
        if (controller.signal.aborted) return;
        if (expired(caught)) onSessionExpired();
        else setError(writeFailure(caught, 'Unable to load this skill.'));
      });
    return () => controller.abort();
  }, [skill, onSessionExpired]);
  return { detail, error };
}

function SkillDetails({ skill, onClose, onSessionExpired }: { skill: Skill; onClose: () => void; onSessionExpired: () => void }) {
  const { detail, error } = useSkillDetail(skill, onSessionExpired);
  const references = detail ? fileList(detail.files).slice(1) : [];
  return <Modal title={skill.name} onClose={onClose}>
    {detail?.skill.description && <p className="muted">{detail.skill.description}</p>}
    {skill.scope === 'builtin' && <p className="form-note">Ships with the app, is read-only and is always active on every agent.</p>}
    {error ? <Notice tone="error">{error}</Notice> : !detail ? <p role="status" className="muted">Loading the skill…</p> : <>
      <div className="description-preview"><Markdown>{detail.files[SKILL_FILE]!}</Markdown></div>
      <section className="skill-references" aria-labelledby="skill-references-title"><h3 id="skill-references-title">Reference files</h3>
        {references.length ? <ul>{references.map(file => <li key={file.path}><details><summary><code>{file.path}</code> <span className="muted">{formatBytes(bytes(file.content))}</span></summary><pre>{file.content}</pre></details></li>)}</ul>
          : <p className="muted">No reference files.</p>}
      </section>
      <VersionHistory versions={detail.versions} />
    </>}
  </Modal>;
}

/** Creates a personal skill (or, for admins, an organization one) or edits an existing skill and its files. */
function SkillEditor({ skill, admin, onClose, onSaved, onSessionExpired }: {
  skill?: Skill; admin: boolean; onClose: () => void; onSaved: (message: string, scope: Tab) => void; onSessionExpired: () => void;
}) {
  const { detail, error: loadError } = useSkillDetail(skill, onSessionExpired);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<SkillFile[]>([{ path: SKILL_FILE, content: TEMPLATE }]);
  const [selected, setSelected] = useState(0);
  const [scope, setScope] = useState<'personal' | 'organization'>('personal');
  const [note, setNote] = useState('');
  const { pending, error, run } = useWrite(onSessionExpired);
  useEffect(() => {
    if (detail) { setDescription(detail.skill.description ?? ''); setFiles(fileList(detail.files)); }
  }, [detail]);

  const loading = !!skill && !detail;
  const problem = (skill ? '' : name && nameProblem(name)) || filesProblem(files);
  const total = files.reduce((sum, file) => sum + bytes(file.content), 0);
  const version = detail?.skill.version;
  const validVersion = typeof version === 'number' && Number.isSafeInteger(version) && version > 0;
  const ready = !loading && (!skill || validVersion) && !problem && (!!skill || !!name) && !!description.trim();
  const update = (index: number, change: Partial<SkillFile>) => setFiles(current => current.map((file, at) => at === index ? { ...file, ...change } : file));
  function add() {
    const index = files.length;
    setFiles([...files, { path: `references/file-${index + 1}.md`, content: '' }]);
    setSelected(index);
  }
  function removeFile(index: number) {
    setFiles(files.filter((_, at) => at !== index));
    setSelected(current => current === index ? 0 : current > index ? current - 1 : current);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || !ready) return;
    const content = Object.fromEntries(files.map(file => [file.path, file.content]));
    const extra = note.trim() ? { note: note.trim() } : {};
    const organization = !skill && admin && scope === 'organization';
    const result = await run(async () => {
      try {
        return skill
          ? await send<{ task?: RecordedTask }>(skillPath(skill), { version, description: description.trim(), files: content, ...extra }, 'PUT')
          : await send<{ task?: RecordedTask }>('/api/skills', { name, description: description.trim(), files: content, ...organization ? { scope } : {}, ...extra });
      } catch (caught) {
        if (skill && caught instanceof ApiError && caught.status === 409) throw new ApiError(409, `${caught.detail ?? 'Skill version conflict.'} Your draft is unchanged. Copy it before closing and reopening this editor to reload the current version.`);
        throw caught;
      }
    }, 'Unable to save the skill.');
    if (!result) return;
    if (skill) onSaved(recorded('Saved.', result.task), skill.scope as Tab);
    else onSaved(organization ? recorded('Saved.', result.task) : 'Personal skill created. Only you can use it until you publish it.', organization ? 'organization' : 'personal');
  }

  const reference = selected > 0 ? files[selected] : undefined;
  return <Modal title={skill ? `Edit ${skill.name}` : 'New skill'} onClose={onClose} busy={pending}>
    <form onSubmit={submit} aria-busy={pending || loading}><fieldset disabled={pending || loading}>
      <div className="field-pair">
        <Field id="skill-name" label="Name" hint={skill ? 'Names cannot change.' : 'Lowercase letters, numbers and hyphens.'}>
          <input id="skill-name" className="mono" maxLength={64} required disabled={!!skill} aria-describedby="skill-name-hint" value={skill ? detail?.skill.name ?? '' : name} onChange={event => setName(typedKey(event.target.value, 64))} /></Field>
        {!skill && admin && <Field id="skill-visibility" label="Visibility"><Select id="skill-visibility" value={scope} onChange={value => setScope(value as typeof scope)}
          options={[{ value: 'personal', label: 'Only me (personal)' }, { value: 'organization', label: 'Organization (every agent can use it)' }]} /></Field>}
      </div>
      <Field id="skill-description" label="Description"><textarea id="skill-description" rows={2} maxLength={400} required value={description} onChange={event => setDescription(event.target.value)} /></Field>
      <MarkdownField id="skill-body" label={SKILL_FILE} value={files[0]!.content} onChange={content => update(0, { content })} rows={12}
        hint={skill?.scope === 'organization' ? 'Saving changes it for every agent that uses it.' : 'What the skill is for and the steps to follow.'} />
      <fieldset className="skill-files"><legend>Reference files</legend>
        <ul>{files.map((file, index) => index > 0 && <li key={index}>
          <input aria-label={`Path of file ${index + 1}`} className="mono" value={file.path} onChange={event => update(index, { path: event.target.value.trim() })} />
          <span className="muted">{formatBytes(bytes(file.content))}</span>
          <Button variant="ghost" icon={Pencil} iconOnly aria-label={`Edit ${file.path}`} aria-pressed={selected === index} onClick={() => setSelected(index)} />
          <Button variant="ghost" icon={Trash2} iconOnly aria-label={`Remove ${file.path}`} onClick={() => removeFile(index)} />
        </li>)}</ul>
        {reference && <Field id="skill-reference" label={`Content of ${reference.path}`}><textarea id="skill-reference" className="mono" rows={8} value={reference.content} onChange={event => update(selected, { content: event.target.value })} /></Field>}
        <div className="skill-files-footer"><Button icon={Plus} onClick={add}>Add file</Button>
          <span className="form-note">{files.length} {files.length === 1 ? 'file' : 'files'} · {formatBytes(total)} of 1 MB</span></div>
      </fieldset>
      <Field id="skill-note" label="Change note (optional)"><input id="skill-note" maxLength={200} value={note} onChange={event => setNote(event.target.value)} /></Field>
    </fieldset>
      {problem && <Notice tone="warning">{problem}</Notice>}
      {(loadError || error) && <Notice tone="error">{loadError || error}</Notice>}
      <div className="form-actions"><Button variant="ghost" disabled={pending} onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" disabled={pending || !ready}>{pending ? 'Saving…' : 'Save skill'}</Button></div>
    </form>
  </Modal>;
}

/** Skills in three groups: the organization's, your own (personal) and the built-in ones that ship with the app. */
export function SkillsPage({ data, user, onSessionExpired, onChanged }: { data: CatalogData; user: User; onSessionExpired: () => void; onChanged: () => void }) {
  const admin = user.role === 'admin';
  const [tab, setTab] = useState<Tab>('organization');
  const [notice, setNotice] = useState('');
  const [viewing, setViewing] = useState<Skill | null>(null);
  const [editing, setEditing] = useState<{ skill?: Skill } | null>(null);
  const [archiving, setArchiving] = useState<Skill | null>(null);
  const action = useWrite(onSessionExpired);
  const archive = useWrite(onSessionExpired);

  function done(message: string) { setNotice(message); onChanged(); }
  async function publish(skill: Skill) {
    const result = await action.run(() => send<{ skill?: Skill; task: RecordedTask }>(`${skillPath(skill)}/publish`, {}), 'Unable to publish the skill.');
    if (result) done(result.skill ? recorded('Published to the organization.', result.task) : `Proposed as ${result.task.identifier}. An admin will review it.`);
  }
  async function fork(skill: Skill) {
    const result = await action.run(() => send<{ skill: Skill }>(`${skillPath(skill)}/fork`, {}), 'Unable to copy the skill.');
    if (!result) return;
    done('Personal copy created. Edit it, then publish it to propose the change.');
    setTab('personal');
    setEditing({ skill: result.skill });
  }
  async function remove(skill: Skill) {
    const result = await archive.run(() => send<{ task?: RecordedTask }>(skillPath(skill), undefined, 'DELETE'), 'Unable to archive the skill.');
    if (!result) return;
    setArchiving(null);
    done(recorded(`${skill.name} was archived.`, result.task));
  }
  function actionsFor(skill: Skill): MenuAction[] {
    const start = (run: () => void) => () => { setNotice(''); action.setError(''); run(); };
    const edit = { label: 'Edit', icon: Pencil, onSelect: start(() => setEditing({ skill })) };
    const archiveAction = { label: 'Archive', icon: Archive, danger: true, onSelect: start(() => { archive.setError(''); setArchiving(skill); }) };
    if (skill.scope === 'personal') return [edit, ...skill.pendingTask ? [] : [{ label: 'Publish to organization', icon: Send, onSelect: start(() => void publish(skill)) }], archiveAction];
    return [{ label: 'Propose a change', icon: GitFork, onSelect: start(() => void fork(skill)) }, ...admin ? [edit, archiveAction] : []];
  }

  const shown = data.skills.filter(skill => skill.scope === tab);
  const current = tabs.find(entry => entry.key === tab)!;
  return <div className="catalog">
    <PageHeader title="Skills" description="Reusable capabilities agents load on demand. Personal skills work only in your own chats until they are published."
      actions={<Button variant="primary" icon={Plus} onClick={() => { setNotice(''); setEditing({}); }}>New skill</Button>} />
    {notice && <Notice tone="success">{notice}</Notice>}
    <PendingPublications admin={admin} reload={data.revision.length + (notice ? 1 : 0)} onSessionExpired={onSessionExpired} onDecided={message => done(message)} />
    {action.error && <Notice tone="error">{action.error}</Notice>}
    <div className="tabs" role="tablist" aria-label="Skill groups">{tabs.map(entry => <button key={entry.key} type="button" role="tab" id={`skills-tab-${entry.key}`} aria-controls="skills-panel" aria-selected={tab === entry.key}
      className={tab === entry.key ? 'is-active' : undefined} onClick={() => setTab(entry.key)}>{entry.label} <span className="tab-count">{data.skills.filter(skill => skill.scope === entry.key).length}</span></button>)}</div>
    <div id="skills-panel" role="tabpanel" aria-labelledby={`skills-tab-${tab}`}>
      {shown.length ? <ul className="skill-list">{shown.map(skill => <li className="skill-row" key={skill.id}>
        <div><h2><button type="button" className="link-button" onClick={() => setViewing(skill)}>{skill.name}</button></h2>{skill.description && <p>{skill.description}</p>}</div>
        <div className="skill-row-meta">
          {skill.scope === 'builtin' && <Badge tone="brand">Always active</Badge>}
          {skill.pendingTask && <Badge tone="warning">In review · {skill.pendingTask}</Badge>}
          {skill.publishedTo && !skill.pendingTask && <Badge tone="success">Published</Badge>}
          {skill.version !== undefined && <span className="muted">v{skill.version}</span>}
          {skill.scope !== 'builtin' && <Menu label={`Actions for ${skill.name}`} actions={actionsFor(skill)} />}
        </div>
      </li>)}</ul> : <p className="muted">{current.empty}</p>}
    </div>
    {viewing && <SkillDetails skill={viewing} onSessionExpired={onSessionExpired} onClose={() => setViewing(null)} />}
    {editing && <SkillEditor key={editing.skill?.id ?? 'new'} skill={editing.skill} admin={admin} onSessionExpired={onSessionExpired} onClose={() => setEditing(null)}
      onSaved={(message, scope) => { setEditing(null); setTab(scope); done(message); }} />}
    {archiving && <Confirm title={`Archive ${archiving.name}?`} action="Archive skill" pending={archive.pending} error={archive.error} onClose={() => setArchiving(null)} onConfirm={() => void remove(archiving)}>
      <p>{archiving.scope === 'organization' ? 'Agents can no longer use it. The change is recorded as an ORG task.' : 'It disappears from your skills and your chats.'}</p>
    </Confirm>}
  </div>;
}
