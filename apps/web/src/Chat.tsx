import { CircleAlert, Files, FolderTree, LoaderCircle, MessagesSquare, Plug, Square, SquarePen } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatSession } from '../../../packages/domain/src/chat';
import { HARNESS_NAMES, type RuntimeOption } from '../../../packages/domain/src/runtimes';
import { ApiError, failureMessage, request } from './api';
import type { CatalogData } from './Catalog';
import { ChatThread } from './ChatThread';
import { Composer } from './Composer';
import { LocalReviewCard } from './LocalReviewCard';
import { defaultChoice, type RuntimeChoice } from './RuntimePicker';
import { taskChatPrompt, type TaskChatDraft } from './taskChat';
import { FileViewer, RepositoryFiles, type FileSource } from './RepositoryFiles';
import { Select } from './ui/Select';
import { ArtifactsPanel } from './ArtifactsPanel';
import { ArtifactViewer } from './ArtifactViewer';
import { useChatAttachments } from './useChatAttachments';
import { PanelResizer, usePanelSettings } from './ui/PanelSettings';
import { useMyRepositories } from './useMyRepositories';

function ago(iso: string) {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function Chat({ catalog, onSessionExpired, pollMs, retryMs = 1500, recheckMs = 45_000, taskDraft, onTaskDraftConsumed }: { catalog: CatalogData; onSessionExpired: () => void; pollMs?: number; retryMs?: number; recheckMs?: number; taskDraft?: TaskChatDraft; onTaskDraftConsumed?: () => void }) {
  const chats = usePanelSettings('chats', 264, 180, 400);
  // On phones the chat list lives in the right-hand panel instead of on top of the conversation.
  const [mobile, setMobile] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 720px)').matches);
  const [chatsOpen, setChatsOpen] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(max-width: 720px)');
    const change = () => setMobile(query.matches);
    change(); query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  const localPanel = usePanelSettings('local', 360, 260, 600, true);
  const filesPanel = usePanelSettings('files', 340, 260, 600, true);
  const artifactsPanel = usePanelSettings('artifacts', 340, 260, 600, true);
  // Subagents (agents that report to another agent) are reached only through delegation.
  const primary = catalog.agents.filter(agent => !agent.reportsTo);
  const [sessions, setSessions] = useState<ChatSession[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [runtimes, setRuntimes] = useState<RuntimeOption[]>([]);
  const [choice, setChoice] = useState<RuntimeChoice>({ agentKey: primary[0]?.key ?? '', harness: '', model: '', effort: '' });
  const [body, setBody] = useState('');
  const attachmentDraft = useChatAttachments(onSessionExpired);
  const draftSession = useRef<ChatSession | null>(null);
  const submission = useRef<{ signature: string; id: string } | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [draftTaskId, setDraftTaskId] = useState<string | undefined>();
  // The reserved organization scope is not a project to work on. The chosen project gives the chat its task prefix and context.
  const projects = catalog.projects.filter(entry => !entry.system).map(entry => ({ key: entry.key, name: entry.name }));
  const [project, setProject] = useState('');
  const [references, setReferences] = useState<string[]>([]);
  const myRepositories = useMyRepositories(onSessionExpired);
  const referenceOptions = (myRepositories.repositories ?? []).map(entry => entry.fullName);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [localConnection, setLocalConnection] = useState<'none' | 'online' | 'offline'>('none');
  const [localOffer, setLocalOffer] = useState(false);
  const [connectRequested, setConnectRequested] = useState(false);
  const [connectingLocal, setConnectingLocal] = useState(false);
  const [connectUntil, setConnectUntil] = useState<number | null>(null);
  const [disconnectingLocal, setDisconnectingLocal] = useState(false);
  const [connectHint, setConnectHint] = useState('');
  const [localReviewVersion, setLocalReviewVersion] = useState(0);
  const [viewer, setViewer] = useState<{ kind: 'file'; source: FileSource; label: string; path: string } | { kind: 'artifact'; id: string; name: string } | null>(null);
  const [artifactFocus, setArtifactFocus] = useState<{ id: string; version: number } | null>(null);
  const artifactFocusVersion = useRef(0);
  const seenDrafts = useRef(new Set<string>());
  const [offeredDraft, setOfferedDraft] = useState<TaskChatDraft | null>(null);
  const applyTaskDraft = useCallback((draft: TaskChatDraft) => {
    const prompt = taskChatPrompt(draft);
    attachmentDraft.discard(); draftSession.current = null; submission.current = null;
    setSelected(null); setBody(prompt); setDraftTaskId(draft.taskId); setError('');
    setProject(draft.projectKey !== 'ORG' && catalog.projects.some(entry => !entry.system && entry.key === draft.projectKey) ? draft.projectKey : '');
    setOfferedDraft(null); onTaskDraftConsumed?.();
  }, [catalog.projects, onTaskDraftConsumed]);
  useEffect(() => {
    if (!taskDraft) { setOfferedDraft(null); return; }
    if (seenDrafts.current.has(taskDraft.id)) return;
    seenDrafts.current.add(taskDraft.id);
    try { taskChatPrompt(taskDraft); }
    catch { setError('Unable to open an invalid task reference.'); onTaskDraftConsumed?.(); return; }
    if (body || selected || pending || attachmentDraft.items.length) setOfferedDraft(taskDraft);
    else applyTaskDraft(taskDraft);
  }, [taskDraft, body, selected, pending, attachmentDraft.items.length, applyTaskDraft, onTaskDraftConsumed]);

  const fail = useCallback((caught: unknown, fallback: string) => {
    if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
    else setError(failureMessage(caught, fallback));
  }, [onSessionExpired]);

  const refresh = useCallback(async () => {
    try {
      const data = await (await request('/api/chat/sessions')).json() as { sessions: ChatSession[] };
      setSessions(data.sessions);
    } catch (caught) { fail(caught, 'Unable to load your chats.'); }
  }, [fail]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    // Options are advisory: without them sending stays disabled rather than failing loudly. A failed read is tried again
    // a couple of times, so a passing hiccup never leaves the runtimes looking disconnected.
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const attempt = (tries: number) => void request('/api/runtime/options').then(response => response.json() as Promise<{ runtimes: RuntimeOption[] }>)
      .then(data => {
        if (cancelled) return;
        setRuntimes(data.runtimes);
        // The server re-checks a disconnected runtime within a minute; read again so a passing bad read heals here too.
        clearTimeout(timer);
        if (data.runtimes.some(runtime => runtime.installed && !runtime.connected)) timer = setTimeout(() => attempt(1), recheckMs);
      })
      .catch(caught => {
        if (cancelled || caught instanceof ApiError && caught.status === 401) return;
        if (tries < 3) timer = setTimeout(() => attempt(tries + 1), retryMs * tries);
      });
    // Coming back to the tab reads the current state, so a sign-in finished elsewhere shows without a reload.
    const visible = () => { if (document.visibilityState === 'visible') { clearTimeout(timer); attempt(1); } };
    attempt(1);
    document.addEventListener('visibilitychange', visible);
    return () => { cancelled = true; clearTimeout(timer); document.removeEventListener('visibilitychange', visible); };
  }, [retryMs, recheckMs]);
  useEffect(() => { if (runtimes.length) setChoice(current => current.harness ? current : defaultChoice(catalog.agents, runtimes)); }, [runtimes, catalog.agents]);
  const select = (id: string | null) => {
    if (pending) return;
    setChatsOpen(false);
    attachmentDraft.discard(); draftSession.current = null; submission.current = null;
    setError(''); setSelected(id); setViewer(null);
  };

  /** The right rail shows one inspector at a time. */
  function openFiles() { setChatsOpen(false); localPanel.collapse(); artifactsPanel.collapse(); filesPanel.open(); }
  function showChats() { filesPanel.collapse(); artifactsPanel.collapse(); localPanel.collapse(); setChatsOpen(true); }
  function showLocal() { setChatsOpen(false); filesPanel.collapse(); artifactsPanel.collapse(); localPanel.open(); }
  function showArtifacts() { setChatsOpen(false); setArtifactFocus(null); filesPanel.collapse(); localPanel.collapse(); artifactsPanel.open(); }
  function openLinkedArtifact(id: string) {
    showArtifacts(); setViewer(null);
    setArtifactFocus({ id, version: ++artifactFocusVersion.current });
  }

  // Connected, or the command's window ran out: the button is usable again.
  useEffect(() => {
    if (connectUntil === null) return;
    if (localConnection !== 'none') { setConnectUntil(null); setConnectingLocal(false); return; }
    const timer = setTimeout(() => {
      setConnectUntil(null); setConnectingLocal(false);
      setConnectHint('The connection command expired before a computer connected. Press Connect local again for a new one.');
    }, Math.max(0, connectUntil - Date.now()));
    return () => clearTimeout(timer);
  }, [connectUntil, localConnection]);

  async function openLocal() {
    if (connectingLocal) return;
    setChatsOpen(false); filesPanel.collapse(); artifactsPanel.collapse(); setConnectHint(''); setConnectRequested(true); localPanel.open();
    // Already connected: nothing to wait for. Otherwise every press opens a fresh window for the command.
    if (localConnection !== 'none') return;
    setConnectingLocal(true);
    try {
      const data = await (await request('/api/local-review/connections', {})).json() as { offer?: { connectExpiresAt?: string } };
      // Stay busy until the computer connects or the pasted command can no longer pair it.
      const until = Date.parse(data.offer?.connectExpiresAt ?? '');
      if (Number.isFinite(until) && until > Date.now()) { setConnectUntil(until); return; }
    }
    catch (caught) { if (caught instanceof ApiError && caught.status === 401) onSessionExpired(); else setConnectHint(failureMessage(caught, 'Unable to open the local connection.')); }
    setConnectingLocal(false);
  }

  async function disconnectLocal() {
    setDisconnectingLocal(true); setConnectHint('');
    try { await request('/api/local-review/disconnect', {}); setLocalConnection('none'); setLocalReviewVersion(version => version + 1); }
    catch (caught) { if (caught instanceof ApiError && caught.status === 401) onSessionExpired(); else setConnectHint(failureMessage(caught, 'Unable to disconnect the local computer.')); }
    finally { setDisconnectingLocal(false); }
  }

  /** A new chat starts with its first message: create the session, then send. */
  async function start() {
    if (pending || attachmentDraft.busy) return;
    setPending(true); setError('');
    let finishAttachments: ((accepted: boolean) => void) | undefined;
    let accepted = false;
    try {
      const attachmentIds = await attachmentDraft.upload();
      finishAttachments = attachmentDraft.holdForSend();
      if (!mounted.current) return;
      const picked = { ...choice, effort: choice.effort || null };
      if (!draftSession.current) {
        const data = await (await request('/api/chat/sessions', { ...picked, ...project ? { projectKey: project } : {}, ...references.length ? { repositories: references } : {}, ...draftTaskId ? { taskId: draftTaskId } : {} })).json() as { session: ChatSession };
        draftSession.current = data.session;
        if (!mounted.current) return;
        setSessions(current => [data.session, ...(current ?? []).filter(entry => entry.id !== data.session.id)]);
      }
      const session = draftSession.current;
      const payload = { body, ...picked, ...(attachmentIds.length ? { attachmentIds } : {}) };
      const signature = JSON.stringify([session.id, payload]);
      if (attachmentIds.length && submission.current?.signature !== signature) submission.current = { signature, id: crypto.randomUUID() };
      await request(`/api/chat/sessions/${encodeURIComponent(session.id)}/messages`, { ...payload, ...(attachmentIds.length ? { clientMessageId: submission.current!.id } : {}) });
      accepted = true;
      if (!mounted.current) return;
      attachmentDraft.clear(); submission.current = null; draftSession.current = null;
      setBody(''); setProject(''); setReferences([]); setDraftTaskId(undefined);
      setSelected(session.id);
      void refresh();
    } catch (caught) { if (mounted.current) fail(caught, 'Unable to start a chat.'); }
    finally { finishAttachments?.(accepted); if (mounted.current) setPending(false); }
  }

  const sessionList = sessions && (sessions.length ? <ul className="chat-session-list">{sessions.map(session => <li key={session.id}>
        <button type="button" aria-current={selected === session.id || undefined} onClick={() => select(session.id)}>
          <strong>{session.title}</strong>
          <span className="session-meta">{session.projectKey ? `${projects.find(entry => entry.key === session.projectKey)?.name ?? session.projectKey} · ` : ''}{catalog.agents.find(entry => entry.key === session.agentKey)?.name ?? session.agentKey} · {HARNESS_NAMES[session.harness]} · {session.model}{session.effort ? ` · ${session.effort}` : ''} · {ago(session.updatedAt)}</span>
        </button></li>)}</ul>
        : <p className="chat-sessions-empty">No chats yet.</p>);
  const localCard = <LocalReviewCard key={localReviewVersion} onSessionExpired={onSessionExpired} onConnectionChange={setLocalConnection} onOfferChange={setLocalOffer} mode="connection" launcherVisible={connectRequested || localConnection !== 'none'} />;
  const inspector = mobile && chatsOpen ? 'chats' : !filesPanel.collapsed ? 'files' : !localPanel.collapsed ? 'local' : !artifactsPanel.collapsed ? 'artifacts' : null;
  const inspectorName = inspector === 'files' ? 'repositories' : inspector;
  const chatsSheet = { width: 340, initialWidth: 340, min: 260, max: 600, resizing: false, setWidth: () => undefined, beginResize: () => undefined, endResize: () => undefined, toggle: () => setChatsOpen(false) };
  const inspectorResizer = inspector === 'chats' ? chatsSheet : inspector === 'files' ? filesPanel : inspector === 'artifacts' ? artifactsPanel : localPanel;
  const inspectorWidth = inspector ? inspectorResizer.width : 48;
  return <div className={`chat-page${selected || viewer ? ' has-selection' : ''}${chats.collapsed ? ' chats-collapsed' : ''}${chats.resizing || inspectorResizer.resizing ? ' is-resizing' : ''}`} style={{ gridTemplateColumns: `${chats.collapsed ? 48 : chats.width}px minmax(0, 1fr) ${inspectorWidth}px` }}>
    <aside className={`chat-sessions${chats.resizing ? ' is-resizing' : ''}`} aria-label="Chats">
      <div className="chat-sessions-header">{!chats.collapsed && <h1>Chats</h1>}
        <button type="button" className="ghost icon-button" aria-label={chats.collapsed ? 'Expand chats' : 'Collapse chats'} aria-expanded={!chats.collapsed} aria-controls="chat-session-list" onClick={chats.toggle}>{chats.collapsed ? <MessagesSquare size={16} aria-hidden="true" /> : '‹'}</button></div>
      {!chats.collapsed && <div className="chat-sessions-new"><button type="button" className="ghost" onClick={() => select(null)}><SquarePen size={16} aria-hidden="true" /> New chat</button></div>}
      {!chats.collapsed && <PanelResizer label="chats" side="right" width={chats.width} initialWidth={chats.initialWidth} min={chats.min} max={chats.max}
        onChange={chats.setWidth} onStart={chats.beginResize} onEnd={chats.endResize} />}
      <div id="chat-session-list" hidden={chats.collapsed} className="chat-sessions-body">{!mobile && sessionList}</div>
    </aside>
      <div className="chat-main">
      {viewer && (viewer.kind === 'artifact' ? <ArtifactViewer key={viewer.id} artifactId={viewer.id} name={viewer.name} onBack={() => setViewer(null)} onSessionExpired={onSessionExpired} />
      : <FileViewer source={viewer.source} label={viewer.label} path={viewer.path} onBack={() => setViewer(null)} onSessionExpired={onSessionExpired} />)}
      <div className="chat-conversation" hidden={!!viewer} inert={!!viewer}>
      {offeredDraft && <div className="confirmation-panel" role="region" aria-label="Task draft handoff"><p>Use the task draft in a new chat? Your current composer or selected chat will be replaced.</p>
        <div className="form-actions"><button type="button" disabled={pending} onClick={() => applyTaskDraft(offeredDraft)}>Use task draft</button>
          <button type="button" onClick={() => { setOfferedDraft(null); onTaskDraftConsumed?.(); }}>Keep current draft</button></div></div>}
        {selected ? <ChatThread key={selected} sessionId={selected} agents={catalog.agents} projects={projects} referenceOptions={referenceOptions} referenceError={myRepositories.error} runtimes={runtimes} pollMs={pollMs} onArtifact={openLinkedArtifact} onLocalConnect={() => void openLocal()} onSessionExpired={onSessionExpired} onUpdated={refresh} onBack={() => mobile ? showChats() : select(null)}
        onDeleted={() => { select(null); void refresh(); }} />
        : <section className="chat-thread" aria-label="New chat">
          <div className="chat-empty"><h2>What should we work on?</h2><p>The CEO reads the repositories, plans with tasks and delegates to its Worker.</p></div>
          <div className="composer-dock">
            {error && <p className="error" role="alert"><CircleAlert size={16} aria-hidden="true" />{error}</p>}
            <Composer body={body} onBody={setBody} choice={choice} onChoice={setChoice} agents={catalog.agents} runtimes={runtimes}
              attachments={attachmentDraft.items} onAddFiles={attachmentDraft.add} onRemoveAttachment={attachmentDraft.remove} attachmentsBusy={attachmentDraft.busy} attachmentError={attachmentDraft.error} onRetryAttachments={() => { void attachmentDraft.upload().catch(() => {}); }}
              running={false} sending={pending} projects={projects} project={project} onProject={setProject}
              references={references} onReferences={setReferences} referenceOptions={referenceOptions} referenceError={myRepositories.error} onSend={() => void start()} placeholder="Ask the CEO anything about the company or a task" />
            <p className="composer-hint">Enter to send · Shift+Enter for a new line</p>
          </div>
        </section>}
      {selected && error && <p className="error" role="alert"><CircleAlert size={16} aria-hidden="true" />{error}</p>}
      </div>
      </div>
      <div className="local-panel-slot">
        {inspector && <PanelResizer label={`${inspectorName} panel`} side="left" width={inspectorResizer.width} initialWidth={inspectorResizer.initialWidth} min={inspectorResizer.min} max={inspectorResizer.max}
          onChange={inspectorResizer.setWidth} onStart={inspectorResizer.beginResize} onEnd={inspectorResizer.endResize} />}
        <aside id="chat-inspector" className={`local-session-panel${inspector ? '' : ' is-collapsed'}${inspectorResizer.resizing ? ' is-resizing' : ''}`} aria-label="Chat inspector">
          {!inspector && <div className="local-rail-toggle-group">
            {mobile && <button type="button" className="ghost icon-button local-rail-toggle" aria-label="Show chats panel" aria-expanded={false} aria-controls="chat-inspector-chats" onClick={showChats}><MessagesSquare size={16} aria-hidden="true" /></button>}
            <button type="button" className="ghost icon-button local-rail-toggle" aria-label="Show repositories panel" aria-expanded={false} aria-controls="chat-inspector-files" onClick={openFiles}><FolderTree size={16} aria-hidden="true" /></button>
            <button type="button" className="ghost icon-button local-rail-toggle" aria-label="Show artifacts panel" aria-expanded={false} aria-controls="chat-inspector-artifacts" onClick={showArtifacts}><Files size={16} aria-hidden="true" /></button>
            <button type="button" className="ghost icon-button local-rail-toggle" aria-label="Show local panel" aria-expanded={false} aria-controls="chat-inspector-local" onClick={showLocal}><Plug size={16} aria-hidden="true" /></button>
          </div>}
          {inspector && <div className="local-panel-header">
            <button type="button" className="ghost icon-button" aria-label={`Hide ${inspectorName} panel`} onClick={inspectorResizer.toggle}>›</button>
            <Select id="chat-inspector-select" ariaLabel="Panel" compact value={inspector} onChange={value => value === 'chats' ? showChats() : value === 'files' ? openFiles() : value === 'artifacts' ? showArtifacts() : showLocal()} options={[...(mobile ? [{ value: 'chats', label: 'Chats' }] : []), { value: 'files', label: 'Repositories' }, { value: 'artifacts', label: 'Artifacts' }, { value: 'local', label: 'Local Connect' }]} />
          </div>}
          <div id="chat-inspector-chats" className="local-panel-content" hidden={inspector !== 'chats'} aria-hidden={inspector !== 'chats' || undefined} inert={inspector !== 'chats'}>
            {mobile && <><div className="chat-sessions-new"><button type="button" className="ghost" onClick={() => select(null)}><SquarePen size={16} aria-hidden="true" /> New chat</button></div>
              <div className="chat-sessions-body">{sessionList}</div></>}
          </div>
          <div id="chat-inspector-files" className="local-panel-content" hidden={inspector !== 'files'} aria-hidden={inspector !== 'files' || undefined} inert={inspector !== 'files'}>
            <RepositoryFiles onOpen={file => setViewer({ ...file, kind: 'file' })} onSessionExpired={onSessionExpired} />
          </div>
          <div id="chat-inspector-artifacts" className="local-panel-content" hidden={inspector !== 'artifacts'} aria-hidden={inspector !== 'artifacts' || undefined} inert={inspector !== 'artifacts'}>
            {inspector === 'artifacts' && <ArtifactsPanel projects={projects} focusArtifact={artifactFocus} onFocusCleared={() => setArtifactFocus(null)} onOpen={artifact => setViewer({ kind: 'artifact', id: artifact.id, name: artifact.name })} onSessionExpired={onSessionExpired} />}
          </div>
          <div id="chat-inspector-local" className="local-panel-content" hidden={inspector !== 'local'} aria-hidden={inspector !== 'local' || undefined} inert={inspector !== 'local'}>
            <p className="form-note">Connect your computer so the agent can clone repositories and run local checks. Nothing runs until you approve an action.</p>
            <div className="local-panel-bar">{localConnection === 'none'
              ? <button type="button" className="primary" disabled={connectingLocal} aria-busy={connectingLocal} onClick={() => void openLocal()}>{connectingLocal ? <LoaderCircle size={14} className="spinner" aria-hidden="true" /> : <Plug size={14} aria-hidden="true" />} {connectingLocal ? connectUntil ? 'Waiting for your computer…' : 'Connecting…' : 'Connect local'}</button>
              : <button type="button" className="local-disconnect" disabled={disconnectingLocal} onClick={() => void disconnectLocal()}><Square size={14} aria-hidden="true" /> Disconnect</button>}</div>
            {localCard}
            {connectHint && <section className="local-review-card" aria-label="Local connection"><p className="notice is-warning" role="status">{connectHint}</p></section>}
          </div>
        </aside>
      </div>
    </div>;
}
