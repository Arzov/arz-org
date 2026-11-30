import { Bot, Brain, ChevronLeft, ChevronRight, CircleAlert, FileText, LoaderCircle, MessageSquareText, Pencil, Plug, Search, Terminal, Trash2, Wrench, type LucideIcon } from 'lucide-react';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { AgentRun, ChatActivity, ChatMessage, ChatThread as Thread } from '../../../packages/domain/src/chat';
import { HARNESS_NAMES, type RuntimeOption } from '../../../packages/domain/src/runtimes';
import { ApiError, failureMessage, request } from './api';
import type { CatalogData } from './Catalog';
import { Composer } from './Composer';
import { startPolling } from './polling';
import { getChatDraft, setChatDraft } from './chatDrafts';
import { Markdown } from './Markdown';
import { useChatAttachments } from './useChatAttachments';
import { MessageAttachments } from './MessageAttachments';
import { ArtifactChangeCards } from './ArtifactChangeCard';
import { RunArtifactLinks } from './RunArtifactLinks';
import { LocalReviewCard, type LocalWork } from './LocalReviewCard';
import type { RuntimeChoice } from './RuntimePicker';
import { MessageActions } from './MessageActions';
import { Menu } from './ui/Menu';

function isThread(value: unknown): value is Thread {
  const thread = value as Thread | null;
  return !!thread && typeof thread === 'object' && !!thread.session && Array.isArray(thread.messages) && Array.isArray(thread.runs);
}

/** Pages overlap during live polling. Keep old pages, but let the newer snapshot replace matching rows. */
function mergeHistory(older: Thread, newer: Thread, history = older.history): Thread {
  const merge = <T extends { id: string }>(a: T[], b: T[]) => [...new Map([...a, ...b].map(row => [row.id, row])).values()];
  return { ...newer, messages: merge(older.messages, newer.messages), runs: merge(older.runs, newer.runs), activity: merge(older.activity, newer.activity), history };
}

function historyUnits(thread: Thread): string[] {
  return [...thread.runs.filter(run => !run.parentRunId).map(run => `run:${run.id}`), ...thread.messages.filter(message => !message.runId).map(message => `message:${message.id}`)];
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
  if (run.errorKind === 'auth') return `${name} is not connected (${run.error}). Connect it in Connectors.`;
  return `Run failed: ${run.error}`;
}

/** A line of the work log: a tool call, thinking, or something the agent said on its way to the answer. */
type WorkStep = Omit<ChatActivity, 'kind'> & { kind: ChatActivity['kind'] | 'note' };

/** What the agent says while it works is part of the work, not the answer: only once its turn ends is the last message the answer. */
function splitTurn(messages: ChatMessage[], steps: ChatActivity[], working: boolean) {
  const said = messages.filter(message => message.role === 'ceo');
  const lastStep = steps.reduce((latest, step) => Math.max(latest, Date.parse(step.createdAt)), 0);
  const final = working ? [] : said.filter((message, index) => index === said.length - 1 && Date.parse(message.createdAt) >= lastStep);
  const notes: WorkStep[] = said.filter(message => !final.includes(message)).map(message => ({ id: message.id, runId: message.runId ?? '', agent: 'ceo', kind: 'note', text: message.body, createdAt: message.createdAt }));
  const log = [...steps, ...notes].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  return { final, log };
}

function stepIcon(entry: WorkStep): LucideIcon {
  if (entry.kind === 'note') return MessageSquareText;
  if (entry.kind === 'thinking') return Brain;
  if (entry.kind === 'delegation') return Bot;
  if (entry.kind === 'output') return Terminal;
  if (/^Read\b/.test(entry.text)) return FileText;
  // Builds and tests run in the workspace: shown like commands.
  if (/^(Run\b|Workspace · )/.test(entry.text)) return Terminal;
  if (/^(Grep|Glob|Search|grep|glob)\b/.test(entry.text)) return Search;
  if (entry.text.includes(' · ')) return Plug;
  return Wrench;
}

function duration(run: AgentRun) {
  if (!run.finishedAt) return '';
  const seconds = Math.max(1, Math.round((Date.parse(run.finishedAt) - Date.parse(run.startedAt)) / 1000));
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

/** The provider's work for one run: thinking, tools, delegation and Worker reports, collapsible. */
function WorkBlock({ run, steps, reports, delegated, onArtifact, local, localSlot, stopping = false }: {
  run: AgentRun; steps: WorkStep[]; reports: ChatMessage[]; delegated: boolean; onArtifact?: (id: string) => void;
  /** The local runner work this turn started, which keeps the block working after the agent's own turn ends. */
  local?: LocalWork | null; localSlot?: (element: HTMLDivElement | null) => void; stopping?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const agentRunning = run.status === 'running';
  const running = agentRunning || !!local?.active;
  if (!running && !steps.length && !reports.length && !local) return null;
  const count = `${steps.length} ${steps.length === 1 ? 'step' : 'steps'}`;
  const label = stopping ? 'Stopping…' : agentRunning ? 'Working' : local?.waiting ? 'Pending approval' : local?.active ? 'Working on your computer' : run.stopped ? 'Stopped' : `Worked for ${duration(run)}`;
  const spinning = agentRunning || (!!local?.active && !local.waiting);
  // Always collapsed by default: the person opens it when they want the detail.
  return <details className="work-block" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>
      {spinning ? <LoaderCircle className="spinner" size={14} aria-hidden="true" /> : <ChevronRight className="disclosure-chevron" size={14} aria-hidden="true" />}
      <span>{label}</span>
      <span className="work-summary-meta">{count}{delegated ? ' · delegated to Worker' : ''}</span>
    </summary>
    {open && <ol className="work-steps">
      {(running ? steps.slice(-12) : steps).map(entry => {
        const Icon = stepIcon(entry);
        return <li key={entry.id} className={`work-step is-${entry.kind}${entry.agent === 'worker' && entry.kind !== 'delegation' ? ' is-worker' : ''}`}>
          <Icon size={14} aria-hidden="true" />
          {entry.kind === 'output' ? <pre className="work-output" aria-label="Command output">{entry.text}</pre> : <span className={`work-text${entry.kind === 'thinking' ? ' is-clamped' : ''}`} title={entry.kind === 'thinking' ? entry.text : undefined}>
            {entry.agent === 'worker' && entry.kind !== 'delegation' && <span className="work-agent">Worker · </span>}
            {entry.kind === 'thinking' && !entry.text ? 'Thinking (content withheld by the provider)' : entry.text}
          </span>}
        </li>;
      })}
      {local && <li className={`work-step is-local${local.attention ? ' is-attention' : ''}`} aria-live="polite">
        <Terminal size={14} aria-hidden="true" />
        <span className="work-text">{local.step}{local.detail && local.detail !== local.step ? <span className="work-agent"> · {local.detail}</span> : null}</span>
      </li>}
    </ol>}
    {localSlot && <div ref={localSlot} className="work-local" />}
    {open && reports.map(report => <div key={report.id} className="worker-report"><Markdown onArtifact={onArtifact}>{report.body}</Markdown></div>)}
  </details>;
}

/** The shown history is independent of the draft: typing must not parse Markdown or rebuild old work logs. */
const HistoryTurns = memo(function HistoryTurns({ thread, running, sending, stopping, localWork, onResend, onArtifact, onSessionExpired, localSlot, approvalSlot }: {
  thread: Thread; running: boolean; sending: boolean; stopping: boolean; localWork: LocalWork | null | undefined;
  onResend: (message: ChatMessage) => void; onArtifact?: (id: string) => void; onSessionExpired: () => void;
  localSlot: (element: HTMLDivElement | null) => void; approvalSlot: (element: HTMLDivElement | null) => void;
}) {
  const topRuns = thread.runs.filter(run => run.parentRunId === null);
  const rootIds = new Set(topRuns.map(run => run.id));
  const parent = new Map(thread.runs.map(run => [run.id, run.parentRunId ?? run.id]));
  const delegated = new Set(thread.runs.map(run => run.parentRunId).filter(Boolean));
  const messages = new Map<string, ChatMessage[]>();
  const activity = new Map<string, ChatActivity[]>();
  const orphans: ChatMessage[] = [];
  for (const message of thread.messages) {
    const root = message.runId ? parent.get(message.runId) : undefined;
    if (!root || !rootIds.has(root)) { orphans.push(message); continue; }
    const group = messages.get(root) ?? []; group.push(message); messages.set(root, group);
  }
  for (const entry of thread.activity) {
    const root = parent.get(entry.runId) ?? entry.runId;
    const group = activity.get(root) ?? []; group.push(entry); activity.set(root, group);
  }
  const own = (message: ChatMessage) => <div key={message.id} className="message message-user">{message.body && <div className="turn-user">{message.body}</div>}
    {!!message.attachments?.length && <MessageAttachments attachments={message.attachments} onSessionExpired={onSessionExpired} />}
    <MessageActions text={message.body} copyLabel="Copy your message" align="end" resendDisabled={running || sending} onResend={() => onResend(message)} /></div>;
  const answer = (message: ChatMessage) => <div key={message.id} className="message message-answer"><div className="turn-answer"><Markdown onArtifact={onArtifact}>{message.body}</Markdown></div>
    <MessageActions text={message.body} copyLabel="Copy answer" /></div>;
  return <>
    {!thread.messages.length && !topRuns.length && <p className="muted">No messages yet. Ask the CEO to plan, review or work on a task.</p>}
    {orphans.map(message => message.role === 'user' ? own(message) : answer(message))}
    {topRuns.map((run, index) => {
      const latest = index === topRuns.length - 1;
      const group = messages.get(run.id) ?? [];
      const { final, log: steps } = splitTurn(group, activity.get(run.id) ?? [], run.status === 'running');
      return <div key={run.id} className="turn">
        {group.filter(message => message.role === 'user').map(own)}
        <div className="turn-agent">
          <div className="turn-agent-label"><strong>CEO</strong><span>{HARNESS_NAMES[run.harness]} · {run.model}{run.effort ? ` · ${run.effort}` : ''}</span></div>
          {run.origin === 'local-event' && <p className="turn-origin">Continued after your computer reported back</p>}
          <WorkBlock run={run} steps={steps} reports={group.filter(message => message.role === 'worker')} delegated={delegated.has(run.id)} onArtifact={onArtifact} stopping={latest && stopping}
            {...latest && localWork ? { local: localWork, localSlot } : {}} />
          {final.map(answer)}
          <RunArtifactLinks sessionId={thread.session.id} runIds={[run.id, ...thread.runs.filter(entry => entry.parentRunId === run.id).map(entry => entry.id)]} answer={final.map(message => message.body).join('\n')} ready={run.status !== 'running'} onArtifact={onArtifact} onSessionExpired={onSessionExpired} />
          {latest && <div ref={approvalSlot} className="turn-approval" />}
          {latest && <ArtifactChangeCards sessionId={thread.session.id} ready={!running} refresh={thread.messages.length} onSessionExpired={onSessionExpired} />}
          {latest && !running && localWork !== undefined && steps.some(step => step.kind === 'tool' && step.text.includes('propose_local_action')) && !localWork?.waiting && !['approved', 'running', 'result'].includes(localWork?.guided ?? '') &&
            <p className="notice is-warning" role="status">There is no local action waiting for your approval: the agent's proposal did not go through, expired, or the server restarted. Ask the agent to propose it again, and start the runner again if it stopped.</p>}
          {run.status === 'failed' && run.error && (run.stopped
            ? <p className="notice">Stopped. Send a new message to continue.</p>
            : <p className="error"><CircleAlert size={16} aria-hidden="true" />{runFailure(run)}</p>)}
        </div>
      </div>;
    })}
  </>;
});

export function ChatThread({ sessionId, agents = [], projects, referenceOptions = [], referenceError, runtimes = [], onSessionExpired, onUpdated, onDeleted, onBack, onArtifact, onLocalConnect, pollMs = 2000 }: {
  sessionId: string; onArtifact?: (id: string) => void;
  /** The agent asked for the person's computer: open the connection panel beside the chat. */
  onLocalConnect?: () => void; onBack?: () => void; agents?: CatalogData['agents']; projects?: { key: string; name: string }[]; referenceOptions?: string[]; referenceError?: string; runtimes?: RuntimeOption[]; onSessionExpired: () => void; onUpdated?: () => void; onDeleted?: () => void; pollMs?: number;
}) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [loadError, setLoadError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [historyNotice, setHistoryNotice] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const expanded = useRef(false);
  const latestSnapshot = useRef<Thread | null>(null);
  const historyRequest = useRef<AbortController | null>(null);
  const historyGeneration = useRef(0);
  const loadVersion = useRef(0);
  const prependAnchor = useRef<{ height: number; top: number } | null>(null);
  // Infinite scroll calls the loader of the current render, never a stale closure from an earlier page.
  const loadEarlierRef = useRef<() => void>(() => {});
  useLayoutEffect(() => { loadEarlierRef.current = () => { if (!historyError && !historyRequest.current) void loadEarlier(); }; });
  const [sendError, setSendError] = useState('');
  const [body, setBody] = useState(() => getChatDraft(sessionId));
  // What is typed here survives going to another screen or chat, and marks the chat list.
  useEffect(() => { setChatDraft(sessionId, body); }, [sessionId, body]);
  const attachmentDraft = useChatAttachments(onSessionExpired);
  const submission = useRef<{ signature: string; id: string } | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [choice, setChoice] = useState<RuntimeChoice>({ agentKey: '', harness: '', model: '', effort: '' });
  const [project, setProject] = useState('');
  const [references, setReferences] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renamePending, setRenamePending] = useState(false);
  // The runner's state shows in the latest agent turn; the card itself renders inside that turn's work block.
  // `undefined` until the local card has loaded once; `null` then means this chat has no local work at all.
  const [localWork, setLocalWork] = useState<LocalWork | null | undefined>(undefined);
  const [localSlot, setLocalSlot] = useState<HTMLDivElement | null>(null);
  const [localFallback, setLocalFallback] = useState<HTMLDivElement | null>(null);
  const [approvalSlot, setApprovalSlot] = useState<HTMLDivElement | null>(null);
  const events = useRef({ onArtifact, onSessionExpired, onLocalConnect, send });
  useLayoutEffect(() => { events.current = { onArtifact, onSessionExpired, onLocalConnect, send }; });
  const openArtifact = useCallback((id: string) => events.current.onArtifact?.(id), []);
  const sessionExpired = useCallback(() => events.current.onSessionExpired(), []);
  const resend = useCallback((message: ChatMessage) => { void events.current.send(message.body, message.attachments?.map(file => file.id)); }, []);
  const connectAsked = useRef(false);
  const connectionRequested = useCallback((requested: boolean) => {
    if (requested && !connectAsked.current) events.current.onLocalConnect?.();
    connectAsked.current = requested;
  }, []);
  const chosen = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const path = `/api/chat/sessions/${encodeURIComponent(sessionId)}`;
  const running = !!thread?.runs.some(run => run.status === 'running' && run.parentRunId === null);
  const working = running || !!localWork?.active;
  useEffect(() => { if (!working) setStopping(false); }, [working]);

  const accept = useCallback((next: Thread) => {
    const previous = latestSnapshot.current;
    if (expanded.current && next.history?.hasMore && previous) {
      const known = new Set(historyUnits(previous));
      if (known.size && !historyUnits(next).some(id => known.has(id))) {
        // More than one page arrived while away. Never stitch disjoint windows and silently hide the missing turns.
        historyGeneration.current++; historyRequest.current?.abort(); historyRequest.current = null;
        expanded.current = false; prependAnchor.current = null; pinned.current = true;
        setHistoryExpanded(false); setLoadingHistory(false); setHistoryError('');
        setHistoryNotice('More messages arrived while you were away. Showing recent messages; load earlier messages to continue reading.');
      }
    }
    latestSnapshot.current = next;
    setThread(current => expanded.current && current?.session.id === next.session.id ? mergeHistory(current, next) : next);
    if (chosen.current) return;
    // A session whose last agent is no longer primary continues with the first primary agent.
    const primary = agents.filter(agent => !agent.reportsTo);
    const agentKey = primary.some(agent => agent.key === next.session.agentKey) ? next.session.agentKey : primary[0]?.key ?? next.session.agentKey;
    setChoice({ agentKey, harness: next.session.harness, model: next.session.model, effort: next.session.effort ?? '' });
    setProject(next.session.projectKey ?? '');
    setReferences(next.session.repositories ?? []);
  }, [agents]);

  const load = useCallback(async (signal?: AbortSignal) => {
    const version = ++loadVersion.current;
    try {
      const data: unknown = await (await request(path, undefined, signal)).json();
      if (!isThread(data)) throw new Error('Invalid chat response');
      if (!signal?.aborted && version === loadVersion.current) { accept(data); setLoadError(''); }
    } catch (error) {
      if (signal?.aborted || version !== loadVersion.current) return;
      if (error instanceof ApiError && error.status === 401) sessionExpired();
      else setLoadError('Unable to load this chat.');
    }
  }, [path, accept, sessionExpired]);

  useEffect(() => {
    const controller = new AbortController();
    historyGeneration.current++; historyRequest.current?.abort(); historyRequest.current = null;
    expanded.current = false; latestSnapshot.current = null; prependAnchor.current = null;
    setHistoryExpanded(false); setLoadingHistory(false); setHistoryError(''); setHistoryNotice('');
    chosen.current = false;
    setThread(null); setBody(getChatDraft(sessionId)); setSendError(''); setConfirmDelete(false);
    void load(controller.signal);
    return () => { controller.abort(); historyGeneration.current++; historyRequest.current?.abort(); };
  }, [load]);

  const wasRunning = useRef(false);
  // The agent also resumes on its own after runner events, with no message from this browser: while local work is
  // attached to this chat, keep reading the thread so those turns appear as they are written, not all at once later.
  const localAttached = !!localWork;
  // The card lives in one detached element that is only moved between containers: re-parenting a React portal target
  // would unmount and remount the card, which made it vanish and reappear (with a fresh load) as the turn changed.
  const localHost = useMemo(() => document.createElement('div'), []);
  useLayoutEffect(() => {
    const hasTurn = !!thread?.runs.some(run => run.parentRunId === null);
    const target = (hasTurn && localWork && localSlot?.isConnected ? localSlot : null) ?? localFallback;
    if (target && localHost.parentNode !== target) target.appendChild(localHost);
  });
  const localKey = localWork ? `${localWork.step}|${localWork.active}|${localWork.waiting}` : '';
  useEffect(() => { if (localKey) void load(); }, [localKey, load]);
  useEffect(() => {
    if (wasRunning.current && !running) onUpdated?.();
    wasRunning.current = running;
    if (!running && !localAttached) return;
    const controller = new AbortController();
    const stop = startPolling(() => { void load(controller.signal); }, pollMs);
    return () => { stop(); controller.abort(); };
  }, [running, localAttached, load, pollMs, onUpdated]);

  // Follow the conversation as it grows, like a terminal, while the reader is at the bottom; scrolling up to read stops it.
  const pinned = useRef(true);
  const column = useRef<HTMLDivElement>(null);
  const size = (thread?.messages.length ?? 0) + (thread?.activity.length ?? 0);
  useLayoutEffect(() => {
    const anchor = prependAnchor.current; const element = scroller.current;
    if (anchor && element) {
      const behavior = element.style.scrollBehavior;
      element.style.scrollBehavior = 'auto';
      element.scrollTop = anchor.top + element.scrollHeight - anchor.height;
      element.style.scrollBehavior = behavior;
      prependAnchor.current = null;
    }
  }, [thread]);
  // A page too short to scroll cannot reach the top: keep loading until it fills the viewport or history ends.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || !thread?.history?.hasMore || historyError || historyRequest.current) return;
    if (element.clientHeight > 0 && element.scrollHeight <= element.clientHeight + 120) loadEarlierRef.current();
  }, [thread, historyError]);
  const follow = useCallback(() => { if (pinned.current) scroller.current?.scrollTo?.({ top: scroller.current.scrollHeight }); }, []);
  useEffect(follow, [size, follow]);
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const onScroll = () => {
      pinned.current = element.scrollHeight - element.scrollTop - element.clientHeight < 120;
      // Reading upward past the first page loads the next one, like an infinite scroll.
      if (element.scrollTop < 120) loadEarlierRef.current();
    };
    element.addEventListener('scroll', onScroll, { passive: true });
    // Work blocks, local output and the approval grow without a new message.
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(follow);
    if (column.current) observer?.observe(column.current);
    return () => { element.removeEventListener('scroll', onScroll); observer?.disconnect(); };
  }, [thread !== null, follow]);

  async function loadEarlier() {
    const before = thread?.history?.before;
    if (!before || historyRequest.current) return;
    const controller = new AbortController(); historyRequest.current = controller;
    const generation = historyGeneration.current;
    setLoadingHistory(true); setHistoryError(''); setHistoryNotice('');
    try {
      const data: unknown = await (await request(`${path}?before=${encodeURIComponent(before)}`, undefined, controller.signal)).json();
      if (controller.signal.aborted || generation !== historyGeneration.current) return;
      if (!isThread(data) || data.session.id !== sessionId) throw new Error('Invalid history response');
      const element = scroller.current;
      if (element) prependAnchor.current = { height: element.scrollHeight, top: element.scrollTop };
      pinned.current = false; expanded.current = true; setHistoryExpanded(true);
      setThread(current => current?.session.id === sessionId ? mergeHistory(data, current, data.history) : current);
    } catch (error) {
      if (controller.signal.aborted || generation !== historyGeneration.current) return;
      if (error instanceof ApiError && error.status === 401) sessionExpired();
      else setHistoryError('Unable to load earlier messages. Try again.');
    } finally {
      if (historyRequest.current === controller) { historyRequest.current = null; setLoadingHistory(false); }
    }
  }

  function showRecent() {
    historyGeneration.current++; historyRequest.current?.abort(); historyRequest.current = null;
    expanded.current = false; prependAnchor.current = null; pinned.current = true;
    setHistoryExpanded(false); setLoadingHistory(false); setHistoryError(''); setHistoryNotice('');
    const latest = latestSnapshot.current;
    if (latest) setThread(current => ({ ...latest, session: current?.session ?? latest.session }));
  }

  /** Keeps the picked project or reference repositories on the chat right away, so leaving or reloading does not lose them. A failure is silent: sending still carries them. */
  function remember(context: { projectKey?: string | null; repositories?: string[] }) {
    request(path, context, undefined, 'PATCH').then(response => response.json()).then((data: { session?: Thread['session'] }) => {
      if (mounted.current && data.session) setThread(current => current && current.session.id === data.session!.id ? { ...current, session: { ...current.session, projectKey: data.session!.projectKey, repositories: data.session!.repositories } } : current);
      onUpdated?.();
    }).catch(error => { if (error instanceof ApiError && error.status === 401) onSessionExpired(); });
  }

  /** Sends the composer's text, or `again` (a message of yours sent a second time, leaving the draft alone). */
  async function send(again?: string, originalAttachmentIds?: string[]) {
    if (sending || running || stopping || attachmentDraft.busy) return;
    setSending(true); setSendError(''); pinned.current = true;
    let finishAttachments: ((accepted: boolean) => void) | undefined;
    let accepted = false;
    try {
      // The project goes only when it changed: omitted keeps the session's, null works without one.
      const changed = thread && project !== (thread.session.projectKey ?? '') ? { projectKey: project || null } : {};
      // Reference repositories likewise go only when the picked list changed; an empty list clears them.
      const referencesChanged = thread && JSON.stringify(references) !== JSON.stringify(thread.session.repositories ?? []) ? { repositories: references } : {};
      const attachmentIds = again === undefined ? await attachmentDraft.upload() : originalAttachmentIds ?? [];
      if (again === undefined) finishAttachments = attachmentDraft.holdForSend();
      if (!mounted.current) return;
      const payload = { body: again ?? body, ...choice, effort: choice.effort || null, ...changed, ...referencesChanged, ...(attachmentIds.length ? { attachmentIds } : {}) };
      const signature = JSON.stringify(payload);
      if (attachmentIds.length && submission.current?.signature !== signature) submission.current = { signature, id: crypto.randomUUID() };
      const data = await (await request(`${path}/messages`, { ...payload, ...(attachmentIds.length ? { clientMessageId: submission.current!.id } : {}) })).json() as { thread: unknown };
      accepted = true;
      if (!mounted.current) return;
      if (isThread(data.thread)) { loadVersion.current++; accept(data.thread); }
      if (again === undefined) { setBody(''); attachmentDraft.clear(); }
      submission.current = null;
      onUpdated?.();
    } catch (error) {
      if (!mounted.current) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setSendError(sendFailure(error));
    } finally { finishAttachments?.(accepted); if (mounted.current) setSending(false); }
  }

  async function stop() {
    setStopping(true); setSendError('');
    try {
      await request(`${path}/stop`, {});
      await load();
    } catch (error) {
      setStopping(false);
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setSendError(error instanceof ApiError && error.status === 409 ? 'The run already finished.' : failureMessage(error, 'Unable to stop the run.'));
    }
  }

  async function rename(event: React.FormEvent) {
    event.preventDefault();
    const title = (renaming ?? '').replace(/\s+/g, ' ').trim();
    if (!title || !thread) return;
    setRenamePending(true);
    setSendError('');
    try {
      const data = await (await request(path, { title }, undefined, 'PATCH')).json() as { session: { title: string } };
      setThread(current => current ? { ...current, session: { ...current.session, title: data.session.title } } : current);
      setRenaming(null);
      onUpdated?.();
    } catch (error) {
      setSendError(error instanceof ApiError && error.status === 401 ? 'Your session expired. Sign in again.' : failureMessage(error, 'Unable to rename this chat.'));
    } finally { setRenamePending(false); }
  }

  async function remove() {
    setSendError('');
    try {
      await request(path, undefined, undefined, 'DELETE');
      onDeleted?.();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setSendError(error instanceof ApiError && error.status === 409 ? 'Wait for the agent to finish before deleting this chat.' : failureMessage(error, 'Unable to delete the chat.'));
    }
  }

  if (!thread || thread.session.id !== sessionId) return <section className="chat-thread" aria-label="Chat">{loadError ? <p className="error" role="alert"><CircleAlert size={16} aria-hidden="true" />{loadError}</p> : <p className="loading" role="status">Loading chat…</p>}</section>;

  return <section className="chat-thread" aria-label="Chat">
    <header className="chat-header">
      {onBack && <button type="button" className="ghost icon-button chat-back" aria-label="All chats" onClick={onBack}><ChevronLeft size={16} aria-hidden="true" /></button>}
      <h2>{thread.session.title}</h2>
      <span className="chat-header-meta">{HARNESS_NAMES[thread.session.harness]} · {thread.session.model}</span>
      <Menu label="Chat actions" actions={[
        { label: 'Rename chat', icon: Pencil, onSelect: () => { setSendError(''); setRenaming(thread.session.title); } },
        { label: 'Delete chat', icon: Trash2, danger: true, onSelect: () => setConfirmDelete(true) },
      ]} />
    </header>
    {renaming !== null && <form className="notice chat-confirm" aria-label="Rename chat" onSubmit={event => void rename(event)}>
      <label htmlFor="chat-title" className="sr-only">Chat title</label>
      <input id="chat-title" autoFocus maxLength={80} value={renaming} onChange={event => setRenaming(event.target.value)} />
      <span className="button-group"><button type="button" onClick={() => setRenaming(null)}>Cancel</button>
        <button type="submit" className="primary" disabled={renamePending || !renaming.trim()}>{renamePending ? 'Saving…' : 'Save title'}</button></span>
    </form>}
    {confirmDelete && <div className="notice is-warning chat-confirm" role="alertdialog" aria-label="Delete chat">
      <span>Delete this chat, its history and message attachments? Artifacts are kept. This cannot be undone.</span>
      <span className="button-group"><button type="button" onClick={() => setConfirmDelete(false)}>Cancel</button>
        <button type="button" className="danger solid" onClick={() => void remove()}>Delete chat</button></span>
    </div>}
    <div className="chat-workspace"><div className="chat-main"><div className="chat-scroll" ref={scroller}>
      <div className="chat-column" ref={column}>
        {(loadingHistory || historyExpanded || historyError || historyNotice) && <div className="chat-history-controls">
          {loadingHistory && <p className="form-note chat-history-loading" role="status"><LoaderCircle className="spinner" size={14} aria-hidden="true" />Loading earlier messages…</p>}
          {historyError && <><p className="error" role="alert">{historyError}</p>
            <button type="button" className="ghost" onClick={() => void loadEarlier()}>Try again</button></>}
          {historyExpanded && <button type="button" className="ghost" onClick={showRecent}>Back to recent messages</button>}
          {historyNotice && <p className="form-note" role="status">{historyNotice}</p>}
        </div>}
        <HistoryTurns thread={thread} running={running} sending={sending} stopping={stopping} localWork={localWork} onResend={resend} onArtifact={onArtifact ? openArtifact : undefined}
          onSessionExpired={sessionExpired} localSlot={setLocalSlot} approvalSlot={setApprovalSlot} />
        <div className="chat-local-work" ref={setLocalFallback} />
        {createPortal(<LocalReviewCard sessionId={sessionId} mode="work" onSessionExpired={sessionExpired} onWork={setLocalWork} onConnectionRequested={connectionRequested} approvalTarget={approvalSlot?.isConnected ? approvalSlot : null} approvalReady={!running} />, localHost)}
      </div>
    </div>
    <div className="composer-dock">
      {sendError && <p className="error" role="alert"><CircleAlert size={16} aria-hidden="true" />{sendError}</p>}
      <Composer body={body} onBody={setBody} choice={choice} onChoice={next => { chosen.current = true; setChoice(next); }} agents={agents} runtimes={runtimes}
        attachments={attachmentDraft.items} onAddFiles={attachmentDraft.add} onRemoveAttachment={attachmentDraft.remove} attachmentsBusy={attachmentDraft.busy} attachmentError={attachmentDraft.error} onRetryAttachments={() => { void attachmentDraft.upload().catch(() => {}); }}
        projects={projects} project={project} onProject={next => { chosen.current = true; setProject(next); remember({ projectKey: next || null }); }}
        references={references} onReferences={next => { chosen.current = true; setReferences(next); remember({ repositories: next }); }} referenceOptions={referenceOptions} referenceError={referenceError}
        running={running} localWorking={!!localWork?.active} sending={sending} stopping={stopping} onSend={() => void send()} onStop={() => void stop()} placeholder="Ask for follow-up changes" />
       <p className="composer-hint">Enter to send · Shift+Enter for a new line</p>
     </div>
     </div></div>
  </section>;
}
