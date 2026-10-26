import { useEffect, useRef, useState, type DragEvent } from 'react';
import { ApiError, type User } from './api';
import type { CatalogData } from './Catalog';
import { NewTask, TaskDetails } from './TaskForms';
import { TASK_STATUSES, dragTransition, isTask, statusNames, taskFailure, taskJson, taskRecord, type Task, type TaskStatus } from './tasks';

export function TaskBoard({ catalog, user, onSessionExpired }: { catalog: CatalogData; user: User; onSessionExpired: () => void }) {
  const [query, setQuery] = useState({ search: '', projectKey: '', assigneeAgentKey: '', status: '' as TaskStatus | '', offset: 0 });
  const [tasks, setTasks] = useState<Task[]>([]);
  const [total, setTotal] = useState(0);
  const [pageExhausted, setPageExhausted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<'board' | 'list'>('board');
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<Task | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [moveError, setMoveError] = useState('');
  const [moveNotice, setMoveNotice] = useState('');
  const moveRequest = useRef<AbortController | null>(null);
  useEffect(() => () => { moveRequest.current?.abort(); }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    if (!query.offset) { setTasks([]); setTotal(0); setPageExhausted(false); }
    const params = new URLSearchParams({ limit: '100', offset: String(query.offset) });
    if (query.projectKey) params.set('projectKey', query.projectKey);
    if (query.assigneeAgentKey) params.set('assigneeAgentKey', query.assigneeAgentKey);
    if (query.status) params.set('status', query.status);
    if (query.search.trim()) params.set('search', query.search.trim());
    void taskJson<{ tasks: Task[]; total: number }>(`/api/tasks?${params}`, undefined, controller.signal).then(data => {
      if (!Array.isArray(data.tasks) || !data.tasks.every(isTask) || !Number.isInteger(data.total) || data.total < 0) throw new Error('Invalid collection response');
      if (controller.signal.aborted) return;
      setTasks(previous => query.offset ? [...previous, ...data.tasks.filter(task => !previous.some(item => item.id === task.id))] : data.tasks);
      setTotal(data.total);
      // Offset progress is based on the server page, not the deduplicated collection.
      setPageExhausted(data.tasks.length < 100 || query.offset + data.tasks.length >= data.total);
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setError(taskFailure(error, 'Unable to load tasks. Check your connection and try again.'));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, attempt, onSessionExpired]);

  function refresh() { setMoveError(''); setMoveNotice(''); setQuery(value => ({ ...value, offset: 0 })); setAttempt(value => value + 1); }
  function startDrag(event: DragEvent<HTMLButtonElement>, task: Task) {
    if (moveRequest.current || loading) { event.preventDefault(); return; }
    try {
      event.dataTransfer.setData('text/plain', task.id);
      event.dataTransfer.effectAllowed = 'move';
    } catch { event.preventDefault(); }
  }
  async function dropTask(event: DragEvent<HTMLElement>, status: TaskStatus) {
    event.preventDefault();
    if (moveRequest.current || loading) return;
    let id: string;
    try { id = event.dataTransfer.getData('text/plain'); } catch { return; }
    const task = tasks.find(task => task.id === id);
    if (!task) return;
    const transition = dragTransition(task, status, user.role);
    if (transition === 'unchanged') return;
    setMoveError(''); setMoveNotice('');
    if (transition === 'invalid') {
      setMoveError(`Cannot move ${task.identifier} from ${statusNames[task.status]} to ${statusNames[status]}. This status transition is not allowed. Open Task details for available transitions.`);
      return;
    }
    if (transition === 'confirmation') {
      setMoveNotice(`${task.identifier} was not moved. Accepting, cancelling, or reopening requires an administrator: open Task details, select the status, and enter the exact confirmation before saving.`);
      return;
    }
    const controller = new AbortController();
    moveRequest.current = controller;
    setMoving(task.id);
    try {
      const saved = await taskRecord(`/api/tasks/${encodeURIComponent(task.id)}`, { version: task.version, status }, controller.signal, 'PATCH');
      if (controller.signal.aborted) return;
      if (saved.id !== task.id || saved.status !== status || saved.version <= task.version) throw new Error('Task move was not confirmed');
      refresh();
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setMoveError(taskFailure(error, 'Unable to confirm the task move. The card has not been moved; reload tasks before retrying.'));
    } finally {
      if (!controller.signal.aborted) { moveRequest.current = null; setMoving(null); }
    }
  }
  const assignee = (task: Task) => catalog.agents.find(agent => agent.key === task.assigneeAgentKey)?.name ?? task.assigneeAgentKey ?? 'Unassigned';
  const project = (task: Task) => catalog.projects.find(project => project.key === task.projectKey)?.name ?? task.projectKey;

  return <div className="tasks-page">
    <div className="page-heading"><div><h1>Tasks</h1><p className="muted">A shared view of the work, from idea to acceptance.</p></div><button className="primary new-task" type="button" onClick={() => setCreating(true)}><span aria-hidden="true">＋ </span>New task</button></div>
    <div className="task-toolbar"><div className="view-switch" aria-label="Task view"><button type="button" aria-pressed={view === 'board'} onClick={() => setView('board')}>Board</button><button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button></div>
      <div className="task-filters"><label className="sr-only" htmlFor="search-tasks">Search tasks</label><input id="search-tasks" type="search" placeholder="Search tasks…" value={query.search} onChange={event => setQuery({ ...query, search: event.target.value, offset: 0 })} />
        <label className="sr-only" htmlFor="filter-project">Filter by project</label><select id="filter-project" value={query.projectKey} onChange={event => setQuery({ ...query, projectKey: event.target.value, offset: 0 })}><option value="">All projects</option>{catalog.projects.map(project => <option key={project.key} value={project.key}>{project.name}</option>)}</select>
        <label className="sr-only" htmlFor="filter-assignee">Filter by assignee</label><select id="filter-assignee" value={query.assigneeAgentKey} onChange={event => setQuery({ ...query, assigneeAgentKey: event.target.value, offset: 0 })}><option value="">All assignees</option>{catalog.agents.map(agent => <option key={agent.key} value={agent.key}>{agent.name}</option>)}</select>
        <label className="sr-only" htmlFor="filter-status">Filter by status</label><select id="filter-status" value={query.status} onChange={event => setQuery({ ...query, status: event.target.value as TaskStatus | '', offset: 0 })}><option value="">All statuses</option>{TASK_STATUSES.map(status => <option key={status} value={status}>{statusNames[status]}</option>)}</select>
        <button type="button" disabled={loading} onClick={refresh} aria-label="Reload tasks">↻</button>
      </div></div>
    <div className="collection-summary"><span>{tasks.length} loaded / {total} reported matching tasks · lane counts show loaded tasks</span>{loading && <span role="status">Loading tasks…</span>}</div>
    {error && <div className="collection-error"><p className="error" role="alert">{error}</p><button type="button" onClick={refresh}>Retry tasks</button></div>}
    {moving && <p className="move-status muted" role="status">Saving task move… The card stays in its current lane until the server confirms.</p>}
    {moveError && <div className="collection-error"><p className="error" role="alert">{moveError}</p><button type="button" disabled={!!moving || loading} onClick={refresh}>Reload collection</button></div>}
    {moveNotice && <p className="move-status notice" role="status">{moveNotice}</p>}
    {view === 'board' ? <div className="task-board">{TASK_STATUSES.map(status => {
      const lane = tasks.filter(task => task.status === status);
      return <section className={`board-lane status-${status}`} key={status} aria-label={statusNames[status]} onDragOver={event => { if (!moveRequest.current && !loading) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; } }} onDrop={event => void dropTask(event, status)}>
        <div className="lane-heading"><h2><span className="status-dot" aria-hidden="true" />{statusNames[status]}</h2><span className="lane-count" aria-label={`${lane.length} loaded tasks`}>{lane.length}</span></div>
        <div className="lane-cards">{lane.map(task => <button type="button" className="task-card" key={task.id} draggable={!moving && !loading} onDragStart={event => startDrag(event, task)} disabled={moving === task.id} aria-busy={moving === task.id} onClick={() => setSelected(task)} aria-label={`${task.identifier} ${task.title}`}>
          <span className="card-topline"><code>{task.identifier}</code><span className={`priority priority-${task.priority}`}>{task.priority}</span></span>
          <strong>{task.title}</strong><span className="card-project">{project(task)}</span><span className="card-assignee"><span className="avatar" aria-hidden="true">{task.assigneeAgentKey ? assignee(task).slice(0, 1) : '–'}</span>{assignee(task)}</span>
        </button>)}{!lane.length && <p className="lane-empty">No loaded tasks</p>}</div>
      </section>;
    })}</div> : <div className="task-table-wrap"><table className="task-table" aria-label="Tasks"><thead><tr><th scope="col">Task</th><th scope="col">Status</th><th scope="col">Project</th><th scope="col">Assignee</th><th scope="col">Priority</th></tr></thead><tbody>
      {tasks.map(task => <tr key={task.id}><td><button className="table-task" type="button" onClick={() => setSelected(task)} aria-label={`${task.identifier} ${task.title}`}><code>{task.identifier}</code><strong>{task.title}</strong></button></td><td><span className={`status-label status-${task.status}`}><span className="status-dot" aria-hidden="true" />{statusNames[task.status]}</span></td><td>{project(task)}</td><td>{assignee(task)}</td><td><span className={`priority priority-${task.priority}`}>{task.priority}</span></td></tr>)}
    </tbody></table>{!tasks.length && !loading && <p className="empty-collection">No matching tasks. Create a task or adjust your filters.</p>}</div>}
    {total > tasks.length && !pageExhausted && <div className="load-more"><button type="button" disabled={loading || !!error} onClick={() => setQuery({ ...query, offset: query.offset + 100 })}>{loading ? 'Loading…' : 'Load more tasks'}</button></div>}
    {pageExhausted && total > tasks.length && !loading && !error && <div className="collection-error"><p className="muted" role="status">Paging ended with {tasks.length} unique tasks loaded, but the server reported {total}. The collection may have changed while paging. Reload to reconcile the collection.</p><button type="button" onClick={refresh}>Reload collection</button></div>}
    <p className="task-footnote">Drag cards between allowed nonterminal lanes, or use the keyboard-accessible status selector in Task details. Terminal changes require exact administrator confirmation there. Assignment never runs an agent.</p>
    {creating && <NewTask catalog={catalog} onClose={() => setCreating(false)} onCreated={refresh} onSessionExpired={onSessionExpired} />}
    {selected && <TaskDetails initialTask={selected} catalog={catalog} user={user} onClose={() => setSelected(null)} onSaved={refresh} onSessionExpired={onSessionExpired} />}
  </div>;
}
