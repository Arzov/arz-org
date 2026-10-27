import { Archive, ArchiveRestore, Eye, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, request, type User } from './api';
import type { CatalogData } from './Catalog';
import { Modal } from './Modal';
import { DEPARTMENTS, TASK_TYPES, type Department, type TaskType } from '../../../packages/domain/src/tasks';
import { Markdown } from './Markdown';
import { PullRequestList, usePullRequests } from './TaskLinks';
import { attachmentEditorBlocked, attachmentProblem, eligibleRepositories, emptyAttachmentEditor, TaskAttachments, type Attachments, type AttachmentEditorState, type SetAttachmentEditor } from './TaskAttachments';
import { Menu } from './ui/Menu';
import { Select } from './ui/Select';
import { departmentNames, isTask, requiredConfirmation, statusChoices, statusNames, taskFailure, taskJson, taskRecord, type Task, type TaskEvent, type TaskPriority, type TaskStatus, type PatchTaskInput } from './tasks';

interface Draft extends Attachments { title: string; description: string; priority: TaskPriority; type: TaskType; department: Department | ''; targetDate: string }
interface SubmittedSkill { name: string; description: string; files: Record<string, string>; sourceVersion: number; targetVersion: number | null; status: string }
const draftFrom = (task: Task): Draft => ({
  title: task.title, description: task.description, priority: task.priority,
  type: task.type, department: task.department ?? '', targetDate: task.targetDate ?? '', repositories: task.repositories,
  labels: task.labels ?? [], pullRequests: task.pullRequests ?? [],
});
const DESCRIPTION_TEMPLATE = '## Objective\n\n\n## Tasks\n- [ ] ';

function TaskFields({ draft, setDraft, catalog, projectKey, attachmentEditor, setAttachmentEditor }: {
  draft: Draft; setDraft: (draft: Draft) => void; catalog: CatalogData; projectKey: string; attachmentEditor: AttachmentEditorState; setAttachmentEditor: SetAttachmentEditor;
}) {
  return <>
    <label htmlFor="task-title">Title</label>
    <input id="task-title" required maxLength={180} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} />
    <DescriptionField value={draft.description} onChange={description => setDraft({ ...draft, description })} />
    <div className="field-pair"><div><label htmlFor="task-type">Type</label>
      <Select id="task-type" value={draft.type} onChange={value => setDraft({ ...draft, type: value as TaskType })} options={TASK_TYPES.map(type => ({ value: type, label: `type:${type}` }))} />
      </div><div><label htmlFor="task-department">Department</label>
      <Select id="task-department" value={draft.department} onChange={value => setDraft({ ...draft, department: value as Department | '' })} options={[{ value: '', label: 'None' }, ...DEPARTMENTS.map(department => ({ value: department, label: departmentNames[department] }))]} />
      </div></div>
    <label htmlFor="task-target-date">Target date</label>
    <input id="task-target-date" type="date" value={draft.targetDate} onChange={event => setDraft({ ...draft, targetDate: event.target.value })} />
    <label htmlFor="task-priority">Priority</label>
      <Select id="task-priority" value={draft.priority} onChange={value => setDraft({ ...draft, priority: value as TaskPriority })} options={(['low', 'medium', 'high', 'urgent'] as const).map(priority => ({ value: priority, label: priority[0]!.toUpperCase() + priority.slice(1) }))} />
    <TaskAttachments options={eligibleRepositories(catalog, projectKey)} value={draft} onChange={attachments => setDraft({ ...draft, ...attachments })} editor={attachmentEditor} setEditor={setAttachmentEditor} />
    <p className="form-note">Tasks are not assigned to agents. Work on them in Chat sessions.</p>
  </>;
}

function DescriptionField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [preview, setPreview] = useState(false);
  return <div className="description-field">
    <div className="description-toolbar"><label htmlFor="task-description">Description</label>
      <button type="button" className="ghost" onClick={() => setPreview(!preview)}>{preview ? <Pencil size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}{preview ? 'Edit' : 'Preview'}</button></div>
    {preview ? <div className="description-preview"><Markdown>{value || '_No description._'}</Markdown></div>
      : <textarea id="task-description" rows={8} maxLength={8000} value={value} onChange={event => onChange(event.target.value)} />}
  </div>;
}

export function NewTask({ catalog, onClose, onCreated, onSessionExpired }: {
  catalog: CatalogData; onClose: () => void; onCreated: () => void; onSessionExpired: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({ title: '', description: DESCRIPTION_TEMPLATE, priority: 'medium', type: 'task', department: '', targetDate: '', repositories: [], labels: [], pullRequests: [] });
  const [projectKey, setProjectKey] = useState(catalog.projects[0]?.key ?? '');
  const [attachmentEditor, setAttachmentEditor] = useState(emptyAttachmentEditor);
  const attachmentsBlocked = attachmentEditorBlocked(attachmentEditor);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || attachmentsBlocked) return;
    if (!draft.title.trim() || !projectKey) { setError('Enter a title and choose an approved project.'); return; }
    const problem = attachmentProblem(draft, eligibleRepositories(catalog, projectKey));
    if (problem) { setError(problem); return; }
    setPending(true); setError('');
    try {
      await taskRecord('/api/tasks', { ...draft, title: draft.title.trim(), projectKey, department: draft.department || null, targetDate: draft.targetDate || null });
      if (active.current) { onCreated(); onClose(); }
    } catch (error) {
      if (!active.current) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setError(taskFailure(error, 'Unable to create the task. Check your connection and try again.'));
    } finally { if (active.current) setPending(false); }
  }

  return <Modal title="New task" onClose={onClose} busy={pending}>
    <p className="muted">Define the work. New tasks start in Backlog.</p>
    <form onSubmit={submit} aria-busy={pending}><fieldset disabled={pending}>
      <label htmlFor="task-project">Project</label>
      <Select id="task-project" value={projectKey} onChange={key => { setProjectKey(key); setDraft(current => ({ ...current, repositories: [], pullRequests: [] })); setAttachmentEditor(emptyAttachmentEditor()); }} disabled={!catalog.projects.length}
        options={catalog.projects.length ? catalog.projects.map(project => ({ value: project.key, label: project.name })) : [{ value: '', label: 'No approved projects available' }]} />
      <TaskFields draft={draft} setDraft={setDraft} catalog={catalog} projectKey={projectKey} attachmentEditor={attachmentEditor} setAttachmentEditor={setAttachmentEditor} />
      <div className="form-actions"><button type="button" onClick={onClose}>Cancel</button><button className="primary" type="submit" disabled={!catalog.projects.length || attachmentsBlocked} aria-describedby={attachmentsBlocked ? 'attachment-edit-note' : undefined}>{pending ? 'Creating…' : 'Create task'}</button></div>
    </fieldset>{error && <p className="error" role="alert">{error}</p>}</form>
  </Modal>;
}

interface TaskDetailsProps {
  initialTask: Task; catalog: CatalogData; user: User; onClose: () => void; onSaved: () => void; onSessionExpired: () => void; onDeleted?: () => void;
}

export function TaskDetails(props: TaskDetailsProps) {
  return <TaskDetailsForm key={`${props.catalog.organization.id ?? props.catalog.organization.key}:${props.user.id}:${props.initialTask.id}`} {...props} />;
}

function TaskDetailsForm({ initialTask, catalog, user, onClose, onSaved, onSessionExpired, onDeleted }: TaskDetailsProps) {
  const [task, setTask] = useState(initialTask);
  const [publication, setPublication] = useState<SubmittedSkill | null>(null);
  const [draft, setDraft] = useState(() => draftFrom(initialTask));
  const [attachmentEditor, setAttachmentEditor] = useState(emptyAttachmentEditor);
  const attachmentsBlocked = attachmentEditorBlocked(attachmentEditor);
  const linked = usePullRequests([task.id], `${catalog.organization.id ?? catalog.organization.key}:${user.id}:${catalog.revision}:${task.version}`, onSessionExpired);
  const [status, setStatus] = useState(initialTask.status);
  const [confirmation, setConfirmation] = useState('');
  const [resolution, setResolution] = useState('');
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [auditReload, setAuditReload] = useState(0);
  const [events, setEvents] = useState<TaskEvent[] | null>(null);
  const [auditError, setAuditError] = useState('');
  const inFlight = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const path = `/api/tasks/${encodeURIComponent(task.id)}`;
  const archived = !!task.archivedAt;
  const readOnly = archived || (user.role !== 'admin' && (task.status === 'done' || task.status === 'cancelled'));

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setNotice('');
    void taskJson<{ task: unknown; publication?: SubmittedSkill | null }>(path, undefined, controller.signal).then(({ task, publication }) => {
      if (!isTask(task)) throw new Error('Invalid task response');
      if (controller.signal.aborted) return;
      setTask(task); setDraft(draftFrom(task)); setStatus(task.status); setConfirmation(''); setStale(false);
      setAttachmentEditor(emptyAttachmentEditor());
      setPublication(publication ?? null);
    }).catch(error => {
      if (controller.signal.aborted) return;
      setStale(true);
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setError(taskFailure(error, 'Unable to load current task details. Reload before editing.'));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, reload, onSessionExpired]);

  useEffect(() => {
    const controller = new AbortController();
    setEvents(null); setAuditError('');
    void taskJson<{ events: TaskEvent[] }>(`${path}/events`, undefined, controller.signal).then(({ events }) => {
      if (!Array.isArray(events)) throw new Error('Invalid audit response');
      if (!controller.signal.aborted) setEvents(events);
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setAuditError(taskFailure(error, 'Unable to load task activity.'));
    });
    return () => controller.abort();
  }, [path, auditReload, reload, onSessionExpired]);

  const changes: PatchTaskInput = { version: task.version };
  if (draft.title.trim() !== task.title.trim()) changes.title = draft.title.trim();
  if (draft.description !== task.description) changes.description = draft.description;
  if (draft.priority !== task.priority) changes.priority = draft.priority;
  if (draft.type !== task.type) changes.type = draft.type;
  if ((draft.department || null) !== task.department) changes.department = draft.department || null;
  if ((draft.targetDate || null) !== task.targetDate) changes.targetDate = draft.targetDate || null;
  if (JSON.stringify(draft.repositories) !== JSON.stringify(task.repositories)) changes.repositories = draft.repositories;
  if (JSON.stringify(draft.labels) !== JSON.stringify(task.labels ?? [])) changes.labels = draft.labels;
  if (JSON.stringify(draft.pullRequests) !== JSON.stringify(task.pullRequests ?? [])) changes.pullRequests = draft.pullRequests;
  if (status !== task.status) changes.status = status;
  const dirty = Object.keys(changes).length > 1;
  const unsavedEdits = dirty || draft.title !== task.title || attachmentsBlocked;
  const canRequestReview = user.role !== 'admin' && task.status === 'in_progress';
  const awaitingApproval = user.role !== 'admin' && task.status === 'in_review';
  const required = requiredConfirmation(task.status, status);
  const closing = status !== task.status && (status === 'done' || status === 'cancelled');
  async function save(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || pending || loading || stale || readOnly || !dirty || attachmentsBlocked) return;
    setNotice(''); setError('');
    if (!draft.title.trim()) { setError('Enter a title.'); return; }
    const problem = attachmentProblem(draft, eligibleRepositories(catalog, task.projectKey), { repositories: task.repositories, pullRequests: task.pullRequests ?? [] });
    if (problem) { setError(problem); return; }
    if (required && confirmation !== required) { setError(`Type ${required} exactly to confirm this administrator action.`); return; }
    const input: PatchTaskInput = { ...changes };
    if (required) input.confirmation = required;
    if (closing) input.resolution = resolution;
    await persistTask(path, input, 'PATCH');
  }

  async function requestReview() {
    if (inFlight.current || pending || loading || stale || unsavedEdits || !canRequestReview) return;
    await persistTask(`${path}/request-review`, { version: task.version });
  }

  async function removeTask() {
    setPending(true); setError('');
    try {
      await request(path, { confirmation: 'delete' }, undefined, 'DELETE');
      if (active.current) onDeleted?.();
    } catch (error) {
      if (!active.current) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setError(taskFailure(error, 'Unable to delete the task.'));
    } finally { if (active.current) setPending(false); }
  }

  async function persistTask(endpoint: string, input: PatchTaskInput, method?: 'PATCH') {
    inFlight.current = true;
    setPending(true); setNotice(''); setError('');
    try {
      const saved = await taskRecord(endpoint, input, undefined, method);
      if (!active.current) return;
      setTask(saved); setDraft(draftFrom(saved)); setStatus(saved.status); setConfirmation(''); setResolution('');
      setAttachmentEditor(emptyAttachmentEditor());
      setNotice('Changes saved.'); setAuditReload(value => value + 1); onSaved();
    } catch (error) {
      if (!active.current) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else {
        if (error instanceof ApiError && error.status === 409) setStale(true);
        setError(taskFailure(error, 'Unable to save the task. No changes have been confirmed.'));
      }
    } finally {
      inFlight.current = false;
      if (active.current) setPending(false);
    }
  }

  const taskActions = [
    { label: archived ? 'Restore' : 'Archive', icon: archived ? ArchiveRestore : Archive, onSelect: () => void persistTask(`${path}/${archived ? 'restore' : 'archive'}`, { version: task.version }) },
    ...(user.role === 'admin' ? [{ label: 'Delete task', icon: Trash2, danger: true, onSelect: () => { setDeleting(true); setDeleteConfirmation(''); } }] : []),
  ];
  return <Modal title="Task details" detail onClose={onClose} busy={pending} actions={!loading && !stale && <Menu label="Task actions" actions={taskActions} />}>
    <div className="task-context"><code>{task.identifier}</code><span>{catalog.projects.find(project => project.key === task.projectKey)?.name ?? task.projectKey}</span><span>Version {task.version}</span></div>
    {loading && <p role="status" className="muted">Loading current details…</p>}
    {!loading && !stale && publication && <section aria-labelledby="submitted-skill-title">
      <h3 id="submitted-skill-title">Submitted skill version</h3>
      <p>This immutable snapshot is the exact content submitted for review. Accepting this task reviews these files, not the personal skill's current draft.</p>
      <dl><dt>Name</dt><dd>{publication.name}</dd><dt>Source version</dt><dd>{publication.sourceVersion}</dd>
        <dt>Target version</dt><dd>{publication.targetVersion ?? 'New organization skill'}</dd><dt>Publication status</dt><dd>{publication.status}</dd></dl>
      <p>{publication.description}</p>
      {Object.entries(publication.files).sort(([left], [right]) => left === 'SKILL.md' ? -1 : right === 'SKILL.md' ? 1 : left.localeCompare(right)).map(([path, content]) => <div key={path}>
        <h4><code>{path}</code></h4><pre>{content}</pre>
      </div>)}
    </section>}
    <form onSubmit={save} aria-busy={pending || loading}><fieldset disabled={pending || loading || readOnly}>
      <label htmlFor="task-project">Project</label>
      <Select id="task-project" value={task.projectKey} onChange={() => undefined} disabled ariaDescribedBy="task-project-note"
        options={[{ value: task.projectKey, label: catalog.projects.find(project => project.key === task.projectKey)?.name ?? task.projectKey }]} />
      <p id="task-project-note" className="form-note">The project defines the task identifier and cannot change.</p>
      <TaskFields draft={draft} setDraft={setDraft} catalog={catalog} projectKey={task.projectKey} attachmentEditor={attachmentEditor} setAttachmentEditor={setAttachmentEditor} />
      <label htmlFor="task-status">Status</label>
      <Select id="task-status" value={status} onChange={value => { setStatus(value as TaskStatus); setConfirmation(''); setNotice(''); }} options={statusChoices(task, user.role).map(value => ({ value, label: statusNames[value] }))} />
      {required && <div className="confirmation-panel"><h3>Administrator confirmation</h3>
        <p>This will {required === 'accept' ? 'accept completed work' : required === 'cancel' ? 'cancel this task' : 'reopen terminal work'}. No action is sent until you confirm and save.</p>
        <label htmlFor="task-confirmation">Type {required} to confirm</label><input id="task-confirmation" autoComplete="off" value={confirmation} onChange={event => setConfirmation(event.target.value)} />
        {closing && <><label htmlFor="task-resolution">Resolution comment</label>
          <textarea id="task-resolution" rows={4} maxLength={8000} placeholder="What was done, validation, references and anything left open." value={resolution} onChange={event => setResolution(event.target.value)} /></>}
      </div>}
      {user.role !== 'admin' && <p className="form-note">Only administrators can accept, cancel, or reopen tasks.</p>}
    </fieldset>
      {archived ? <p className="notice">This task is archived. Restore it to edit.</p> : readOnly && <p className="notice">Terminal tasks are read-only for collaborators.</p>}
      {canRequestReview && !loading && unsavedEdits && <p id="review-save-note" className="form-note">Save or discard your changes before submitting for review.</p>}
      <div className="form-actions is-split"><button type="button" className="ghost" disabled={pending || loading} onClick={() => { setAttachmentEditor(emptyAttachmentEditor()); setLoading(true); setReload(value => value + 1); }}>{stale ? 'Reload task' : 'Discard changes'}</button>
        <span className="button-group">{canRequestReview && !loading && <button type="button" onClick={requestReview} disabled={pending || stale || unsavedEdits} aria-describedby={unsavedEdits ? 'review-save-note' : undefined}>Submit for review</button>}
        <button className="primary" type="submit" disabled={pending || loading || readOnly || stale || !dirty || attachmentsBlocked || (required !== undefined && confirmation !== required) || (closing && !resolution.trim())} aria-describedby={attachmentsBlocked ? 'attachment-edit-note' : undefined}>{pending ? 'Saving…' : 'Save changes'}</button></span>
      </div>
    </form>
    {deleting && <div className="confirmation-panel is-danger"><h3>Delete permanently</h3>
      <p>The task and its activity are removed for everyone. Its identifier is not reused. Archive it instead to keep the record.</p>
      <label htmlFor="task-delete-confirmation">Type delete to confirm</label>
      <input id="task-delete-confirmation" autoComplete="off" value={deleteConfirmation} onChange={event => setDeleteConfirmation(event.target.value)} />
      <div className="form-actions"><button type="button" onClick={() => setDeleting(false)}>Keep task</button>
        <button type="button" className="danger solid" disabled={pending || deleteConfirmation !== 'delete'} onClick={() => void removeTask()}>Delete permanently</button></div>
    </div>}
    {error && <p className="error" role="alert">{error}</p>}
    {(awaitingApproval || notice) && <p className="notice" role="status">{awaitingApproval ? 'This task is awaiting administrator approval.' : notice}</p>}
    <PullRequestList {...linked} pulls={linked.pulls[task.id]} />
    {task.resolution && <section className="task-resolution" aria-labelledby="resolution-title"><h3 id="resolution-title">Resolution</h3><Markdown>{task.resolution}</Markdown></section>}
    <section className="task-audit" aria-labelledby="activity-title"><h3 id="activity-title">Activity</h3>
      {auditError ? <><p className="error" role="alert">{auditError}</p><button type="button" onClick={() => setAuditReload(value => value + 1)}>Retry activity</button></>
        : events === null ? <p className="muted">Loading activity…</p>
        : !events.length ? <p className="muted">No recorded activity.</p>
        : <ol>{events.map(event => <li key={event.id}><div><strong>{event.action}</strong> <span className="muted">by {event.actorId}{event.agentKey ? ` via ${event.agentKey}` : ''}</span></div>{event.note && <p>{event.note}</p>}
          <p>{event.fromStatus && <>{statusNames[event.fromStatus]} → </>}{statusNames[event.toStatus]} · v{event.version}</p><time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString()}</time>
        </li>)}</ol>}
    </section>
  </Modal>;
}
