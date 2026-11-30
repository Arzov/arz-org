import { Check, Copy, LoaderCircle, MonitorSmartphone, Terminal } from 'lucide-react';
import { startPolling } from './polling';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError, failureMessage, request } from './api';
import { activeLocalService, type LocalService } from '../../../packages/domain/src/local-services';
import { LocalServices } from './LocalServices';
import { localLauncherCommands } from '../../../packages/domain/src/local-launcher';

interface Capabilities { platform: string; arch: string; elevated?: boolean; git: { available: boolean }; githubCli: { available: boolean; authenticated?: boolean }; docker: { available: boolean; usable?: boolean }; worktreesRoot?: string; deviceProviders?: { id: string; available: boolean }[] }
interface Device { id: string; capabilities: Capabilities; connected: boolean; worktreesRoot?: string; lastConnectedAt?: string; tunnelId?: string }
interface Proposal { executable: string; args: string[]; cwd: string; target: string; privilege: string; network: string; effects: string[]; installation?: boolean; source?: string; version?: string; mode?: string; port?: number; expiresAt: string }
interface Job {
  id: string; status: string; commitSha: string; createdAt?: string; updatedAt?: string; failure?: string; sourceKind?: 'published-commit' | 'worktree-snapshot'; sourceDigest?: string;
  autonomy?: 'repository-user';
  output?: { text: string; truncated: boolean };
  activity?: { at: string; text: string }[];
  sourceFiles?: { path: string; size: number; sha256: string; mode?: number }[];
  /** The published commit the changed files build on, and the files removed since it. */
  sourceBase?: string; sourceDeleted?: string[]; refresh?: boolean;
  guided?: { state: string; analysis?: { paths: string[]; notes?: string[] }; proposal?: Proposal; digest?: string; result?: { outcome: string; summary: string } };
}
interface View {
  offer: { id: string; worktreeId: string; repository: string; branch: string; autonomy?: 'repository-user'; connectionOnly?: boolean; worktree?: { changes?: { uncommitted: boolean; unpushed: boolean } } } | null;
  pendingPairing: { code: string; capabilities: Capabilities; expiresAt: string; authorized: boolean } | null;
  devices: Device[];
  services?: LocalService[];
  job: Job | null;
  automationPaused?: boolean;
  automationError?: string | null;
  connectionRequested?: boolean;
  launcher?: { version: string; origin?: string; offerId?: string; posix: string; posixElevated?: string; windows: string; fallback: string } | null;
}

const failureHelp: Record<string, string> = {
  'github-cli-missing': 'This computer does not have the GitHub CLI. Install it (macOS: brew install gh) and run gh auth login, then paste the command again.',
  'github-unauthenticated': 'The GitHub CLI is not signed in on this computer. Run gh auth login, then paste the command again.',
  'github-denied': 'GitHub refused this repository or branch for that account. Check the exact owner/name and that your account can read it.',
  'network-unreachable': 'This computer could not reach api.github.com. Check VPN, proxy or firewall, then try again.',
  'analysis-rejected': 'The app rejected the inspection, usually because the review changed. Start the review again from a fresh card.',
  'analysis-invalid': 'The app could not accept the evidence this runner sent; the runner is out of date. Copy the start command again to get the current runner.',
  timeout: 'Reading the repository from GitHub timed out. Try again on a stable connection.',
  'inspection-unavailable': 'The runner could not inspect this revision. Its terminal prints the step that failed; send that line in this chat.',
};
const failureText = (error: unknown, fallback: string) => error instanceof ApiError && error.status < 500 ? (error.detail ?? fallback) : failureMessage(error, fallback);

const WORK_ROOT_KEY = 'zorg.local.workRoot';

/** What the local runner is doing now, shown in the agent's work block. */
export interface LocalWork {
  active: boolean; waiting: boolean; attention: boolean; step: string; detail?: string;
  /** The agent-guided action's state, so the chat can tell an approval on screen from one that never arrived. */
  guided?: string;
}

/**
 * The Chats-level local connection: one card with the command to start the runner, an approval for that computer,
 * and the exact action consent. Opening it contacts nothing on the host.
 */
/** Offers already started automatically in this page: shared by the side panel and the chat card, and kept when a card remounts. */
const autoStarted = new Set<string>();

export function LocalReviewCard({ sessionId, mode = 'connection', onSessionExpired, onConnectionChange, onLocalStatusChange, onOfferChange, onWork, onConnectionRequested, approvalTarget, approvalReady = true, launcherVisible = true, background = false }: {
  sessionId?: string; mode?: 'connection' | 'work'; onSessionExpired: () => void; onConnectionChange?: (state: 'none' | 'online' | 'offline') => void; onLocalStatusChange?: (status: string | null) => void; onOfferChange?: (present: boolean) => void;
  /** Work mode: the runner state for the agent's work block, or null when there is nothing local to show. */
  onWork?: (work: LocalWork | null) => void;
  /** Work mode: the agent asked for a computer and none is connected yet. */
  onConnectionRequested?: (requested: boolean) => void;
  /** Work mode: where the approval goes in the conversation, under the agent's explanation, outside the collapsible work block. */
  approvalTarget?: HTMLElement | null;
  /** Work mode: false while the agent is still writing its turn, so its explanation appears before the approval. */
  approvalReady?: boolean;
  /** The launcher stays hidden until the person asks to connect from the panel. */
  launcherVisible?: boolean;
  /** The card is out of sight (its panel is closed): it only needs to notice a change now and then. */
  background?: boolean;
}) {
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const [pendingLabel, setPendingLabel] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [copied, setCopied] = useState(false);
  // The folder the person typed is a browser convenience: shown again next time, the runner still validates it.
  const [workRoot, setWorkRoot] = useState(() => { try { return localStorage.getItem(WORK_ROOT_KEY) ?? ''; } catch { return ''; } });
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [choosingComputer, setChoosingComputer] = useState(false);
  const [connectUntil, setConnectUntil] = useState<number | null>(null);
  const previousTunnels = useRef(new Set<string>());
  const [removingId, setRemovingId] = useState<string | null>(null);
  const changeWorkRoot = (value: string) => {
    setWorkRoot(value);
    try { if (value.trim()) localStorage.setItem(WORK_ROOT_KEY, value); else localStorage.removeItem(WORK_ROOT_KEY); } catch { /* storage unavailable */ }
  };
  const mounted = useRef(true);
  const loadVersion = useRef(0);
  // Without an offer nothing is happening on a computer, so the card looks less often.
  const hasOffer = useRef(false);

  const apply = useCallback((caught: unknown, fallback: string) => {
    if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
    else setError(failureText(caught, fallback));
  }, [onSessionExpired]);

  const load = useCallback(async (signal?: AbortSignal) => {
    const version = ++loadVersion.current;
    try {
      const path = sessionId ? `/api/chat/sessions/${encodeURIComponent(sessionId)}/local-review` : '/api/local-review';
      const data = await (await request(path, undefined, signal)).json() as View;
      if (mounted.current && !signal?.aborted && version === loadVersion.current) {
        setView(data);
        hasOffer.current = !!data.offer || !!data.services?.some(activeLocalService);
        onOfferChange?.(!!data.offer);
        onConnectionRequested?.(!!data.connectionRequested);
        onConnectionChange?.(data.devices.some(device => device.connected) ? 'online' : 'none');
        onLocalStatusChange?.(!data.offer || !data.job ? null : !data.devices.some(device => device.connected) ? 'offline' : data.job.guided?.state === 'running' ? 'executing' : data.job.status);
      }
    } catch (caught) {
      if (!signal?.aborted && mounted.current && version === loadVersion.current) apply(caught, 'Unable to read the local review card.');
    }
  }, [sessionId, apply, onConnectionChange, onLocalStatusChange, onOfferChange, onConnectionRequested]);

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    void load(controller.signal);
    return () => { mounted.current = false; controller.abort(); };
  }, [load]);
  useEffect(() => {
    const controller = new AbortController();
    const stop = startPolling(() => { void load(controller.signal); }, () => background ? 20_000 : hasOffer.current ? mode === 'work' ? 1_000 : 3_000 : 10_000);
    return () => { stop(); controller.abort(); };
  }, [load, background, mode]);
  // A remembered computer that was removed elsewhere stops being the selected one.
  useEffect(() => {
    if (view && selectedDeviceId && !view.devices.some(device => device.id === selectedDeviceId)) setSelectedDeviceId(null);
  }, [view, selectedDeviceId]);

  async function act(work: () => Promise<void>, fallback: string, label = '') {
    const started = Date.now();
    setPending(true); setPendingLabel(label); setError(''); setNotice('');
    try { await work(); await load(); }
    catch (caught) { apply(caught, fallback); }
    finally {
      // A local request can finish before the browser paints; hold the state briefly so the control never just blinks.
      const remaining = 500 - (Date.now() - started);
      if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
      setPending(false); setPendingLabel('');
    }
  }

  async function authorize(code: string) {
    // Keep the control loading until the runner is connected, not just until the request returns.
    setPending(true); setPendingLabel('authorizing'); setError(''); setNotice('');
    previousTunnels.current = new Set(view?.devices.filter(device => device.connected).map(device => device.tunnelId ?? device.id));
    try {
      await request(`/api/local-review/pairings/${encodeURIComponent(code)}/authorize`, { scope: 'repository-user' });
      setNotice('Waiting for the approved computer to connect…');
      setConnecting(true);
    } catch (caught) {
      apply(caught, 'Unable to approve this computer.');
      setPending(false); setPendingLabel('');
    }
    void load();
  }

  async function chooseComputer(device?: Device) {
    setConnectUntil(null);
    setSelectedDeviceId(device?.id ?? null);
    changeWorkRoot(device?.worktreesRoot ?? device?.capabilities.worktreesRoot ?? '');
    setChoosingComputer(true);
    await act(async () => {
      const data = await (await request('/api/local-review/connections', {})).json() as { offer: { connectExpiresAt: string } };
      setConnectUntil(Date.parse(data.offer.connectExpiresAt));
    }, 'Unable to prepare the local connection.');
  }

  async function cancelConnection() {
    await act(async () => {
      await request('/api/local-review/connections/cancel', {});
      setChoosingComputer(false); setConnectUntil(null); setConnecting(false); setSelectedDeviceId(null);
    }, 'Unable to cancel the connection.');
  }

  async function disconnectComputer() {
    await act(async () => {
      await request('/api/local-review/disconnect', {});
      setChoosingComputer(false); setConnectUntil(null); setConnecting(false); setSelectedDeviceId(null);
    }, 'Unable to disconnect the computer.');
  }

  async function removeComputer(id: string) {
    await act(async () => {
      await request(`/api/local-review/computers/${encodeURIComponent(id)}`, undefined, undefined, 'DELETE');
      setRemovingId(null); setSelectedDeviceId(current => current === id ? null : current);
    }, 'Unable to remove the computer.');
  }

  async function start(view: View) {
    const device = view.devices.find(candidate => candidate.connected) ?? view.devices[0];
    if (!device || !view.offer) return;
    const snapshot = !!view.offer.worktree?.changes?.uncommitted || !!view.offer.worktree?.changes?.unpushed;
    await act(async () => {
      await request(`/api/local-review/worktrees/${encodeURIComponent(view.offer!.worktreeId)}/jobs`, {
        deviceId: device.id, offerId: view.offer!.id, ...(snapshot ? { source: 'snapshot' } : {}),
      });
      setNotice(snapshot ? 'The runner is preparing a frozen snapshot for your approval.' : 'The runner is inspecting the published revision.');
    }, 'Unable to start the local review.');
  }

  async function approveSource(view: View) {
    if (!view.job?.sourceDigest) return;
    await act(async () => {
      await request(`/api/local-review/jobs/${encodeURIComponent(view.job!.id)}/source/approve`, { digest: view.job!.sourceDigest });
      setNotice('These exact frozen files are approved for transfer. Keep the runner open.');
    }, 'Unable to approve the workspace transfer.');
  }

  async function approveAction(view: View) {
    const proposal = view.job?.guided?.proposal;
    const digest = view.job?.guided?.digest;
    if (!proposal || !digest) return;
    await act(async () => {
      await request(`/api/local-review/jobs/${encodeURIComponent(view.job!.id)}/actions/approve`, { digest, ...(proposal.installation ? { confirmation: 'install' } : {}) });
      setNotice('This exact action is approved. Its result appears here.');
    }, 'Unable to approve this action.', 'approving');
  }

  async function copy(command: string) {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 2_000);
    } catch { setError('Copy failed. Select the command and copy it yourself.'); }
  }

  useEffect(() => {
    const offer = view?.offer;
    if (!offer || offer.connectionOnly || offer.autonomy !== 'repository-user' || view?.job || pending || !view.devices.some(device => device.connected)) return;
    const key = `${offer.id}:new`;
    if (autoStarted.has(key)) return;
    autoStarted.add(key);
    void start(view);
  }, [view, pending]);

  // The approval control stays loading until the runner is really connected; the timer covers a runner that never shows up.
  useEffect(() => {
    if (!connecting) return;
    if (view?.devices.some(device => device.connected && !previousTunnels.current.has(device.tunnelId ?? device.id)) && !view.pendingPairing) {
      setConnecting(false); setPending(false); setPendingLabel(''); setChoosingComputer(false); setConnectUntil(null); setSelectedDeviceId(null);
      changeWorkRoot('');
      setNotice('This computer is connected for all your chats. Keep the runner terminal open.');
    }
  }, [view, connecting]);
  useEffect(() => {
    if (connectUntil === null || !Number.isFinite(connectUntil)) return;
    const timer = setTimeout(() => {
      setConnectUntil(null);
      setError('The connection command expired. Choose a computer again to get a fresh command.');
    }, Math.max(0, connectUntil - Date.now()));
    return () => clearTimeout(timer);
  }, [connectUntil]);
  useEffect(() => {
    if (!connecting) return;
    const timer = setTimeout(() => {
      setConnecting(false); setPending(false); setPendingLabel('');
      setError('The computer did not connect. Keep the runner terminal open, then allow this computer again.');
    }, 90_000);
    return () => clearTimeout(timer);
  }, [connecting]);

  // The person usually runs the launcher in a terminal; move them straight to the approval control instead of
  // leaving them to hunt for it at the bottom of the panel.
  const allowButton = useRef<HTMLButtonElement>(null);
  const pairingCode = view?.pendingPairing?.code ?? null;
  const focusedPairing = useRef<string | null>(null);
  useEffect(() => {
    if (!pairingCode || focusedPairing.current === pairingCode) return;
    focusedPairing.current = pairingCode;
    const button = allowButton.current;
    if (!button) return;
    button.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    button.focus({ preventScroll: true });
  }, [pairingCode]);

  const work = view?.offer ? localWork(view, pending || connecting) : null;
  const workKey = work ? JSON.stringify(work) : '';
  // Only after a load: a card moved into another turn remounts empty and must not clear the state it is moving for.
  const loaded = view !== null;
  useEffect(() => { if (mode === 'work' && loaded) onWork?.(workKey ? JSON.parse(workKey) as LocalWork : null); }, [mode, loaded, workKey, onWork]);

  if (!view) return mode === 'connection' ? <section className="local-review-card" aria-label="Local connection">{error ? <p className="error" role="alert">{error}</p> : <p className="muted" role="status">Loading your computers…</p>}</section> : null;
  if (mode === 'work' && !view.offer) return null;
  if (mode === 'work' && !work) return null;
  const { job, pendingPairing, devices, automationPaused, automationError } = view;
  const offer: NonNullable<View['offer']> = view.offer ?? { id: '', worktreeId: '', repository: '', branch: '', connectionOnly: true };
  const selectedDevice = devices.find(device => device.id === selectedDeviceId) ?? null;
  const connectedDevice = devices.find(device => device.connected) ?? null;
  const displayDevice = selectedDevice ?? (choosingComputer ? null : connectedDevice ?? devices[0] ?? null);
  const root = workRoot.trim() || displayDevice?.worktreesRoot || displayDevice?.capabilities.worktreesRoot || '~/Zorg';
  const launcher = view.launcher?.origin && view.launcher.offerId
    ? localLauncherCommands(view.launcher.origin, view.launcher.offerId, view.launcher.version, root, false, mode === 'connection' ? selectedDevice?.id : undefined)
    : view.launcher;
  const dirty = !!offer.worktree?.changes?.uncommitted || !!offer.worktree?.changes?.unpushed;
  const windows = /Windows/i.test(navigator.userAgent);
  // One command: the administrator session, which drops to the person's account for repository access.
  const baseCommand = launcher ? (windows ? launcher.windows : launcher.posixElevated ?? launcher.posix) : '';
  const command = baseCommand;
  const capabilities = pendingPairing?.capabilities ?? displayDevice?.capabilities;
  const elevatedSession = pendingPairing?.capabilities.elevated === true || connectedDevice?.capabilities.elevated === true;
  const live = job && !['stopped', 'failed'].includes(job.status) ? job : null;
  const content = <>
    {mode === 'connection' && <header>
      <Terminal size={16} aria-hidden="true" />
      <strong>Your computers</strong>
      <span className="muted">{offer.connectionOnly ? 'Shared across your chats' : offer.repository + ' · ' + offer.branch}</span>
    </header>}

    {mode === 'connection' && <p className="muted">{offer.connectionOnly
      ? devices.some(device => device.connected)
        ? 'Your computer is connected for all your chats in this organization. Ask in any chat to work locally; each review keeps its own repository and actions.'
        : 'Connect your computer once to use it across all your chats in this organization. Keep the runner terminal open; changing chats or finishing a review does not disconnect it.'
      : dirty
      ? 'Your unpublished changes transfer as a frozen snapshot you approve here. No commit or push happens.'
      : offer.autonomy === 'repository-user'
        ? 'A clean worktree is reviewed at its published commit. While this computer stays connected, project-local dependency, build and run actions may execute without another click.'
        : 'A clean worktree is reviewed at its published commit. Nothing runs without your approval.'}</p>}
    {mode === 'work' && displayDevice && <p className="form-note">Work folder: <code>{displayDevice.worktreesRoot ?? displayDevice.capabilities.worktreesRoot ?? 'not set'}</code>{capabilities?.docker.usable ? ' · Docker ready' : ''}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {notice && <p className="notice">{notice}</p>}
    {mode === 'connection' && devices.length > 0 && <section className="local-device-list" aria-label="Your computers">
      <ul>{devices.map(device => <li key={device.id} className={device.id === selectedDeviceId ? 'is-selected' : undefined}>
        <div className="local-device-header"><strong>{device.capabilities.platform} · {device.capabilities.arch}</strong>
          <span className={device.connected ? 'notice' : 'muted'} role="status">{device.connected ? 'Connected' : `Last connected ${device.lastConnectedAt ? new Date(device.lastConnectedAt).toLocaleString() : 'unknown'}`}</span></div>
        <p className="form-note">Work folder: <code>{device.worktreesRoot ?? device.capabilities.worktreesRoot ?? 'not set'}</code></p>
        <section className="local-diagnostics" aria-label={`Computer info (${device.capabilities.platform} · ${device.capabilities.arch})`}>
          <p>Computer info</p>
          <ul>
            <li>Platform: {device.capabilities.platform} · {device.capabilities.arch}</li>
            <li>Git: {device.capabilities.git.available ? 'available' : 'missing'} · GitHub CLI: {device.capabilities.githubCli.available ? device.capabilities.githubCli.authenticated === false ? 'installed, not signed in' : 'signed in' : 'missing'}</li>
            <li>Docker: {device.capabilities.docker.usable ? 'running' : device.capabilities.docker.available ? 'installed, not ready' : 'missing'}</li>
            <li>Device providers: {device.capabilities.deviceProviders?.length ? device.capabilities.deviceProviders.map(provider => `${provider.id} ${provider.available ? 'available' : 'missing'}`).join(' · ') : 'none declared'}</li>
          </ul>
        </section>
        <div className="form-actions">{device.connected
          ? <button type="button" className="ghost" disabled={pending} onClick={() => { void disconnectComputer(); }}>Disconnect</button>
          : <button type="button" disabled={pending} className={device.id === selectedDeviceId ? 'primary' : 'ghost'} aria-label={`Reconnect this computer (${device.capabilities.platform} · ${device.capabilities.arch})`} onClick={() => { void chooseComputer(device); }}>Reconnect</button>}
          {removingId === device.id
            ? <><span className="form-note">Remove this computer from the list?</span><button type="button" className="danger" disabled={pending} onClick={() => { void removeComputer(device.id); }}>Remove</button><button type="button" className="ghost" disabled={pending} onClick={() => setRemovingId(null)}>Cancel</button></>
            : <button type="button" className="ghost" disabled={pending} aria-label={`Remove this computer (${device.capabilities.platform} · ${device.capabilities.arch})`} onClick={() => setRemovingId(device.id)}>Remove</button>}</div>
      </li>)}</ul>
    </section>}
    {mode === 'connection' && <>
      {!devices.length && <p className="muted">No computers connected yet. Connect your first computer to use it in your chats.</p>}
      <button type="button" className="primary" disabled={pending} onClick={() => { void chooseComputer(); }}>{devices.length ? 'Connect another computer' : 'Connect my first computer'}</button>
    </>}
    {mode === 'work' && job?.guided?.analysis?.notes?.length && <section className="local-diagnostics" aria-label="Local stack diagnostics"><p>Stack diagnostics</p><ul>{job.guided.analysis.notes.slice(0, 10).map(note => <li key={note}>{note}</li>)}</ul></section>}
    {mode === 'work' && job?.status === 'failed' && job.failure && <p className="notice is-warning" role="alert">Inspection failed ({job.failure}). {failureHelp[job.failure] ?? 'Send the runner terminal output in this chat.'}</p>}
    {mode === 'work' && automationError && <p className="notice is-warning" role="alert">{automationError}</p>}
    {mode === 'work' && automationPaused && <p className="notice is-warning">Automatic follow-ups are paused for this session. Send a message to continue, or disconnect.</p>}
    {mode === 'work' && !!job?.activity?.length && <section aria-label="Local runner activity"><p>Activity</p><pre className="work-output">{job.activity.map(entry => `${new Date(entry.at).toLocaleTimeString()}  ${entry.text}`).join('\n')}</pre></section>}
    {mode === 'work' && job?.output && <section aria-label="Local process output"><p>Local command output</p><pre className="work-output" aria-label="Local command output">{job.output.text}</pre>{job.output.truncated && <p className="notice is-warning">Output truncated.</p>}
      <p className="form-note">Output may contain sensitive information and is sent to this server. Persistent processes keep their own continuously updated output below.</p></section>}
    {mode === 'work' && <LocalServices services={view.services ?? []} pending={pending} onStop={service => { void act(async () => {
      await request(`/api/local-review/services/${encodeURIComponent(service.id)}/stop`, { confirmation: 'stop' });
    }, 'Unable to stop this local service.'); }} />}
    {mode === 'connection' && launcherVisible && choosingComputer && <div className="local-review-card-step">
      <p><strong>{selectedDevice ? `Reconnect ${selectedDevice.capabilities.platform} · ${selectedDevice.capabilities.arch}` : 'New computer'}</strong></p>
      {connectedDevice && <p className="form-note">Connecting this computer will disconnect the current one. Your current connection stays active until the replacement connects.</p>}
      <p>Paste this command on the chosen computer and leave its terminal open:</p>
      <label className="form-note">Work folder<input aria-label="Work folder" placeholder={displayDevice?.worktreesRoot ?? '~/Zorg'} value={workRoot} onChange={event => changeWorkRoot(event.target.value)} /></label>
      <p className="form-note">Clones stay in <code>{`${root.replace(/\/+$/, '')}/<repo>`}</code>, with branches in <code>{'<repo>/.worktrees/<branch>'}</code>. The runner, portable tools, caches and temporary files are stored in <code>{'<Work folder>/.zorg-runner'}</code>. They stay in this folder after disconnecting. Existing sign-ins and Docker/system storage remain managed by those applications.</p>
      {command && connectUntil !== null
        ? <div className="device-code"><code className="device-code-value">{command}</code>
          <button type="button" className="ghost" onClick={() => void copy(command)}>
            {copied ? <><Check size={14} aria-hidden="true" /> Copied</> : <><Copy size={14} aria-hidden="true" /> Copy</>}
          </button></div>
        : pending ? <p role="status">Preparing the connection command…</p> : <p className="notice is-warning">Choose a computer again to prepare a fresh command, or use the development instructions if this server has no runner build.</p>}
      {!windows && launcher?.posixElevated && <p className="form-note">Administrator session: your terminal asks for the password once, and every action still waits for your click here.</p>}
      <p className="form-note">Approve the computer here in Local Connect; no pairing code needs to be typed or pasted.</p>
      <p className="form-note">The connection belongs to your user in this organization, independently of any chat or review. Use Disconnect here to close it for all your chats.</p>
      {connectUntil !== null && !pendingPairing && <p className="form-note" role="status">Waiting for your computer… Run the command, then approve the computer here.</p>}
    </div>}
    {mode === 'connection' && (choosingComputer || pendingPairing) && <button type="button" className="ghost" disabled={pending && !connecting} onClick={() => { void cancelConnection(); }}>Cancel connection</button>}
    {mode === 'connection' && choosingComputer && <details className="local-review-instructions">
      <summary>View instructions</summary>
      <p className="form-note">Needed on your computer before the command works. Nothing is installed for you.</p>
      <ul>
        <li>Node 24.11 or newer{capabilities ? '' : ' · not checked yet'} — macOS <code>brew install node@24</code> · Linux <code>nvm install 24</code> · Windows <code>winget install OpenJS.NodeJS.LTS</code></li>
        <li>Git{capabilities ? ` · ${capabilities.git.available ? 'detected' : 'not detected'}` : ''} — macOS <code>xcode-select --install</code> · Linux <code>sudo apt install git</code> · Windows <code>winget install Git.Git</code></li>
        <li>GitHub CLI signed in{capabilities ? ` · ${!capabilities.githubCli.available ? 'not installed' : capabilities.githubCli.authenticated === false ? 'installed but not signed in' : 'detected'}` : ''} — <code>gh auth login</code>; install with <code>brew install gh</code>, <code>sudo apt install gh</code> or <code>winget install GitHub.cli</code></li>
        <li>Docker (preferred for project commands){capabilities ? ` · ${capabilities.docker.usable ? 'running' : capabilities.docker.available ? 'installed but not ready' : 'not detected'}` : ''} — install Docker Desktop; without it, approved commands fall back to the host with a notice</li>
        {launcher && <li>Development fallback inside a Zorg checkout: <code>corepack enable</code> and the command below.</li>}
      </ul>
      <p>Checks: <code>node --version</code>, <code>git --version</code>, <code>gh auth status</code>, <code>docker info</code>. If one fails, install it, reopen the terminal and run the command again.</p>
      {launcher && connectUntil !== null && <>
        <p>Windows (PowerShell):</p>
        <div className="device-code"><code className="device-code-value">{launcher.windows}</code>
          <button type="button" className="ghost" onClick={() => void copy(launcher.windows)}>Copy</button></div>
        <p>macOS or Linux:</p>
        <div className="device-code"><code className="device-code-value">{launcher.posix}</code>
          <button type="button" className="ghost" onClick={() => void copy(launcher.posix)}>Copy</button></div>
        {launcher.posixElevated && <>
          <p>Administrator session. Your terminal asks for the password once, and the runner drops to your own account for repository access:</p>
          <div className="device-code"><code className="device-code-value">{launcher.posixElevated}</code>
            <button type="button" className="ghost" onClick={() => void copy(launcher.posixElevated!)}>Copy</button></div>
          <p className="form-note">In an administrator session every action waits for your click; nothing runs automatically.</p>
        </>}
        <p>Development checkout only:</p>
        <div className="device-code"><code className="device-code-value">{launcher.fallback}</code>
          <button type="button" className="ghost" onClick={() => void copy(launcher.fallback)}>Copy</button></div>
      </>}
      <p className="form-note">The command downloads a single file from this server over your own connection and needs no inbound port, tunnel or administrator password. It never installs system packages; each later action is proposed here and needs your approval.</p>
    </details>}
    {mode === 'connection' && pendingPairing && <div className="local-review-card-step">
      <p><MonitorSmartphone size={15} aria-hidden="true" /> A computer is asking to connect: {pendingPairing.capabilities.platform} · {pendingPairing.capabilities.arch}. Pairing code <code>{pendingPairing.code}</code>.</p>
      <p className="form-note">Only approve a runner you started. This computer will be available to all your chats in this organization. While connected, project-local dependency, build and run commands may execute without another click, and the agent may fix failures on its own; tool installations it proposes appear in the corresponding chat and stay installed after you confirm that action. In an administrator session every action waits for your click and runs with full system privileges. No automatic Git publication. Command output is sent to this server and the agent can read it. It may contain sensitive information; redaction is best effort and cannot guarantee removal of secrets. Host project code is not OS-sandboxed and may access files your account can read. Expires {new Date(pendingPairing.expiresAt).toLocaleTimeString()}.</p>
      <div className="form-actions"><button ref={allowButton} type="button" className="primary" disabled={pending} aria-busy={pendingLabel === 'authorizing' || undefined} onClick={() => void authorize(pendingPairing.code)}>{pendingLabel === 'authorizing' ? <><LoaderCircle className="spinner" size={14} aria-hidden="true" />{connecting ? 'Waiting for the computer…' : 'Allowing…'}</> : 'Allow and start local session'}</button></div>
    </div>}
    {mode === 'connection' && devices.length > 0 && elevatedSession && <p className="notice is-warning" role="status">Administrator session: actions you approve run with full system privileges. Nothing runs without your click.</p>}
    {mode === 'work' && live && <div className="local-review-card-step">
      {live.sourceKind === 'worktree-snapshot' && live.sourceDigest && live.status !== 'awaiting_source_approval' && <p className="form-note">Frozen snapshot <code>{live.sourceDigest.slice(0, 12)}</code> from commit <code>{live.commitSha.slice(0, 12)}</code>.</p>}
      {live.guided?.proposal && <section aria-label="Agent-guided action">
        <p>Command: <code>{[live.guided.proposal.executable, ...live.guided.proposal.args].join(' ')}</code></p>
        <p className="form-note">target {live.guided.proposal.target} · mode {live.guided.proposal.mode ?? 'command'} · privilege {live.guided.proposal.privilege} · network {live.guided.proposal.network}</p>
        <p className="form-note">{live.guided.state === 'awaiting_approval' ? 'Pending your approval in the chat.' : live.guided.state === 'result' ? 'Action reported. Persistent processes keep their own state and controls above.' : 'Executing the approved action; other local services keep running.'}</p>
      </section>}
      {!live.guided?.proposal && <p className="form-note">The agent analyzes this job and proposes one exact action; nothing runs before you approve it.</p>}
      {live.guided?.result && <p className={live.guided.result.outcome === 'completed' ? 'notice' : 'notice is-warning'}>{live.guided.result.summary}</p>}
    </div>}
  </>;
  // The decision lives in the conversation, under the agent's explanation, so a collapsed work block never hides it.
  const proposal = live?.guided?.state === 'awaiting_approval' ? live.guided.proposal : undefined;
  // The approval appears once, ready to use, when the agent has finished its turn; the work block already says it is waiting.
  const finishing = !approvalReady;
  const expired = !!proposal && Date.parse(proposal.expiresAt) <= Date.now();
  // Starting (or retrying) the review is a decision for the person, so it sits in the chat under the agent's message, not in the work log.
  const startControl = mode === 'work' && !finishing && devices.length > 0 && !pending && !connecting && (job ? ['failed', 'stopped'].includes(job.status) : offer.autonomy !== 'repository-user' || autoStarted.has(`${offer.id}:new`))
    ? <section className="local-approval" aria-label="Local review"><p><strong>{job?.refresh ? 'The code changed. Update the review with the latest changes?' : job ? 'The local review stopped.' : 'Ready to start the review on your computer.'}</strong></p>
      <div className="form-actions"><button type="button" className="primary" onClick={() => void start(view)}>{job?.refresh ? 'Update with latest changes' : job ? 'Retry local review' : 'Start local review'}</button></div></section> : null;
  const approval = mode !== 'work' || !live || finishing ? startControl
    : live.status === 'awaiting_source_approval' && live.sourceDigest && live.sourceFiles ? <section className="local-approval" aria-label="Approval needed">
      {live.sourceBase
        ? <p><strong>Approval needed:</strong> your computer gets the published commit <code>{live.sourceBase.slice(0, 12)}</code> from GitHub, and these changes from this worktree (<code>{live.sourceDigest.slice(0, 12)}</code>) are applied on top of it. Only these files are transferred.</p>
        : <p><strong>Approval needed:</strong> transfer this frozen snapshot <code>{live.sourceDigest.slice(0, 12)}</code> of commit <code>{live.commitSha.slice(0, 12)}</code> to your computer.</p>}
      <ul>{live.sourceFiles.slice(0, 40).map(file => <li key={file.path}><code>{file.path}</code> · {file.size} bytes</li>)}{live.sourceDeleted?.slice(0, 40).map(path => <li key={`removed:${path}`}><code>{path}</code> · removed</li>)}</ul>
      {live.sourceFiles.length > 40 && <p className="form-note">and {live.sourceFiles.length - 40} more files</p>}
      <p className="notice is-warning">Filenames cannot prove the absence of secrets. Transfer only files you intend to review on that computer.</p>
      <div className="form-actions"><button type="button" className="primary" disabled={pending} onClick={() => void approveSource(view)}>Approve transferring these files</button></div>
    </section>
    : proposal ? <section className="local-approval" aria-label="Approval needed">
      <p><strong>Approval needed</strong> to run on your computer:</p>
      <pre className="work-output">{[proposal.executable, ...proposal.args].join(' ')}</pre>
      <p className="form-note">In <code>{proposal.cwd}</code> · {proposal.target === 'container' ? 'in a Docker container' : proposal.target === 'device' ? 'on an emulator or device' : 'directly on your computer'} · network {proposal.network} · privilege {proposal.privilege}</p>
      <p>Effects: {proposal.effects.join('; ')}</p>
      {proposal.installation && <p>Installs {proposal.source} {proposal.version}. It persists on this computer after the review.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {expired && <p className="notice is-warning">This proposal expired before it was approved. Ask the agent in the chat to propose it again.</p>}
      {!expired && <div className="form-actions"><button type="button" className="primary" disabled={pending} aria-busy={pendingLabel === 'approving' || undefined} onClick={() => void approveAction(view)}>{pendingLabel === 'approving' ? <><LoaderCircle className="spinner" size={14} aria-hidden="true" />Approving…</> : proposal.installation ? 'Install and continue' : proposal.privilege === 'elevated' ? 'Run as administrator' : 'Approve this action'}</button></div>}
    </section> : null;
  if (mode === 'work') return <section className="local-turn" aria-label="Local work">{content}{approval && (approvalTarget ? createPortal(approval, approvalTarget) : approval)}</section>;
  return <section className="local-review-card" aria-label="Local review">{content}</section>;
}

/** The step the agent's work block shows for the runner, from the job the card is showing. */
function localWork(view: View, busy: boolean): LocalWork | null {
  const { offer, job, devices } = view;
  const services = (view.services ?? []).filter(activeLocalService);
  if (!offer || (offer.connectionOnly && !job)) return null;
  const online = devices.some(device => device.connected);
  const live = job && !['stopped', 'failed'].includes(job.status) ? job : null;
  const proposal = live?.guided?.proposal;
  const state = live?.guided?.state ?? '';
  const command = proposal ? [proposal.executable, ...proposal.args].join(' ') : '';
  const shown = command.length > 120 ? `${command.slice(0, 117)}…` : command;
  const where = proposal?.target === 'container' ? 'in a container' : proposal?.target === 'device' ? 'on a device' : 'on your computer';
  const detail = job?.activity?.at(-1)?.text;
  const waiting = !!live && (live.status === 'awaiting_source_approval' || live.status === 'awaiting_approval' || state === 'awaiting_approval');
  const base = { waiting, attention: false, ...(detail ? { detail } : {}), ...(state ? { guided: state } : {}) };
  if (job?.status === 'stop_requested' || services.some(service => service.status === 'stop_requested')) return { ...base, waiting: false, active: online, attention: !online, step: online ? 'Stopping local actions and services…' : 'Local stop requested; runner offline, shutdown unconfirmed' };
  if (job?.status === 'stopped' && !services.length) return { ...base, waiting: false, active: false, step: 'Local work stopped' };
  if (job?.status === 'failed') return { ...base, active: false, attention: true, step: `Local inspection failed${job.failure ? ` (${job.failure})` : ''}` };
  if (view.automationError) return { ...base, active: false, attention: true, step: view.automationError };
  if (!devices.length) return services.length ? { ...base, active: false, attention: true, step: 'Local processes: runner offline, state unconfirmed' } : busy ? { ...base, active: true, step: 'Waiting for your computer to connect' } : null;
  if (!online && live) return { ...base, active: false, attention: true, step: 'Your computer is offline: start the runner again to continue' };
  if (waiting) return { ...base, active: true, step: live!.status === 'awaiting_source_approval' ? 'Pending your approval in the chat to transfer the files' : `Pending your approval in the chat: ${shown}` };
  if (state === 'running' || state === 'approved') return { ...base, active: true, step: `Running ${where}: ${shown}` };
  if (state === 'awaiting_proposal') return { ...base, active: true, step: 'Preparing the next local action' };
  if (live && (state === 'awaiting_analysis' || ['queued', 'inspecting', 'installing', 'starting'].includes(live.status))) return { ...base, active: true, step: 'Local runner: inspecting the repository' };
  if (busy) return { ...base, active: true, step: 'Starting the local review' };
  if (services.length) return { ...base, active: online, attention: !online, step: online ? `${services.length} local process${services.length === 1 ? '' : 'es'} active` : 'Local processes: runner offline, state unconfirmed' };
  const result = job?.guided?.result;
  if (result) return { ...base, active: false, step: `Local result: ${result.summary}` };
  return job ? { ...base, active: false, step: `Local job ${job.status.replace(/_/g, ' ')}` } : { ...base, active: false, step: 'Local review ready on your computer' };
}
