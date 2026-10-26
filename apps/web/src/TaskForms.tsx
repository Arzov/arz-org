import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, type User } from './api';
import type { CatalogData } from './Catalog';
import { Modal } from './Modal';
import { requiredConfirmation, statusChoices, statusNames, taskFailure, taskJson, taskRecord, type Task, type TaskEvent, type TaskPriority, type TaskStatus, type PatchTaskInput } from './tasks';
import { TaskChat } from './TaskChat';

interface Draft { title: string; description: string; assigneeAgentKey: string; priority: TaskPriority }
const draftFrom = (task: Task): Draft => ({ title: task.title, description: task.description, assigneeAgentKey: task.assigneeAgentKey ?? '', priority: task.priority });

function TaskFields({ draft, setDraft, catalog }: { draft: Draft; setDraft: (draft: Draft) => void; catalog: CatalogData }) {
  return <>
    <label htmlFor="task-title">Title</label>
    <input id="task-title" required maxLength={180} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} />
    <label htmlFor="task-description">Description</label>
    <textarea id="task-description" rows={5} maxLength={8000} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} />
    <div className="field-pair"><div><label htmlFor="task-agent">Assignee agent</label>
      <select id="task-agent" value={draft.assigneeAgentKey} onChange={event => setDraft({ ...draft, assigneeAgentKey: event.target.value })}>
        <option value="">Unassigned</option>
        {draft.assigneeAgentKey && !catalog.agents.some(agent => agent.key === draft.assigneeAgentKey) && <option value={draft.assigneeAgentKey}>{draft.assigneeAgentKey} (not in active catalog)</option>}
        {catalog.agents.map(agent => <option key={agent.key} value={agent.key}>{agent.name}</option>)}
      </select></div><div><label htmlFor="task-priority">Priority</label>
      <select id="task-priority" value={draft.priority} onChange={event => setDraft({ ...draft, priority: event.target.value as TaskPriority })}>
        {(['low', 'medium', 'high', 'urgent'] as const).map(priority => <option key={priority} value={priority}>{priority[0]!.toUpperCase() + priority.slice(1)}</option>)}
      </select></div></div>
    <p className="form-note">Agents are definitions, not running sessions. Assignment does not start execution.</p>
  </>;
}

export function NewTask({ catalog, onClose, onCreated, onSessionExpired }: {
  catalog: CatalogData; onClose: () => void; onCreated: () => void; onSessionExpired: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({ title: '', description: '', assigneeAgentKey: '', priority: 'medium' });
  const [projectKey, setProjectKey] = useState(catalog.projects[0]?.key ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (!draft.title.trim() || !projectKey) { setError('Enter a title and choose an approved project.'); return; }
    setPending(true); setError('');
    try {
      await taskRecord('/api/tasks', { ...draft, title: draft.title.trim(), projectKey, assigneeAgentKey: draft.assigneeAgentKey || null });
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
      <TaskFields draft={draft} setDraft={setDraft} catalog={catalog} />
      <label htmlFor="task-project">Project</label><select id="task-project" required value={projectKey} onChange={event => setProjectKey(event.target.value)}>
        {!catalog.projects.length && <option value="">No approved projects available</option>}
        {catalog.projects.map(project => <option key={project.key} value={project.key}>{project.name}</option>)}
      </select>
      <div className="form-actions"><button type="button" onClick={onClose}>Cancel</button><button className="primary" type="submit" disabled={!catalog.projects.length}>{pending ? 'Creating…' : 'Create task'}</button></div>
    </fieldset>{error && <p className="error" role="alert">{error}</p>}</form>
  </Modal>;
}

export function TaskDetails({ initialTask, catalog, user, onClose, onSaved, onSessionExpired }: {
  initialTask: Task; catalog: CatalogData; user: User; onClose: () => void; onSaved: () => void; onSessionExpired: () => void;
}) {
  const [task, setTask] = useState(initialTask);
  const [draft, setDraft] = useState(() => draftFrom(initialTask));
  const [status, setStatus] = useState(initialTask.status);
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const [auditReload, setAuditReload] = useState(0);
  const [events, setEvents] = useState<TaskEvent[] | null>(null);
  const [auditError, setAuditError] = useState('');
  const inFlight = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const path = `/api/tasks/${encodeURIComponent(task.id)}`;
  const readOnly = user.role !== 'admin' && (task.status === 'done' || task.status === 'cancelled');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setNotice('');
    void taskRecord(path, undefined, controller.signal).then(task => {
      if (controller.signal.aborted) return;
      setTask(task); setDraft(draftFrom(task)); setStatus(task.status); setConfirmation(''); setStale(false);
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
  if ((draft.assigneeAgentKey || null) !== task.assigneeAgentKey) changes.assigneeAgentKey = draft.assigneeAgentKey || null;
  if (draft.priority !== task.priority) changes.priority = draft.priority;
  if (status !== task.status) changes.status = status;
  const dirty = Object.keys(changes).length > 1;
  const unsavedEdits = dirty || draft.title !== task.title;
  const canRequestReview = user.role !== 'admin' && task.status === 'in_progress';
  const awaitingApproval = user.role !== 'admin' && task.status === 'in_review';
  const required = requiredConfirmation(task.status, status);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || pending || loading || stale || readOnly || !dirty) return;
    setNotice(''); setError('');
    if (!draft.title.trim()) { setError('Enter a title.'); return; }
    if (required && confirmation !== required) { setError(`Type ${required} exactly to confirm this administrator action.`); return; }
    const input: PatchTaskInput = { ...changes };
    if (required) input.confirmation = required;
    await persistTask(path, input, 'PATCH');
  }

  async function requestReview() {
    if (inFlight.current || pending || loading || stale || unsavedEdits || !canRequestReview) return;
    await persistTask(`${path}/request-review`, { version: task.version });
  }

  async function persistTask(endpoint: string, input: PatchTaskInput, method?: 'PATCH') {
    inFlight.current = true;
    setPending(true); setNotice(''); setError('');
    try {
      const saved = await taskRecord(endpoint, input, undefined, method);
      if (!active.current) return;
      setTask(saved); setDraft(draftFrom(saved)); setStatus(saved.status); setConfirmation('');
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

  return <Modal title="Task details" detail onClose={onClose} busy={pending}>
    <div className="task-context"><code>{task.identifier}</code><span>{catalog.projects.find(project => project.key === task.projectKey)?.name ?? task.projectKey}</span><span>Version {task.version}</span></div>
    {loading && <p role="status" className="muted">Loading current details…</p>}
    <form onSubmit={save} aria-busy={pending || loading}><fieldset disabled={pending || loading || readOnly}>
      <TaskFields draft={draft} setDraft={setDraft} catalog={catalog} />
      <label htmlFor="task-status">Status</label><select id="task-status" value={status} onChange={event => { setStatus(event.target.value as TaskStatus); setConfirmation(''); setNotice(''); }}>
        {statusChoices(task, user.role).map(value => <option key={value} value={value}>{statusNames[value]}</option>)}
      </select>
      {required && <div className="confirmation-panel"><h3>Administrator confirmation</h3>
        <p>This will {required === 'accept' ? 'accept completed work' : required === 'cancel' ? 'cancel this task' : 'reopen terminal work'}. No action is sent until you confirm and save.</p>
        <label htmlFor="task-confirmation">Type {required} to confirm</label><input id="task-confirmation" autoComplete="off" value={confirmation} onChange={event => setConfirmation(event.target.value)} />
      </div>}
      {user.role !== 'admin' && <p className="form-note">Only administrators can accept, cancel, or reopen tasks.</p>}
    </fieldset>
      {readOnly && <p className="notice">Terminal tasks are read-only for collaborators.</p>}
      {canRequestReview && !loading && unsavedEdits && <p id="review-save-note" className="form-note">Save or discard your changes before submitting for review.</p>}
      <div className="form-actions"><button type="button" disabled={pending || loading} onClick={() => { setLoading(true); setReload(value => value + 1); }}>Reload task (discard edits)</button><button className="primary" type="submit" disabled={pending || loading || readOnly || stale || !dirty || (required !== undefined && confirmation !== required)}>{pending ? 'Saving…' : 'Save changes'}</button>
        {canRequestReview && !loading && <button type="button" onClick={requestReview} disabled={pending || stale || unsavedEdits} aria-describedby={unsavedEdits ? 'review-save-note' : undefined}>Submit for review</button>}
      </div>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {(awaitingApproval || notice) && <p className="notice" role="status">{awaitingApproval ? 'This task is awaiting administrator approval.' : notice}</p>}
    <TaskChat taskId={task.id} onSessionExpired={onSessionExpired} />
    <section className="task-audit" aria-labelledby="activity-title"><h3 id="activity-title">Activity</h3>
      {auditError ? <><p className="error" role="alert">{auditError}</p><button type="button" onClick={() => setAuditReload(value => value + 1)}>Retry activity</button></>
        : events === null ? <p className="muted">Loading activity…</p>
        : !events.length ? <p className="muted">No recorded activity.</p>
        : <ol>{events.map(event => <li key={event.id}><div><strong>{event.action}</strong> <span className="muted">by {event.actorId}</span></div>
          <p>{event.fromStatus && <>{statusNames[event.fromStatus]} → </>}{statusNames[event.toStatus]} · v{event.version}</p><time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString()}</time>
        </li>)}</ol>}
    </section>
  </Modal>;
}
