import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { AgentRun, ChatThread as Thread } from '../../../packages/domain/src/chat';
import { HARNESS_NAMES, type RuntimeOption } from '../../../packages/domain/src/runtimes';
import { ApiError, failureMessage, request } from './api';
import type { CatalogData } from './Catalog';
import { Markdown } from './Markdown';
import { RuntimePicker, type RuntimeChoice } from './RuntimePicker';

const roleNames = { user: 'You', ceo: 'CEO', worker: 'Worker' } as const;
const LIVE_ACTIVITY = 6;
const RUN_LOG = 5;

function isThread(value: unknown): value is Thread {
  const thread = value as Thread | null;
  return !!thread && typeof thread === 'object' && !!thread.session && Array.isArray(thread.messages) && Array.isArray(thread.runs);
}

function sendFailure(error: unknown) {
  if (error instanceof ApiError && error.status === 503) return 'Claude Code is not available in this runtime.';
  if (error instanceof ApiError && error.status === 409) return 'The agent is already working in this session.';
  return failureMessage(error, 'Unable to send the message. It has not been recorded.');
}

/** Explains a failed run; limits and missing sign-in point to the fix. */
function runFailure(run: AgentRun) {
  const name = HARNESS_NAMES[run.harness];
  if (run.errorKind === 'limit') return `${name} reached its usage or credit limit: ${run.error} Switch runtime or model below and send again, or try later.`;
  if (run.errorKind === 'auth') return `${name} is not connected (${run.error}). An administrator can connect it in Connectors.`;
  return `Run failed: ${run.error}`;
}

export function ChatThread({ sessionId, agents = [], runtimes = [], onSessionExpired, onUpdated, pollMs = 2000 }: {
  sessionId: string; agents?: CatalogData['agents']; runtimes?: RuntimeOption[]; onSessionExpired: () => void; onUpdated?: () => void; pollMs?: number;
}) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [loadError, setLoadError] = useState('');
  const [sendError, setSendError] = useState('');
  const [body, setBody] = useState('');
  const [choice, setChoice] = useState<RuntimeChoice>({ agentKey: '', harness: '', model: '', effort: '' });
  const [sending, setSending] = useState(false);
  const chosen = useRef(false);
  const path = `/api/chat/sessions/${encodeURIComponent(sessionId)}`;
  const running = !!thread?.runs.some(run => run.status === 'running' && run.parentRunId === null);

  const accept = useCallback((next: Thread) => {
    setThread(next);
    if (chosen.current) return;
    // A session whose last agent is no longer primary continues with the first primary agent.
    const primary = agents.filter(agent => !agent.reportsTo);
    const agentKey = primary.some(agent => agent.key === next.session.agentKey) ? next.session.agentKey : primary[0]?.key ?? next.session.agentKey;
    setChoice({ agentKey, harness: next.session.harness, model: next.session.model, effort: next.session.effort ?? '' });
  }, [agents]);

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
    chosen.current = false;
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
      const data = await (await request(`${path}/messages`, { body, ...choice, effort: choice.effort || null })).json() as { thread: unknown };
      if (isThread(data.thread)) setThread(data.thread);
      setBody('');
      onUpdated?.();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setSendError(sendFailure(error));
    } finally { setSending(false); }
  }

  const activity = thread?.activity ?? [];
  const topRuns = thread?.runs.filter(run => run.parentRunId === null) ?? [];
  const current = topRuns.find(run => run.status === 'running');
  const finished = topRuns.filter(run => run.status !== 'running').slice(-RUN_LOG);
  const delegations = thread?.runs.filter(run => run.parentRunId !== null) ?? [];
  const steps = (runId: string) => activity.filter(entry => entry.runId === runId);
  return <section className="chat-thread" aria-label="Chat session">
    {loadError && <p className="error">{loadError}</p>}
    {thread && <>
      <header className="chat-thread-header"><h2>{thread.session.title}</h2><span className="muted">{HARNESS_NAMES[thread.session.harness]} · {thread.session.model} · read files, delegate to Worker, manage tasks and read repositories</span></header>
      {thread.messages.length ? <ol className="chat-messages">{thread.messages.map(message =>
        <li key={message.id} className={`chat-${message.role}`}><strong>{roleNames[message.role]}</strong>
          {message.role === 'user' ? <p>{message.body}</p> : <Markdown>{message.body}</Markdown>}</li>)}</ol>
        : <p className="muted">No messages yet. Ask the CEO to plan, review or work on a task.</p>}
      {delegations.length > 0 && <ul className="chat-runs">{delegations.map(run =>
        <li key={run.id}>Worker · {run.origin} {run.harness}/{run.model}{run.effort ? `/${run.effort}` : ''} · {run.description || 'delegated package'} · {run.status}</li>)}</ul>}
      {finished.length > 0 && <div className="run-log">{finished.map(run => <div key={run.id}>
        {run.status === 'failed' && run.error && <p className="error">{runFailure(run)}</p>}
        {steps(run.id).length > 0 && <details><summary>{HARNESS_NAMES[run.harness]}/{run.model} · {run.status} · Activity · {steps(run.id).length} steps</summary>
          <ol className="activity-list">{steps(run.id).map(entry => <li key={entry.id}>{roleNames[entry.agent]} · {entry.text}</li>)}</ol></details>}
      </div>)}</div>}
      {running && <div className="live-activity"><p role="status" className="notice">CEO is working…</p>
        {current && <ol className="activity-list">{steps(current.id).slice(-LIVE_ACTIVITY).map(entry => <li key={entry.id}>{roleNames[entry.agent]} · {entry.text}</li>)}</ol>}</div>}
      <form className="chat-composer" onSubmit={send}>
        <label htmlFor="chat-body">Message</label>
        <textarea id="chat-body" rows={3} maxLength={8000} value={body} onChange={event => setBody(event.target.value)} />
        <RuntimePicker agents={agents} runtimes={runtimes} value={choice} onChange={next => { chosen.current = true; setChoice(next); }} idPrefix="chat" />
        <div className="form-actions"><button className="primary" type="submit" disabled={sending || running || !body.trim() || !choice.harness || !choice.model}>{sending ? 'Sending…' : 'Send'}</button></div>
      </form>
      {sendError && <p className="error" role="alert">{sendError}</p>}
    </>}
  </section>;
}
