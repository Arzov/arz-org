import { useCallback, useEffect, useState } from 'react';
import type { ChatSession } from '../../../packages/domain/src/chat';
import type { RuntimeOption } from '../../../packages/domain/src/runtimes';
import { defaultChoice, RuntimePicker, type RuntimeChoice } from './RuntimePicker';
import { ApiError, failureMessage, request } from './api';
import type { CatalogData } from './Catalog';
import { ChatThread } from './ChatThread';

export function Chat({ catalog, onSessionExpired, pollMs }: { catalog: CatalogData; onSessionExpired: () => void; pollMs?: number }) {
  // Subagents (agents that report to another agent) are reached only through delegation.
  const primary = catalog.agents.filter(agent => !agent.reportsTo);
  const [sessions, setSessions] = useState<ChatSession[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [runtimes, setRuntimes] = useState<RuntimeOption[]>([]);
  const [choice, setChoice] = useState<RuntimeChoice>({ agentKey: primary[0]?.key ?? '', harness: '', model: '', effort: '' });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const fail = useCallback((caught: unknown, fallback: string) => {
    if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
    else setError(failureMessage(caught, fallback));
  }, [onSessionExpired]);

  const refresh = useCallback(async () => {
    try {
      const data = await (await request('/api/chat/sessions')).json() as { sessions: ChatSession[] };
      setSessions(data.sessions);
    } catch (caught) { fail(caught, 'Unable to load your sessions.'); }
  }, [fail]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    // Options are advisory: without them the start button stays disabled rather than failing loudly.
    void request('/api/runtime/options').then(response => response.json() as Promise<{ runtimes: RuntimeOption[] }>)
      .then(data => setRuntimes(data.runtimes)).catch(() => setRuntimes([]));
  }, []);
  useEffect(() => { if (runtimes.length) setChoice(current => current.harness ? current : defaultChoice(catalog.agents, runtimes)); }, [runtimes, catalog.agents]);
  const select = (id: string | null) => { setError(''); setSelected(id); };

  async function start() {
    setPending(true); setError('');
    try {
      const { session } = await (await request('/api/chat/sessions', { ...choice, effort: choice.effort || null })).json() as { session: ChatSession };
      setSessions(current => [session, ...(current ?? [])]);
      setSelected(session.id);
    } catch (caught) { fail(caught, 'Unable to start a session.'); }
    finally { setPending(false); }
  }

  return <div className="chat-page">
    <aside className="chat-sessions" aria-label="Sessions">
      <div className="chat-sessions-header"><h1>Chat</h1><button type="button" aria-label="Start a new session" onClick={() => select(null)}>＋</button></div>
      {sessions && (sessions.length ? <ul>{sessions.map(session => <li key={session.id}>
        <button type="button" aria-current={selected === session.id || undefined} onClick={() => select(session.id)}>
          <strong>{session.title}</strong><span className="muted">{catalog.agents.find(entry => entry.key === session.agentKey)?.name ?? session.agentKey} · {session.harness} · {session.model}{session.effort ? ` · ${session.effort}` : ''}</span>
        </button></li>)}</ul>
        : <p className="muted">No sessions yet.</p>)}
    </aside>
    <div className="chat-main">
      {selected ? <ChatThread key={selected} sessionId={selected} agents={catalog.agents} runtimes={runtimes} onSessionExpired={onSessionExpired} onUpdated={refresh} pollMs={pollMs} />
        : <section className="chat-start" aria-label="New session"><h2>New session</h2>
          <p className="muted">Work happens in sessions. Choose a primary agent; it delegates to its subagents on its own.</p>
          <RuntimePicker agents={catalog.agents} runtimes={runtimes} value={choice} onChange={setChoice} idPrefix="chat-new" />
          <div className="form-actions"><button className="primary" type="button" disabled={pending || !choice.agentKey || !choice.harness || !choice.model} onClick={() => void start()}>New session</button></div>
        </section>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  </div>;
}
