import { useCallback, useEffect, useState } from 'react';
import { CHAT_MODELS, type ChatModel, type ChatSession } from '../../../packages/domain/src/chat';
import { ApiError, failureMessage, request } from './api';
import type { CatalogData } from './Catalog';
import { ChatThread } from './ChatThread';

export function Chat({ catalog, onSessionExpired, pollMs }: { catalog: CatalogData; onSessionExpired: () => void; pollMs?: number }) {
  // Subagents (agents that report to another agent) are reached only through delegation.
  const primary = catalog.agents.filter(agent => !agent.reportsTo);
  const [sessions, setSessions] = useState<ChatSession[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [agentKey, setAgentKey] = useState(primary[0]?.key ?? '');
  const [model, setModel] = useState<ChatModel>('opus');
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
  const select = (id: string | null) => { setError(''); setSelected(id); };

  async function start() {
    setPending(true); setError('');
    try {
      const { session } = await (await request('/api/chat/sessions', { agentKey, model })).json() as { session: ChatSession };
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
          <strong>{session.title}</strong><span className="muted">{catalog.agents.find(agent => agent.key === session.agentKey)?.name ?? session.agentKey} · {session.model}</span>
        </button></li>)}</ul>
        : <p className="muted">No sessions yet.</p>)}
    </aside>
    <div className="chat-main">
      {selected ? <ChatThread key={selected} sessionId={selected} onSessionExpired={onSessionExpired} onUpdated={refresh} pollMs={pollMs} />
        : <section className="chat-start" aria-label="New session"><h2>New session</h2>
          <p className="muted">Work happens in sessions. Choose a primary agent; it delegates to its subagents on its own.</p>
          <label htmlFor="chat-agent">Agent</label>
          <select id="chat-agent" value={agentKey} onChange={event => setAgentKey(event.target.value)}>
            {primary.map(agent => <option key={agent.key} value={agent.key}>{agent.name}</option>)}
          </select>
          <label htmlFor="chat-new-model">Model</label>
          <select id="chat-new-model" value={model} onChange={event => setModel(event.target.value as ChatModel)}>
            {CHAT_MODELS.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
          <div className="form-actions"><button className="primary" type="button" disabled={pending || !agentKey} onClick={() => void start()}>New session</button></div>
        </section>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  </div>;
}
