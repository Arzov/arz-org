import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CHAT_MODELS, type ChatModel, type ChatThread as Thread } from '../../../packages/domain/src/chat';
import { ApiError, failureMessage, request } from './api';
import { Markdown } from './Markdown';

const roleNames = { user: 'You', ceo: 'CEO', worker: 'Worker' } as const;

function isThread(value: unknown): value is Thread {
  const thread = value as Thread | null;
  return !!thread && typeof thread === 'object' && !!thread.session && Array.isArray(thread.messages) && Array.isArray(thread.runs);
}

function sendFailure(error: unknown) {
  if (error instanceof ApiError && error.status === 503) return 'Claude Code is not available in this runtime.';
  if (error instanceof ApiError && error.status === 409) return 'The agent is already working in this session.';
  return failureMessage(error, 'Unable to send the message. It has not been recorded.');
}

export function ChatThread({ sessionId, onSessionExpired, onUpdated, pollMs = 2000 }: {
  sessionId: string; onSessionExpired: () => void; onUpdated?: () => void; pollMs?: number;
}) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [loadError, setLoadError] = useState('');
  const [sendError, setSendError] = useState('');
  const [body, setBody] = useState('');
  const [model, setModel] = useState<ChatModel>('opus');
  const [sending, setSending] = useState(false);
  const modelChosen = useRef(false);
  const path = `/api/chat/sessions/${encodeURIComponent(sessionId)}`;
  const running = !!thread?.runs.some(run => run.status === 'running' && run.parentRunId === null);

  const accept = useCallback((next: Thread) => {
    setThread(next);
    if (!modelChosen.current) setModel(next.session.model);
  }, []);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const data: unknown = await (await request(path, undefined, signal)).json();
      if (!isThread(data)) throw new Error('Invalid chat response');
      if (!signal?.aborted) { accept(data); setLoadError(''); }
    } catch (error) {
      if (signal?.aborted) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setLoadError('Unable to load this session.');
    }
  }, [path, accept, onSessionExpired]);

  useEffect(() => {
    const controller = new AbortController();
    modelChosen.current = false;
    setThread(null); setBody(''); setSendError('');
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !running) onUpdated?.();
    wasRunning.current = running;
    if (!running) return;
    const controller = new AbortController();
    const timer = setInterval(() => { void load(controller.signal); }, pollMs);
    return () => { clearInterval(timer); controller.abort(); };
  }, [running, load, pollMs, onUpdated]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (sending || running || !body.trim()) return;
    setSending(true); setSendError('');
    try {
      const data = await (await request(`${path}/messages`, { body, model })).json() as { thread: unknown };
      if (isThread(data.thread)) accept(data.thread);
      setBody('');
      onUpdated?.();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setSendError(sendFailure(error));
    } finally { setSending(false); }
  }

  const failed = thread?.runs.filter(run => run.parentRunId === null && run.status === 'failed' && run.error) ?? [];
  const delegations = thread?.runs.filter(run => run.parentRunId !== null) ?? [];
  return <section className="chat-thread" aria-label="Chat session">
    {loadError && <p className="error">{loadError}</p>}
    {thread && <>
      <header className="chat-thread-header"><h2>{thread.session.title}</h2><span className="muted">CEO · Claude Code · read files, delegate to Worker, manage tasks</span></header>
      {thread.messages.length ? <ol className="chat-messages">{thread.messages.map(message =>
        <li key={message.id} className={`chat-${message.role}`}><strong>{roleNames[message.role]}</strong>
          {message.role === 'user' ? <p>{message.body}</p> : <Markdown>{message.body}</Markdown>}</li>)}</ol>
        : <p className="muted">No messages yet. Ask the CEO to plan, review or work on a task.</p>}
      {delegations.length > 0 && <ul className="chat-runs">{delegations.map(run =>
        <li key={run.id}>Worker · {run.origin} {run.harness}/{run.model} · {run.description || 'delegated package'} · {run.status}</li>)}</ul>}
      {failed.map(run => <p key={run.id} className="error">Run failed: {run.error}</p>)}
      {running && <p role="status" className="notice">CEO is working…</p>}
      <form className="chat-composer" onSubmit={send}>
        <label htmlFor="chat-body">Message</label>
        <textarea id="chat-body" rows={3} maxLength={8000} value={body} onChange={event => setBody(event.target.value)} />
        <div className="form-actions"><label htmlFor="chat-model">Model</label>
          <select id="chat-model" value={model} onChange={event => { modelChosen.current = true; setModel(event.target.value as ChatModel); }}>
            {CHAT_MODELS.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
          <button className="primary" type="submit" disabled={sending || running || !body.trim()}>{sending ? 'Sending…' : 'Send'}</button></div>
      </form>
      {sendError && <p className="error" role="alert">{sendError}</p>}
    </>}
  </section>;
}
