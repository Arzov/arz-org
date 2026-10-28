import { Pencil, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, failureMessage, request, type User } from './api';
import { Markdown } from './Markdown';
import { Button } from './ui/Button';
import type { TaskComment } from './tasks';

const reason = (error: unknown, fallback: string) => error instanceof ApiError && error.detail && error.status < 500 ? error.detail : failureMessage(error, fallback);

/** Observations on a task. Writing one never edits the task, so it cannot make anyone's open form stale. */
export function TaskComments({ taskId, user, readOnly, onSessionExpired }: { taskId: string; user: User; readOnly: boolean; onSessionExpired: () => void }) {
  const path = `/api/tasks/${encodeURIComponent(taskId)}/comments`;
  const [comments, setComments] = useState<TaskComment[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    void request(path, undefined, controller.signal).then(response => response.json()).then((data: { comments?: unknown }) => {
      if (!Array.isArray(data.comments)) throw new Error('Invalid comments response');
      if (!controller.signal.aborted) setComments(data.comments as TaskComment[]);
    }).catch(failure => {
      if (controller.signal.aborted) return;
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired();
      else setLoadError('Unable to load comments.');
    });
    return () => controller.abort();
  }, [path, reload, onSessionExpired]);

  const act = useCallback(async (operation: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await operation(); }
    catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired();
      else setError(reason(failure, 'Unable to save the comment. Try again.'));
    } finally { setBusy(false); }
  }, [onSessionExpired]);

  const add = (event: FormEvent) => {
    event.preventDefault();
    void act(async () => {
      const { comment } = await (await request(path, { body: draft })).json() as { comment: TaskComment };
      setComments(current => [...current ?? [], comment]);
      setDraft('');
    });
  };
  const save = (id: string, body: string) => act(async () => {
    const { comment } = await (await request(`${path}/${encodeURIComponent(id)}`, { body }, undefined, 'PATCH')).json() as { comment: TaskComment };
    setComments(current => current!.map(entry => entry.id === id ? comment : entry));
    setEditing(null);
  });
  const remove = (id: string) => act(async () => {
    await request(`${path}/${encodeURIComponent(id)}`, undefined, undefined, 'DELETE');
    setComments(current => current!.filter(entry => entry.id !== id));
  });

  return <section className="task-comments" aria-labelledby="comments-title"><h3 id="comments-title">Comments</h3>
    {loadError ? <><p className="error" role="alert">{loadError}</p><button type="button" onClick={() => setReload(value => value + 1)}>Retry comments</button></>
      : comments === null ? <p className="muted">Loading comments…</p>
      : !comments.length ? <p className="muted">No comments yet.</p>
      : <ol>{comments.map(comment => {
        const own = comment.author.id === user.id;
        return <li key={comment.id}><article aria-label={`Comment by ${comment.author.name}`}>
          <div className="comment-heading">
            <strong>{comment.author.name}</strong>
            <span className="muted">{comment.agentKey ? `via ${comment.agentKey} · ` : ''}<time dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleString()}</time>{comment.editedAt ? ' · edited' : ''}</span>
            {!readOnly && own && editing?.id !== comment.id && <Button variant="ghost" iconOnly icon={Pencil} aria-label="Edit comment" disabled={busy} onClick={() => setEditing({ id: comment.id, body: comment.body })} />}
            {(own || user.role === 'admin') && <Button variant="ghost" iconOnly icon={Trash2} aria-label="Delete comment" disabled={busy} onClick={() => void remove(comment.id)} />}
          </div>
          {editing?.id === comment.id
            ? <div className="comment-editor">
              <textarea aria-label="Edit comment" rows={3} maxLength={10_000} value={editing.body} onChange={event => setEditing({ id: comment.id, body: event.target.value })} />
              <div className="form-actions"><Button variant="primary" disabled={busy || !editing.body.trim()} onClick={() => void save(comment.id, editing.body)}>Save</Button><Button onClick={() => setEditing(null)}>Cancel</Button></div>
            </div>
            : <Markdown>{comment.body}</Markdown>}
        </article></li>;
      })}</ol>}
    {error && <p className="error" role="alert">{error}</p>}
    {readOnly ? <p className="muted">Restore the task to comment on it.</p>
      : <form className="comment-form" onSubmit={add}>
        <label htmlFor={`comment-${taskId}`}>Add a comment</label>
        <textarea id={`comment-${taskId}`} rows={3} maxLength={10_000} placeholder="Observations, findings or questions about this task (markdown)." value={draft} onChange={event => setDraft(event.target.value)} />
        <div className="form-actions"><Button type="submit" variant="primary" disabled={busy || !draft.trim()}>Comment</Button></div>
      </form>}
  </section>;
}
