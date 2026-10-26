import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CHAT_MODELS, type ChatModel, type ChatThread } from '../../../packages/domain/src/chat';
import { ApiError, failureMessage, request } from './api';

const roleNames = { user: 'You', ceo: 'CEO', worker: 'Worker' } as const;

function isThread(value: unknown): value is ChatThread {
  const thread = value as ChatThread | null;
  return !!thread && typeof thread === 'object' && Array.isArray(thread.messages) && Array.isArray(thread.runs)
    && (thread.conversation === null || typeof thread.conversation === 'object');
}

function sendFailure(error: unknown) {
  if (error instanceof ApiError && error.status === 503) return 'Claude Code is not available in this runtime.';
  if (error instanceof ApiError && error.status === 409) return 'The CEO is already working on this conversation.';
  return failureMessage(error, 'Unable to send the message. It has not been recorded.');
}

export function TaskChat({ taskId, onSessionExpired, pollMs = 2000 }: { taskId: string; onSessionExpired: () => void; pollMs?: number }) {
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [loadError, setLoadError] = useState('');
  const [sendError, setSendError] = useState('');
  const [body, setBody] = useState('');
  const [model, setModel] = useState<ChatModel>('opus');
  const [sending, setSending] = useState(false);
  const modelChosen = useRef(false);
  const path = `/api/tasks/${encodeURIComponent(taskId)}/chat`;
  const running = !!thread?.runs.some(run => run.status === 'running' && run.parentRunId === null);

  const accept = useCallback((next: ChatThread) => {
    setThread(next);
    if (!modelChosen.current && next.conversation) setModel(next.conversation.model);
  }, []);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const data: unknown = await (await request(path, undefined, signal)).json();
      if (!isThread(data)) throw new Error('Invalid chat response');
      if (!signal?.aborted) { accept(data); setLoadError(''); }
    } catch (error) {
      if (signal?.aborted) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setLoadError('Unable to load the CEO chat.');
    }
  }, [path, accept, onSessionExpired]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (!running) return;
    const controller = new AbortController();
    const timer = setInterval(() => { void load(controller.signal); }, pollMs);
    return () => { clearInterval(timer); controller.abort(); };
  }, [running, load, pollMs]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (sending || running || !body.trim()) return;
    setSending(true); setSendError('');
    try {
      const data = await (await request(path, { body, model })).json() as { thread: unknown };
      if (isThread(data.thread)) accept(data.thread);
      setBody('');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setSendError(sendFailure(error));
    } finally { setSending(false); }
  }

  const failed = thread?.runs.filter(run => run.agentKey === 'ceo' && run.status === 'failed' && run.error) ?? [];
  const delegations = thread?.runs.filter(run => run.agentKey === 'worker') ?? [];
  return <section className="task-chat" aria-labelledby="chat-title"><h3 id="chat-title">CEO chat</h3>
    <p className="muted">Claude Code · read-only. The Worker inherits the CEO harness, model, and account.</p>
    {loadError && <p className="error">{loadError}</p>}
    {thread && (thread.messages.length ? <ol className="chat-messages">{thread.messages.map(message =>
      <li key={message.id} className={`chat-${message.role}`}><strong>{roleNames[message.role]}</strong><p>{message.body}</p></li>)}</ol>
      : <p className="muted">No messages yet. Ask the CEO about this task.</p>)}
    {delegations.length > 0 && <ul className="chat-runs">{delegations.map(run =>
      <li key={run.id}>Worker · {run.origin} {run.harness}/{run.model} · {run.description || 'delegated package'} · {run.status}</li>)}</ul>}
    {failed.map(run => <p key={run.id} className="error">CEO run failed: {run.error}</p>)}
    {running && <p role="status" className="notice">CEO is working…</p>}
    <form onSubmit={send}>
      <label htmlFor="chat-model">Model</label>
      <select id="chat-model" value={model} onChange={event => { modelChosen.current = true; setModel(event.target.value as ChatModel); }}>
        {CHAT_MODELS.map(value => <option key={value} value={value}>{value}</option>)}
      </select>
      <label htmlFor="chat-body">Message to the CEO</label>
      <textarea id="chat-body" rows={3} maxLength={8000} value={body} onChange={event => setBody(event.target.value)} />
      <div className="form-actions"><button className="primary" type="submit" disabled={sending || running || !body.trim()}>{sending ? 'Sending…' : 'Send'}</button></div>
    </form>
    {sendError && <p className="error" role="alert">{sendError}</p>}
  </section>;
}
