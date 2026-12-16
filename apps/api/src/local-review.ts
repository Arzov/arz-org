import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { stripVTControlCharacters } from 'node:util';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { isLoopbackPreviewUrl, localRunnerCapabilitiesSchema, localReviewFailureSchema, validateLocalReviewPlan, type LocalReviewPlan } from '../../../packages/domain/src/local-review.ts';
import { TaskError, type TaskActor } from '../../../packages/domain/src/tasks.ts';
import { LocalValidationError } from '../../../packages/domain/src/local-validation.ts';
import { createGuidedActions } from './local-guided-actions.ts';
import { parseActionProposal } from '../../../packages/domain/src/local-action-proposal.ts';
import type { openPersistence } from '../../../packages/persistence/src/index.ts';
import type { LocalValidationActions } from './local-validation.ts';
import type { WorktreeActions } from './worktrees.ts';
import { launcherFor, requestOrigin, runnerBundle } from './launcher.ts';
import { redactOutput } from '../../../packages/domain/src/redaction.ts';
import { activeLocalService, type LocalService } from '../../../packages/domain/src/local-services.ts';
import { localFileActionPaths } from '../../../packages/domain/src/local-file-actions.ts';

type Persistence = Awaited<ReturnType<typeof openPersistence>>;

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const codeLifetimeMs = 5 * 60_000;
/** How long a selected computer's command may start a pairing. */
const connectWindowMs = 10 * 60_000;
const tokenLifetimeMs = 12 * 60 * 60_000;
const onlineLifetimeMs = 30_000;

export class LocalReviewError extends Error {
  constructor(readonly statusCode: 400 | 401 | 403 | 404 | 409 | 410 | 503, message: string) { super(message); }
}

interface Pairing { actorId: string; organizationId: string; expiresAt: Date }
interface Device { id: string; profileId?: string; actorId: string; organizationId: string; autonomy?: 'repository-user'; tokenHash: string; capabilities: z.infer<typeof localRunnerCapabilitiesSchema>; expiresAt: Date; lastSeenAt: Date; revoked: boolean }
/** A review offered inside one chat thread: the person sees a button instead of a navigation instruction. */
interface Offer { id: string; sessionId?: string; worktreeId: string; repository: string; branch: string; actorId: string; organizationId: string; createdAt: Date; autonomy?: 'repository-user'; connectionOnly?: boolean; connectBy?: Date }
/** Pairing started by the runner itself, so no code is transcribed. The secret never leaves the runner. */
interface PendingPairing { code: string; secretHash: string; offerId: string; capabilities: z.infer<typeof localRunnerCapabilitiesSchema>; deviceId?: string; actorId?: string; organizationId?: string; authorized: boolean; expiresAt: Date }
type JobStatus = 'awaiting_source_approval' | 'queued' | 'inspecting' | 'plan_ready' | 'installing' | 'awaiting_start' | 'starting' | 'ready' | 'failed' | 'stop_requested' | 'stopped';
type Snapshot = Awaited<ReturnType<WorktreeActions['capture']>>['snapshot'];
interface LocalReviewJob {
  id: string; taskId?: string; revisionId?: string; worktreeId?: string; offerId?: string; sessionId?: string; repository: string; branch: string; commitSha: string;
  sourceKind?: 'published-commit' | 'worktree-snapshot'; sourceDigest?: string; snapshot?: Snapshot;
  mode?: 'guided'; autonomy?: 'repository-user'; refresh?: boolean; preserveServices?: boolean;
  actorId: string; organizationId: string; deviceId: string; status: JobStatus; createdAt: Date; updatedAt: Date;
  plan?: LocalReviewPlan; planHash?: string; previewUrl?: string; failure?: z.infer<typeof localReviewFailureSchema>;
}
const jobDto = (job: LocalReviewJob) => ({
  id: job.id, ...(job.taskId ? { taskId: job.taskId, revisionId: job.revisionId } : {}),
  ...(job.offerId ? { offerId: job.offerId } : {}),
  ...(job.worktreeId ? { worktreeId: job.worktreeId, sourceKind: job.sourceKind,
    ...(job.snapshot ? { sourceDigest: job.sourceDigest, sourceFiles: job.snapshot.files.map(({ path, size, sha256, mode }) => ({ path, size, sha256, mode })), ...job.snapshot.base ? { sourceBase: job.snapshot.base, sourceDeleted: job.snapshot.deleted ?? [] } : {} } : {}) } : {}), repository: job.repository, branch: job.branch,
  commitSha: job.commitSha, status: job.status, createdAt: job.createdAt.toISOString(), updatedAt: job.updatedAt.toISOString(),
  ...(job.plan ? { plan: job.plan, planHash: job.planHash } : {}), ...(job.previewUrl ? { previewUrl: job.previewUrl } : {}), ...(job.failure ? { failure: job.failure } : {}),
  ...(job.mode ? { mode: job.mode } : {}), ...(job.autonomy ? { autonomy: job.autonomy } : {}), ...(job.refresh ? { refresh: true } : {}),
});
const runnerJob = (job: LocalReviewJob, action: 'inspect' | 'install' | 'start' | 'stop' | 'stop-service' | 'execute') => ({
  id: job.id, action, ...(job.taskId ? { taskId: job.taskId, revisionId: job.revisionId } : {}),
  ...(job.offerId ? { offerId: job.offerId } : {}),
  ...(job.worktreeId ? { worktreeId: job.worktreeId, sourceKind: job.sourceKind, ...(job.sourceDigest ? { sourceDigest: job.sourceDigest } : {}) } : {}), repository: job.repository, branch: job.branch, commitSha: job.commitSha,
  ...(job.plan ? { plan: job.plan, planHash: job.planHash } : {}), ...(job.mode ? { mode: job.mode } : {}),
  ...(action === 'stop' && job.preserveServices ? { preserveServices: true } : {}),
});

/** Pairings, bearer tokens, devices and jobs are process-local; restart invalidates them and requires a fresh pairing. */
export type LocalEventKind = 'analysis' | 'result' | 'connected';
/** Automatic follow-ups in a row without a completed action before the agent is asked to report and stop. */
const AUTO_FOLLOW_UPS = 12;

export function createLocalReviewRuntime(options: {
  persistence: Persistence;
  localValidation: LocalValidationActions;
  /** Session ownership for chat-scoped offers; absent only where chat is unavailable. */
  chat?: Pick<Persistence['chat'], 'thread'>;
  worktrees?: Pick<WorktreeActions, 'mine' | 'capture'>;
  resolveBranch?: (actor: TaskActor, repository: string, branch: string) => Promise<string>;
  assertRepositoryAccess?: (actor: TaskActor, repository: string) => Promise<void>;
  /** Remembers the computers a person connected, so they can pick one again. */
  localDevices?: Persistence['localDevices'];
  now: () => Date;
  resolveActor: (actor: { id: string; organizationId: string }) => Promise<TaskActor | undefined>;
  onLocalEvent?: (event: { actor: TaskActor; sessionId: string; jobId: string; kind: LocalEventKind; eventRef: string; summary: string }) => Promise<void>;
  onDisconnect?: (sessionId: string) => void;
}) {
  const pairings = new Map<string, Pairing>();
  const devices = new Map<string, Device>();
  const tokens = new Map<string, string>();
  const connectionVersions = new Map<string, number>();
  const pausedSessions = new Set<string>();
  const sessionVersions = new Map<string, number>();
  const jobs = new Map<string, LocalReviewJob>();
  const outputs = new Map<string, { text: string; truncated: boolean }>();
  const services = new Map<string, LocalService & { deviceId: string; digest: string }>();
  const sessionOf = (job: LocalReviewJob) => job.sessionId ?? (job.offerId ? offers.get(job.offerId)?.sessionId : undefined);
  const serviceView = ({ deviceId, digest: _digest, ...service }: LocalService & { deviceId: string; digest: string }): LocalService => {
    const device = devices.get(deviceId);
    return { ...service, connected: !!device && !device.revoked && device.expiresAt > options.now() && options.now().getTime() - device.lastSeenAt.getTime() <= onlineLifetimeMs };
  };
  const servicesFor = (actor: TaskActor, sessionId?: string) => [...services.values()].filter(service => {
    const job = jobs.get(service.jobId);
    return job?.actorId === actor.id && job.organizationId === actor.organizationId && (!sessionId || sessionOf(job) === sessionId);
  }).sort((a, b) => Number(activeLocalService(b)) - Number(activeLocalService(a)) || b.startedAt.localeCompare(a.startedAt)).slice(0, 64).map(serviceView);
  function requestServiceStops(job: LocalReviewJob, preserve = false) {
    for (const service of services.values()) if (service.jobId === job.id && activeLocalService(service)) {
      if (preserve) service.previousSource = true;
      else service.status = 'stop_requested';
    }
  }
  /** A short, bounded timeline per job (runner steps and server transitions) so the card shows what is happening now. */
  const activity = new Map<string, Array<{ at: string; text: string }>>();
  const cleanText = (value: string) => stripVTControlCharacters(value).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '');
  function record(id: string, text: string) {
    const entries = activity.get(id) ?? [];
    entries.push({ at: options.now().toISOString(), text: cleanText(text).slice(0, 300) });
    if (!activity.has(id) && activity.size >= 64) activity.delete(activity.keys().next().value!);
    activity.set(id, entries.slice(-40));
  }
  const offers = new Map<string, Offer>();
  const pendingPairings = new Map<string, PendingPairing>();
  const guided = createGuidedActions(options.now);
  const sentEvents = new Set<string>();
  const eventCounts = new Map<string, number>();
  const eventFailures = new Map<string, string>();
  /** Chats whose agent asked the person to connect a computer, by person, so the agent resumes once it connects. */
  const connectionRequests = new Map<string, Map<string, number>>();
  const personKey = (actor: { id: string; organizationId: string }) => `${actor.organizationId}:${actor.id}`;
  const sessionKey = (actor: { id: string; organizationId: string }, id: string) => `${personKey(actor)}:${id}`;
  function assertSessionActive(actor: TaskActor, id?: string) {
    if (id && pausedSessions.has(sessionKey(actor, id))) throw new LocalReviewError(409, 'Local work was stopped. Send a new message to continue.');
  }
  function sessionGuard(actor: TaskActor, id?: string) {
    assertSessionActive(actor, id);
    const version = id ? sessionVersions.get(sessionKey(actor, id)) ?? 0 : 0;
    return () => {
      assertSessionActive(actor, id);
      if (id && (sessionVersions.get(sessionKey(actor, id)) ?? 0) !== version) throw new LocalReviewError(409, 'Local work was stopped while the action was being prepared.');
    };
  }

  function deliver(actor: TaskActor, offer: Offer | undefined, event: { sessionId: string; jobId: string; kind: LocalEventKind; eventRef: string; summary: string }) {
    const key = sessionKey(actor, event.sessionId);
    const version = sessionVersions.get(key) ?? 0;
    void (async () => {
      for (let attempt = 0; attempt < 3 && (!offer || offers.get(offer.id) === offer); attempt++) {
        if (pausedSessions.has(key) || (sessionVersions.get(key) ?? 0) !== version) return;
        try {
          await options.onLocalEvent!({ actor, ...event, summary: event.summary.slice(0, 600) });
          if (offer) eventFailures.delete(offer.id);
          return;
        } catch {
          if (attempt < 2) await new Promise<void>(resolve => setTimeout(resolve, 1000));
        }
      }
      if (offer) eventFailures.set(offer.id, 'The agent did not resume automatically. Send a message in this chat to continue.');
    })();
  }

  function notifyLocalEvent(actor: TaskActor, job: LocalReviewJob, kind: 'analysis' | 'result', summary: string, digest?: string, completed = false) {
    if (!job.autonomy || !job.offerId || !options.onLocalEvent) return;
    const offer = offers.get(job.offerId);
    if (!offer || offer.actorId !== job.actorId || offer.organizationId !== job.organizationId || offer.autonomy !== job.autonomy) return;
    const eventRef = `${job.id}:${kind}${digest ? `:${digest.slice(0, 12)}` : ''}`;
    // A completed action is progress: only follow-ups in a row without one count toward the limit.
    if (completed) eventCounts.set(offer.id, 0);
    const count = eventCounts.get(offer.id) ?? 0;
    if (sentEvents.has(eventRef) || count > AUTO_FOLLOW_UPS) return;
    sentEvents.add(eventRef);
    eventCounts.set(offer.id, count + 1);
    // The last automatic follow-up tells the agent to report in the chat instead of pausing silently.
    const text = count === AUTO_FOLLOW_UPS
      ? `${summary.slice(0, 300)} Automatic follow-ups reached their limit of ${AUTO_FOLLOW_UPS} actions in a row without a completed one. Do not propose another action now: tell the person what was tried, what is still failing and what you suggest; they reply to continue.`
      : summary;
    deliver(actor, offer, { sessionId: offer.sessionId!, jobId: job.id, kind, eventRef, summary: text });
  }

  /** A computer connected for a person whose chat asked for it: the agent continues there without a new message. */
  function notifyConnected(actor: TaskActor, deviceId: string) {
    const requests = connectionRequests.get(personKey(actor));
    if (!requests || !options.onLocalEvent) return;
    connectionRequests.delete(personKey(actor));
    for (const sessionId of requests.keys()) deliver(actor, undefined, { sessionId, jobId: '', kind: 'connected', eventRef: `connected:${deviceId}:${sessionId}`,
      summary: 'The person connected their computer through the local runner. Continue the local work they asked for: offer the local review of the worktree if it is not offered yet, then work through the guided job.' });
  }

  function deviceFor(token: string | undefined): Device | undefined {
    if (!token) return undefined;
    const id = tokens.get(hash(token));
    return id ? devices.get(id) : undefined;
  }
  async function actorFor(token: string | undefined): Promise<{ actor: TaskActor; device: Device } | undefined> {
    const device = deviceFor(token);
    if (!device || device.revoked) return undefined;
    if (device.expiresAt <= options.now()) { revokeDevice(device); return undefined; }
    const actor = await options.resolveActor({ id: device.actorId, organizationId: device.organizationId }).catch(() => undefined);
    if (device.revoked || device.expiresAt <= options.now() || deviceFor(token) !== device) return undefined;
    if (!actor || actor.organizationId !== device.organizationId) {
      revokeDevice(device);
      return undefined;
    }
    device.lastSeenAt = options.now();
    return { actor, device };
  }
  /** The connection is only a tunnel: its device keeps no services, output or activity after it goes away. */
  function revokeDevice(device: Device) {
    device.revoked = true;
    tokens.delete(device.tokenHash);
    for (const [id, service] of services) if (service.deviceId === device.id) services.delete(id);
    for (const job of jobs.values()) if (job.deviceId === device.id) {
      outputs.delete(job.id);
      activity.delete(job.id);
      if (!['failed', 'stopped'].includes(job.status)) {
        job.status = job.status === 'queued' || job.status === 'awaiting_source_approval' || job.status === 'plan_ready' || job.status === 'awaiting_start' ? 'stopped' : 'stop_requested';
        job.updatedAt = options.now();
        job.snapshot = undefined;
        if (job.mode) guided.stop({ id: job.actorId, organizationId: job.organizationId }, job.id);
      }
    }
  }
  function retireOffer(offer: Offer, preserveServices = false) {
    for (const job of jobs.values()) if (job.offerId === offer.id) {
      outputs.delete(job.id);
      activity.delete(job.id);
    }
    for (const [key, pending] of pendingPairings) if (pending.offerId === offer.id) pendingPairings.delete(key);
    for (const job of jobs.values()) if (job.offerId === offer.id && !['failed', 'stopped'].includes(job.status)) {
      job.preserveServices = preserveServices;
      requestServiceStops(job, preserveServices);
      job.status = 'stop_requested'; job.updatedAt = options.now(); job.snapshot = undefined;
      if (job.mode) guided.stop({ id: job.actorId, organizationId: job.organizationId }, job.id);
    }
    offers.delete(offer.id);
  }
  /** Creates the paired device for an authorized actor; the token is returned once and only its hash is kept. */
  async function issueDevice(actor: TaskActor, capabilities: z.infer<typeof localRunnerCapabilitiesSchema>, offerId?: string, deviceId?: string) {
    // The computer belongs to the person in this organization, independently of any chat or review.
    // Re-pairing replaces their previous runner so jobs never target an abandoned device.
    const key = personKey(actor);
    const version = (connectionVersions.get(key) ?? 0) + 1;
    connectionVersions.set(key, version);
    const offer = offerId ? ownedOffer(actor, offerId) : undefined;
    const checkSession = sessionGuard(actor, offer?.sessionId);
    const now = options.now();
    const remembered = options.localDevices ? await options.localDevices.register({ organizationId: actor.organizationId, userId: actor.id, ...(deviceId ? { id: deviceId } : {}), capabilities, now }) : undefined;
    checkSession();
    if (connectionVersions.get(key) !== version || offer && offers.get(offer.id) !== offer) throw new LocalReviewError(401, 'Pairing authorization expired');
    for (const previous of devices.values()) {
      if (previous.actorId === actor.id && previous.organizationId === actor.organizationId && !previous.revoked) revokeDevice(previous);
    }
    // A remembered profile is not a live execution identity: old jobs must never resume on a new tunnel.
    const id = randomUUID();
    const token = randomBytes(32).toString('base64url');
    const tokenHash = hash(token);
    const autonomy = offerId ? offers.get(offerId)?.autonomy : undefined;
    devices.set(id, { id, profileId: remembered?.id, actorId: actor.id, organizationId: actor.organizationId, autonomy, tokenHash, capabilities, expiresAt: new Date(now.getTime() + tokenLifetimeMs), lastSeenAt: now, revoked: false });
    if (![...offers.values()].some(offer => offer.connectionOnly && offer.actorId === actor.id && offer.organizationId === actor.organizationId)) {
      const connection: Offer = { id: randomUUID(), worktreeId: '', repository: '', branch: '', actorId: actor.id, organizationId: actor.organizationId, createdAt: now, connectionOnly: true };
      offers.set(connection.id, connection);
    }
    for (const offer of offers.values()) if (offer.actorId === actor.id && offer.organizationId === actor.organizationId) offer.autonomy = autonomy;
    tokens.set(tokenHash, id);
    // Paired: the command's connection window has served its purpose.
    if (offerId) { const offer = offers.get(offerId); if (offer) delete offer.connectBy; }
    notifyConnected(actor, id);
    return { device: { id, ...(remembered ? { profileId: remembered.id } : {}) }, token };
  }
  function ownedOffer(actor: TaskActor, id: string): Offer {
    const offer = offers.get(id);
    if (!offer || offer.actorId !== actor.id || offer.organizationId !== actor.organizationId) throw new LocalReviewError(404, 'Local review offer not found');
    return offer;
  }
  const devicesFor = async (actor: TaskActor) => [...devices.values()]
    .filter(device => device.actorId === actor.id && device.organizationId === actor.organizationId && !device.revoked && device.expiresAt > options.now())
    .map(device => ({ id: device.id, capabilities: device.capabilities, connected: options.now().getTime() - device.lastSeenAt.getTime() <= onlineLifetimeMs }));
  /** The connection panel lists remembered computers, with live status from the in-memory tunnel. */
  const knownDevicesFor = async (actor: TaskActor) => {
    const active = await devicesFor(actor);
    const remembered = options.localDevices ? await options.localDevices.list(actor.organizationId, actor.id) : [];
    const activeById = new Map(active.map(device => [devices.get(device.id)?.profileId ?? device.id, device]));
    const listed = remembered.map(device => ({
      id: device.id,
      capabilities: device.capabilities,
      worktreesRoot: device.worktreesRoot ?? device.capabilities.worktreesRoot,
      lastConnectedAt: device.lastConnectedAt,
      connected: activeById.get(device.id)?.connected ?? false,
      tunnelId: activeById.get(device.id)?.id,
    }));
    const seen = new Set(listed.map(device => device.id));
    for (const device of active) {
      const id = devices.get(device.id)?.profileId ?? device.id;
      if (!seen.has(id)) listed.push({ ...device, id, tunnelId: device.id, worktreesRoot: device.capabilities.worktreesRoot, lastConnectedAt: options.now().toISOString() });
    }
    return listed.sort((left, right) => Number(right.connected) - Number(left.connected) || right.lastConnectedAt.localeCompare(left.lastConnectedAt));
  };
  const awaitingApproval = (actor: TaskActor, id: string) => { try { return guided.get(actor, id).state === 'awaiting_approval'; } catch { return false; } };
  /** The card shows the job that needs the person first (an approval), then one still working, then the newest. */
  function visibleJob(actor: TaskActor, offerId: string): LocalReviewJob | undefined {
    const rank = (job: LocalReviewJob) => job.status === 'awaiting_source_approval' || (job.mode && awaitingApproval(actor, job.id)) ? 0
      : ['failed', 'stopped'].includes(job.status) ? 2 : 1;
    return [...jobs.values()].filter(entry => entry.offerId === offerId && entry.actorId === actor.id && entry.organizationId === actor.organizationId)
      .sort((left, right) => rank(left) - rank(right) || right.createdAt.getTime() - left.createdAt.getTime())[0];
  }
  const jobView = (actor: TaskActor, job: LocalReviewJob) => ({ ...jobDto(job), ...(job.mode ? { guided: guided.get(actor, job.id) } : {}), activity: activity.get(job.id) ?? [], services: [...services.values()].filter(service => service.jobId === job.id).map(serviceView) });
  function ownedJob(actor: TaskActor, id: string): LocalReviewJob {
    const job = jobs.get(id);
    if (!job || job.actorId !== actor.id || job.organizationId !== actor.organizationId) throw new LocalReviewError(404, 'Local review job not found');
    return job;
  }
  function ownedRunnerJob(device: Device, id: string): LocalReviewJob {
    const job = jobs.get(id);
    if (!job || job.deviceId !== device.id || job.actorId !== device.actorId || job.organizationId !== device.organizationId) throw new LocalReviewError(404, 'Local review job not found');
    return job;
  }

  const starting = new Map<string, Promise<ReturnType<typeof jobDto>>>();
  async function startWorktreeJob(actor: TaskActor, worktreeId: string, deviceId: string, source: 'published' | 'snapshot' = 'published', offerId?: string) {
    const checkSession = sessionGuard(actor, offerId ? ownedOffer(actor, offerId).sessionId : undefined);
    const device = devices.get(deviceId);
    if (!device || device.actorId !== actor.id || device.organizationId !== actor.organizationId || device.revoked || device.expiresAt <= options.now()) throw new LocalReviewError(404, 'Local computer not found');
    if (!options.worktrees || !options.resolveBranch) throw new LocalReviewError(503, 'Repository workspaces are unavailable');
    const worktree = (await options.worktrees.mine(actor)).find(entry => entry.id === worktreeId);
    checkSession();
    if (!worktree) throw new LocalReviewError(404, 'Owned worktree not found');
    let autonomy: 'repository-user' | undefined;
    let sessionId: string | undefined;
    if (offerId) {
      const offer = ownedOffer(actor, offerId);
      if (offer.worktreeId !== worktreeId || offer.repository !== worktree.repository || offer.branch !== worktree.branch) throw new LocalReviewError(409, 'The offer belongs to another worktree or branch');
      autonomy = device.autonomy;
      sessionId = offer.sessionId;
      // Starting twice from the same chat (two cards, a retry click) must not hide the active job behind an empty duplicate.
      const active = [...jobs.values()].find(job => job.offerId === offer.id && job.deviceId === deviceId && !['failed', 'stopped', 'stop_requested'].includes(job.status));
      if (active) return jobDto(active);
    }
    if (!worktree.changes?.headSha) throw new LocalReviewError(503, 'Worktree source cannot be verified');
    const expected = worktree.changes.headSha;
    if (!/^[a-f0-9]{40}$/i.test(expected)) throw new LocalReviewError(409, 'Worktree has no complete Git commit');
    if (source === 'snapshot') {
      if ([...jobs.values()].filter(job => job.actorId === actor.id && job.organizationId === actor.organizationId && job.snapshot && !['stopped', 'failed'].includes(job.status)).length >= 2) throw new LocalReviewError(409, 'Stop an existing workspace snapshot review before starting another');
      if (!options.assertRepositoryAccess) throw new LocalReviewError(503, 'GitHub repository access cannot be verified');
      await options.assertRepositoryAccess(actor, worktree.repository);
      let frozen: Awaited<ReturnType<WorktreeActions['capture']>>;
      try { frozen = await options.worktrees.capture(actor, worktreeId); }
      catch { throw new LocalReviewError(409, 'Worktree snapshot contains unsupported, sensitive or changing files'); }
      checkSession();
      if (frozen.repository !== worktree.repository || frozen.branch !== worktree.branch || frozen.headSha.toLowerCase() !== expected.toLowerCase()) throw new LocalReviewError(409, 'Worktree changed during snapshot capture');
      const now = options.now();
      const job: LocalReviewJob = { id: randomUUID(), worktreeId, sessionId, ...(offerId ? { offerId } : {}), repository: worktree.repository, branch: worktree.branch, commitSha: expected,
        sourceKind: 'worktree-snapshot', sourceDigest: frozen.snapshot.digest, snapshot: frozen.snapshot,
        actorId: actor.id, organizationId: actor.organizationId, deviceId, mode: 'guided', ...(autonomy ? { autonomy } : {}), status: 'awaiting_source_approval', createdAt: now, updatedAt: now };
      jobs.set(job.id, job);
      guided.register({ ...job, platform: device.capabilities.platform, elevated: device.capabilities.elevated === true });
      const expiry = setTimeout(() => {
        const active = jobs.get(job.id);
        if (!active?.snapshot) return;
         active.snapshot = undefined;
        outputs.delete(active.id);
        if (!['failed', 'stopped'].includes(active.status)) {
          active.status = active.status === 'awaiting_source_approval' || active.status === 'queued' ? 'stopped' : 'stop_requested';
          guided.stop({ id: active.actorId, organizationId: active.organizationId }, active.id);
        }
      }, tokenLifetimeMs);
      expiry.unref();
      return jobDto(job);
    }
    if (worktree.changes.uncommitted || worktree.changes.unpushed) throw new LocalReviewError(409, 'This worktree contains unpublished changes; choose an explicitly approved snapshot instead of silently testing older code');
    let published: string;
    try { published = await options.resolveBranch(actor, worktree.repository, worktree.branch); }
    catch (error) {
      if (error instanceof LocalReviewError) throw error;
      throw new LocalReviewError(503, 'Published branch could not be verified');
    }
    if (!/^[a-f0-9]{40}$/i.test(published) || published.toLowerCase() !== expected.toLowerCase()) throw new LocalReviewError(409, 'Worktree HEAD differs from the published branch; publish or reconcile it before local testing');
    checkSession();
    const now = options.now();
    const job: LocalReviewJob = { id: randomUUID(), worktreeId, sessionId, ...(offerId ? { offerId } : {}), sourceKind: 'published-commit', repository: worktree.repository, branch: worktree.branch, commitSha: published,
      actorId: actor.id, organizationId: actor.organizationId, deviceId, mode: 'guided', ...(autonomy ? { autonomy } : {}), status: 'queued', createdAt: now, updatedAt: now };
    jobs.set(job.id, job);
    guided.register({ ...job, sourceKind: 'published-commit', platform: device.capabilities.platform, elevated: device.capabilities.elevated === true });
    record(job.id, `Queued ${job.repository}@${job.commitSha.slice(0, 8)}; waiting for the runner.`);
    return jobDto(job);
  }

  return {
    createPairing(actor: TaskActor) {
      const code = randomBytes(32).toString('base64url');
      const expiresAt = new Date(options.now().getTime() + codeLifetimeMs);
      pairings.set(hash(code), { actorId: actor.id, organizationId: actor.organizationId, expiresAt });
      return { code, expiresAt: expiresAt.toISOString() };
    },
    async claim(code: string, rawCapabilities: unknown, secret?: string) {
      const key = hash(code);
      const pending = pendingPairings.get(key);
      if (pending) {
        // Runner-initiated pairing: the code links the browser approval, the secret proves the same runner claims it.
        if (pending.expiresAt <= options.now()) { pendingPairings.delete(key); throw new LocalReviewError(401, 'Pairing code is invalid or expired'); }
        const capabilities = localRunnerCapabilitiesSchema.safeParse(rawCapabilities);
        if (!capabilities.success) throw new LocalReviewError(400, 'Invalid local computer capabilities');
        if (!secret || !timingSafeEqual(Buffer.from(hash(secret)), Buffer.from(pending.secretHash))) throw new LocalReviewError(401, 'Pairing secret is invalid');
        if (!pending.authorized || !pending.actorId || !pending.organizationId) throw new LocalReviewError(409, 'Approve this computer in the app first');
        // Consume before awaiting membership so concurrent claims cannot both succeed.
        pendingPairings.delete(key);
        const current = await options.resolveActor({ id: pending.actorId, organizationId: pending.organizationId }).catch(() => undefined);
        if (!current || current.organizationId !== pending.organizationId) throw new LocalReviewError(401, 'Pairing authorization expired');
        const offer = offers.get(pending.offerId);
        if (!offer || offer.actorId !== current.id || offer.organizationId !== current.organizationId) throw new LocalReviewError(401, 'Pairing authorization expired');
        return { ...(await issueDevice(current, capabilities.data, pending.offerId, pending.deviceId)), mode: 'requested' as const };
      }
      const pairing = pairings.get(key);
      if (!pairing || pairing.expiresAt <= options.now()) { pairings.delete(key); throw new LocalReviewError(401, 'Pairing code is invalid or expired'); }
      if (secret !== undefined) throw new LocalReviewError(401, 'Pairing code is invalid or expired');
      const capabilities = localRunnerCapabilitiesSchema.safeParse(rawCapabilities);
      if (!capabilities.success) throw new LocalReviewError(400, 'Invalid local computer capabilities');
      // Consume before awaiting membership so concurrent claims cannot both succeed.
      pairings.delete(key);
      const current = await options.resolveActor({ id: pairing.actorId, organizationId: pairing.organizationId }).catch(() => undefined);
      if (!current || current.organizationId !== pairing.organizationId) throw new LocalReviewError(401, 'Pairing authorization expired');
      return { ...(await issueDevice(current, capabilities.data)), mode: 'transcribed' as const };
    },
    /** The agent offers a local review in the chat; the person uses a button instead of a navigation instruction. */
    async createOffer(actor: TaskActor & { sessionId?: string }, worktreeId: string) {
      if (!actor.sessionId) throw new LocalReviewError(400, 'A chat session is required to offer a local review');
      const checkSession = sessionGuard(actor, actor.sessionId);
      if (!options.chat || !options.worktrees) throw new LocalReviewError(503, 'Repository workspaces are unavailable');
      await options.chat.thread(actor.sessionId, actor).catch((error: unknown) => {
        throw error instanceof TaskError ? new LocalReviewError(404, 'Chat session not found') : new LocalReviewError(503, 'Chat session is unavailable');
      });
      const worktree = (await options.worktrees.mine(actor)).find(entry => entry.id === worktreeId);
      checkSession();
      if (!worktree) throw new LocalReviewError(404, 'Owned worktree not found');
      const mine = [...offers.values()].find(offer => offer.sessionId === actor.sessionId && offer.actorId === actor.id && offer.organizationId === actor.organizationId);
      if (mine && mine.worktreeId === worktreeId && mine.branch === worktree.branch && mine.repository === worktree.repository) return { id: mine.id, worktreeId: mine.worktreeId, repository: mine.repository, branch: mine.branch };
      if (mine) retireOffer(mine, true);
      const unsupported = [...offers.values()].filter(offer => offer.sessionId === actor.sessionId && offer.actorId === actor.id && offer.organizationId === actor.organizationId && offer.worktreeId !== worktreeId);
      for (const offer of unsupported) retireOffer(offer, true);
      const now = options.now();
      const offer: Offer = { id: randomUUID(), sessionId: actor.sessionId, worktreeId, repository: worktree.repository, branch: worktree.branch,
        actorId: actor.id, organizationId: actor.organizationId, createdAt: now,
        autonomy: [...devices.values()].find(device => device.actorId === actor.id && device.organizationId === actor.organizationId && !device.revoked && device.expiresAt > now)?.autonomy };
      offers.set(offer.id, offer);
      return { id: offer.id, worktreeId: offer.worktreeId, repository: offer.repository, branch: offer.branch };
    },
    /**
     * A user-wide connection: no repository is chosen and no work starts. Chats create their own review offers
     * and reuse this person's paired computer without changing the connection.
     */
    async createConnection(actor: TaskActor & { sessionId?: string }) {
      if (actor.sessionId && options.chat) await options.chat.thread(actor.sessionId, actor).catch((error: unknown) => {
        throw error instanceof TaskError ? new LocalReviewError(404, 'Chat session not found') : new LocalReviewError(503, 'Chat session is unavailable');
      });
      const mine = [...offers.values()].find(offer => offer.connectionOnly && offer.actorId === actor.id && offer.organizationId === actor.organizationId);
      const now = options.now();
      // Each press opens a bounded window for its command to pair a computer.
      const connectBy = new Date(now.getTime() + connectWindowMs);
      if (mine) {
        const key = personKey(actor);
        connectionVersions.set(key, (connectionVersions.get(key) ?? 0) + 1);
        for (const [id, pending] of pendingPairings) if (pending.offerId === mine.id) pendingPairings.delete(id);
        mine.connectBy = connectBy;
        return { id: mine.id, repository: mine.repository, branch: mine.branch, connectionOnly: !!mine.connectionOnly, connectExpiresAt: connectBy.toISOString() };
      }
      const offer: Offer = { id: randomUUID(), worktreeId: '', repository: '', branch: '',
        actorId: actor.id, organizationId: actor.organizationId, createdAt: now, connectionOnly: true, connectBy };
      offers.set(offer.id, offer);
      return { id: offer.id, repository: '', branch: '', connectionOnly: true, connectExpiresAt: connectBy.toISOString() };
    },
    /** The chats of this person where a local step waits for their click (an action or a file transfer to approve). */
    awaitingSessions(actor: TaskActor): string[] {
      const waiting = new Set<string>();
      for (const offer of offers.values()) {
        if (!offer.sessionId || offer.actorId !== actor.id || offer.organizationId !== actor.organizationId) continue;
        const job = visibleJob(actor, offer.id);
        if (job && (job.status === 'awaiting_source_approval' || (job.mode && awaitingApproval(actor, job.id)))) waiting.add(offer.sessionId);
      }
      return [...waiting];
    },
    /** Everything the chat card needs; ownership is the chat session's own rule. */
    async sessionView(actor: TaskActor, sessionId: string) {
      if (!options.chat) throw new LocalReviewError(503, 'Chat sessions are unavailable');
      await options.chat.thread(sessionId, actor).catch((error: unknown) => {
        throw error instanceof TaskError ? new LocalReviewError(404, 'Chat session not found') : new LocalReviewError(503, 'Chat session is unavailable');
      });
      const mine = [...offers.values()].filter(offer => offer.sessionId === sessionId && offer.actorId === actor.id && offer.organizationId === actor.organizationId)
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())[0];
      const worktree = mine && !mine.connectionOnly && options.worktrees ? (await options.worktrees.mine(actor)).find(entry => entry.id === mine.worktreeId) : undefined;
      const pending = mine && [...pendingPairings.values()].filter(entry => entry.offerId === mine.id && entry.expiresAt > options.now())
        .sort((left, right) => right.expiresAt.getTime() - left.expiresAt.getTime())[0];
      const job = mine ? visibleJob(actor, mine.id) : undefined;
      const paused = pausedSessions.has(sessionKey(actor, sessionId));
      return {
        offer: mine ? { id: mine.id, worktreeId: mine.worktreeId, repository: mine.repository, branch: mine.branch, createdAt: mine.createdAt.toISOString(),
          ...(mine.connectionOnly ? { connectionOnly: true } : {}),
          ...(mine.autonomy && !paused ? { autonomy: mine.autonomy } : {}),
          ...(worktree ? { worktree: { id: worktree.id, repository: worktree.repository, branch: worktree.branch, path: worktree.path, changes: worktree.changes } } : {}) } : null,
        pendingPairing: pending ? { code: pending.code, capabilities: pending.capabilities, expiresAt: pending.expiresAt.toISOString(), authorized: pending.authorized } : null,
        devices: await devicesFor(actor),
        services: servicesFor(actor, sessionId),
        automationPaused: paused || (mine ? (eventCounts.get(mine.id) ?? 0) > AUTO_FOLLOW_UPS : false),
        automationError: mine ? eventFailures.get(mine.id) ?? null : null,
        // The agent asked for a computer in this chat and none is connected yet: the chat opens the connection panel.
        connectionRequested: !!connectionRequests.get(personKey(actor))?.has(sessionId)
          && !(await devicesFor(actor)).some(device => device.connected),
        job: job ? { ...jobView(actor, job), ...(outputs.has(job.id) ? { output: outputs.get(job.id) } : {}) } : null,
      };
    },
    /** The agent needs the person's computer: reports a live connection, or asks the chat to open the connection panel. */
    async requestConnection(actor: TaskActor & { sessionId?: string }) {
      if (!actor.sessionId) throw new LocalReviewError(400, 'A chat session is required to request a local connection');
      const checkSession = sessionGuard(actor, actor.sessionId);
      const live = (await devicesFor(actor)).filter(device => device.connected);
      checkSession();
      if (live.length) {
        const requests = connectionRequests.get(personKey(actor));
        requests?.delete(actor.sessionId);
        if (!requests?.size) connectionRequests.delete(personKey(actor));
        return { connected: true, computers: live.map(device => ({ platform: device.capabilities.platform, arch: device.capabilities.arch, docker: device.capabilities.docker.usable ? 'running' : device.capabilities.docker.available ? 'installed, not ready' : 'missing' })),
          next: 'A computer is connected. Offer the local review of the worktree with offer_local_review and continue.' };
      }
      const requests = connectionRequests.get(personKey(actor)) ?? new Map<string, number>();
      requests.set(actor.sessionId, options.now().getTime());
      connectionRequests.set(personKey(actor), requests);
      return { connected: false,
        next: 'Local Connect is opening with the computer selector. Tell the person to choose a remembered computer or connect a new one, paste its runner command in a terminal, then approve it there. This connection is shared by their chats in this organization. End your turn: you resume automatically when it connects.' };
    },
    /** The connection panel belongs to the person's Chats screen, not a particular conversation. */
    async connectionView(actor: TaskActor) {
      const mine = [...offers.values()].filter(offer => offer.connectionOnly && offer.actorId === actor.id && offer.organizationId === actor.organizationId)
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())[0];
      const pending = mine && [...pendingPairings.values()].filter(entry => entry.offerId === mine.id && entry.expiresAt > options.now())
        .sort((left, right) => right.expiresAt.getTime() - left.expiresAt.getTime())[0];
      return {
        offer: mine ? { id: mine.id, worktreeId: mine.worktreeId, repository: mine.repository, branch: mine.branch, createdAt: mine.createdAt.toISOString(),
          connectionOnly: true, ...(mine.autonomy ? { autonomy: mine.autonomy } : {}) } : null,
        pendingPairing: pending ? { code: pending.code, capabilities: pending.capabilities, expiresAt: pending.expiresAt.toISOString(), authorized: pending.authorized } : null,
        devices: await knownDevicesFor(actor), automationPaused: false,
        automationError: null, job: null,
      };
    },
    /** Stop this chat's jobs and independent services without disconnecting the shared computer. */
    stopSession(actor: TaskActor, sessionId: string): boolean {
      const key = sessionKey(actor, sessionId);
      pausedSessions.add(key);
      sessionVersions.set(key, (sessionVersions.get(key) ?? 0) + 1);
      connectionRequests.get(personKey(actor))?.delete(sessionId);
      for (const offer of offers.values()) if (offer.actorId === actor.id && offer.organizationId === actor.organizationId && offer.sessionId === sessionId) {
        offer.connectBy = options.now();
        for (const [id, pending] of pendingPairings) if (pending.offerId === offer.id) pendingPairings.delete(id);
      }
      let stopping = false;
      for (const job of jobs.values()) if (job.actorId === actor.id && job.organizationId === actor.organizationId && sessionOf(job) === sessionId) {
        if (!['failed', 'stopped'].includes(job.status) || [...services.values()].some(service => service.jobId === job.id && activeLocalService(service))) {
          this.stop(actor, job.id);
          record(job.id, 'Stop requested by the person. Cancelling this chat’s local actions and services.');
          stopping = true;
        }
      }
      return stopping;
    },
    /** Only a new human message resumes local work after Stop. */
    resumeSession(actor: TaskActor, sessionId: string) {
      pausedSessions.delete(sessionKey(actor, sessionId));
    },
    /** Cancel only the pending replacement; the active computer and its work keep running. */
    cancelConnection(actor: TaskActor) {
      const key = personKey(actor);
      connectionVersions.set(key, (connectionVersions.get(key) ?? 0) + 1);
      for (const offer of offers.values()) if (offer.connectionOnly && offer.actorId === actor.id && offer.organizationId === actor.organizationId) {
        offer.connectBy = options.now();
        for (const [id, pending] of pendingPairings) if (pending.offerId === offer.id) pendingPairings.delete(id);
      }
      return { cancelled: true };
    },
    /** Ends only this chat's reviews; the user's computer stays connected for other work. */
    async disconnectSession(actor: TaskActor, sessionId: string) {
      if (!options.chat) throw new LocalReviewError(503, 'Chat sessions are unavailable');
      await options.chat.thread(sessionId, actor).catch((error: unknown) => {
        throw error instanceof TaskError ? new LocalReviewError(404, 'Chat session not found') : new LocalReviewError(503, 'Chat session is unavailable');
      });
      const mine = [...offers.values()].filter(offer => offer.sessionId === sessionId && offer.actorId === actor.id && offer.organizationId === actor.organizationId);
      if (!mine.length) throw new LocalReviewError(404, 'Local review offer not found');
      for (const offer of mine) retireOffer(offer);
      for (const job of jobs.values()) if (job.actorId === actor.id && job.organizationId === actor.organizationId && sessionOf(job) === sessionId) this.stop(actor, job.id);
      connectionRequests.get(personKey(actor))?.delete(sessionId);
      options.onDisconnect?.(sessionId);
      return { disconnected: true };
    },
    disconnectConnection(actor: TaskActor) {
      const key = personKey(actor);
      connectionVersions.set(key, (connectionVersions.get(key) ?? 0) + 1);
      const mine = [...offers.values()].filter(offer => offer.actorId === actor.id && offer.organizationId === actor.organizationId);
      const computers = [...devices.values()].filter(device => device.actorId === actor.id && device.organizationId === actor.organizationId && !device.revoked);
      if (!mine.length && !computers.length) throw new LocalReviewError(404, 'Local connection not found');
      const sessions = new Set(mine.map(offer => offer.sessionId).filter(Boolean) as string[]);
      for (const device of computers) revokeDevice(device);
      for (const offer of mine) {
        // Keep the shared connection offer so the panel can list remembered computers and offer a new command.
        if (offer.connectionOnly) {
          offer.connectBy = options.now();
          delete offer.autonomy;
          for (const [key, pending] of pendingPairings) if (pending.offerId === offer.id) pendingPairings.delete(key);
        } else retireOffer(offer);
      }
      connectionRequests.delete(personKey(actor));
      for (const sessionId of sessions) options.onDisconnect?.(sessionId);
      return { disconnected: true };
    },
    /** The runner asks for a code; the person approves their shared computer in Local Connect. */
    requestPairing(rawOfferId: string, rawCapabilities: unknown, rawDeviceId?: unknown) {
      const offerId = z.strictObject({ offerId: z.string().uuid() }).parse({ offerId: rawOfferId }).offerId;
      const offer = offers.get(offerId);
      if (!offer) throw new LocalReviewError(404, 'Local review offer not found');
      if (offer.connectBy && offer.connectBy <= options.now()) throw new LocalReviewError(410, 'This connection command expired. Choose a computer again in Local Connect and paste the new command.');
      const capabilities = localRunnerCapabilitiesSchema.safeParse(rawCapabilities);
      if (!capabilities.success) throw new LocalReviewError(400, 'Invalid local computer capabilities');
      const deviceId = rawDeviceId === undefined ? undefined : z.string().uuid().parse(rawDeviceId);
      for (const [key, entry] of pendingPairings) if (entry.offerId === offerId) pendingPairings.delete(key);
      const code = randomBytes(5).toString('base64url');
      const secret = randomBytes(32).toString('base64url');
      const expiresAt = new Date(options.now().getTime() + codeLifetimeMs);
      pendingPairings.set(hash(code), { code, secretHash: hash(secret), offerId, capabilities: capabilities.data, ...(deviceId ? { deviceId } : {}), authorized: false, expiresAt });
      return { code, secret, expiresAt: expiresAt.toISOString() };
    },
    authorizePairing(actor: TaskActor, rawCode: string, scope?: 'repository-user') {
      const code = z.strictObject({ code: z.string().min(6).max(64) }).parse({ code: rawCode }).code;
      const pending = pendingPairings.get(hash(code));
      if (!pending || pending.expiresAt <= options.now()) throw new LocalReviewError(404, 'Pairing request not found');
      const offer = offers.get(pending.offerId);
      if (!offer || offer.actorId !== actor.id || offer.organizationId !== actor.organizationId) throw new LocalReviewError(404, 'Local review offer not found');
      if (pending.authorized) throw new LocalReviewError(409, 'This pairing was already authorized');
      if (scope) offer.autonomy = scope;
      pending.authorized = true;
      pending.actorId = actor.id;
      pending.organizationId = actor.organizationId;
      return { authorized: true, expiresAt: pending.expiresAt.toISOString() };
    },
    async devices(actor: TaskActor) { return devicesFor(actor); },
    /** Repositories this person can review locally; the chat button uses them without involving the agent. */
    async worktrees(actor: TaskActor) {
      if (!options.worktrees) return [];
      return (await options.worktrees.mine(actor)).map(entry => ({ id: entry.id, repository: entry.repository, branch: entry.branch }));
    },
    /** Removes a remembered computer from the list; if it is connected right now, it is disconnected first. */
    async forgetComputer(actor: TaskActor, profileId: string) {
      for (const device of devices.values()) {
        if (device.actorId === actor.id && device.organizationId === actor.organizationId && !device.revoked && (device.profileId ?? device.id) === profileId) revokeDevice(device);
      }
      const removed = options.localDevices ? await options.localDevices.forget(actor.organizationId, actor.id, profileId) : false;
      if (!removed) throw new LocalReviewError(404, 'Local computer not found');
      return { removed: true };
    },
    revoke(actor: TaskActor, id: string) {
      const device = devices.get(id);
      if (!device || device.actorId !== actor.id || device.organizationId !== actor.organizationId || device.revoked) throw new LocalReviewError(404, 'Local computer not found');
      revokeDevice(device);
      return { revoked: true };
    },
    async createJob(actor: TaskActor, taskId: string, input: { deviceId: string; revisionId: string; mode?: 'guided' }) {
      const task = await options.persistence.tasks.in(actor.organizationId).get(taskId).catch((error: unknown) => {
        if (error instanceof TaskError) throw new LocalReviewError(404, 'Task not found');
        throw new LocalReviewError(503, 'Local review unavailable');
      });
      if (task.archivedAt) throw new LocalReviewError(409, 'Restore the task before starting a local review');
      const device = devices.get(input.deviceId);
      if (!device || device.actorId !== actor.id || device.organizationId !== actor.organizationId || device.revoked || device.expiresAt <= options.now()) {
        throw new LocalReviewError(404, 'Local computer not found');
      }
      let history: Awaited<ReturnType<LocalValidationActions['history']>>;
      try { history = await options.localValidation.history(actor, taskId); }
      catch (error) {
        if (error instanceof LocalValidationError) throw new LocalReviewError(error.statusCode as 400 | 403 | 404 | 409 | 503, error.message);
        throw new LocalReviewError(503, 'Local review unavailable');
      }
      const revision = history.revisions.find(candidate => candidate.id === input.revisionId);
      if (!revision) throw new LocalReviewError(404, 'Validation revision not found');
      if (!/^[a-f0-9]{40}$/i.test(revision.commitSha)) throw new LocalReviewError(409, 'Validation revision is not pinned to a complete Git commit');
      const now = options.now();
      const job: LocalReviewJob = { id: randomUUID(), taskId, revisionId: revision.id, repository: revision.repository, branch: revision.branch, commitSha: revision.commitSha,
        actorId: actor.id, organizationId: actor.organizationId, deviceId: device.id, mode: input.mode, status: 'queued', createdAt: now, updatedAt: now };
      jobs.set(job.id, job);
      if (job.mode) guided.register({ ...job, platform: device.capabilities.platform, elevated: device.capabilities.elevated === true });
      return jobDto(job);
    },
    createWorktreeJob(actor: TaskActor, worktreeId: string, deviceId: string, source: 'published' | 'snapshot' = 'published', offerId?: string) {
      if (!offerId) return startWorktreeJob(actor, worktreeId, deviceId, source);
      // Two cards, or one remounted, can ask at once; GitHub is read between the duplicate check and the new job, so join the request in flight.
      const key = `${actor.organizationId}:${actor.id}:${offerId}:${deviceId}`;
      const inFlight = starting.get(key);
      if (inFlight) return inFlight;
      const started = startWorktreeJob(actor, worktreeId, deviceId, source, offerId).finally(() => starting.delete(key));
      starting.set(key, started);
      return started;
    },
    approveSource(actor: TaskActor, id: string, digest: string) {
      const job = ownedJob(actor, id);
      if (job.status !== 'awaiting_source_approval' || job.sourceKind !== 'worktree-snapshot' || !job.snapshot || job.sourceDigest !== digest || options.now().getTime() - job.createdAt.getTime() > 10 * 60_000) throw new LocalReviewError(409, 'Snapshot changed or approval expired; capture it again');
      job.status = 'queued'; job.updatedAt = options.now();
      return jobDto(job);
    },
    async sourceSnapshot(token: string | undefined, id: string) {
      const resolved = await actorFor(token);
      if (!resolved) throw new LocalReviewError(401, 'Runner authorization expired');
      const job = ownedRunnerJob(resolved.device, id);
      if (job.sourceKind !== 'worktree-snapshot' || !job.snapshot || job.status !== 'inspecting') throw new LocalReviewError(409, 'Source transfer has not been approved for inspection');
      return { worktreeId: job.worktreeId, commitSha: job.commitSha, digest: job.sourceDigest, files: job.snapshot.files, ...job.snapshot.base ? { base: job.snapshot.base, deleted: job.snapshot.deleted ?? [] } : {} };
    },
    getJob(actor: TaskActor, id: string) { return jobView(actor, ownedJob(actor, id)); },
    getSnapshotFile(actor: TaskActor, id: string, path: string) {
      const job = ownedJob(actor, id);
      if (job.sourceKind !== 'worktree-snapshot' || !job.snapshot || !job.sourceDigest) throw new LocalReviewError(409, 'This review has no frozen workspace snapshot');
      const file = job.snapshot.files.find(candidate => candidate.path === path);
      if (!file) throw new LocalReviewError(404, 'Snapshot file not found');
      if (file.size > 8192) throw new LocalReviewError(409, 'Snapshot file is too large for agent analysis');
      const bytes = Buffer.from(file.content, 'base64');
      if (bytes.length !== file.size || createHash('sha256').update(bytes).digest('hex') !== file.sha256) throw new LocalReviewError(409, 'Snapshot file integrity failed');
      const content = bytes.toString('utf8');
      if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:password|api[_-]?key|auth[_-]?token|private[_-]?key)\s*[:=]\s*["']?\S{12,}/i.test(content)) throw new LocalReviewError(409, 'Potential credential content; do not share through Chat');
      return content;
    },
    listGuided(actor: TaskActor) { return [...jobs.values()].filter(job => job.mode && job.actorId === actor.id && job.organizationId === actor.organizationId).map(job => this.getJob(actor, job.id)); },
    async getAgentOutput(actor: TaskActor & { sessionId?: string }, id: string, serviceId?: string) {
      if (!actor.sessionId || !options.chat) throw new LocalReviewError(404, 'Chat session not found');
      await options.chat.thread(actor.sessionId, actor).catch(() => { throw new LocalReviewError(404, 'Chat session not found'); });
      const job = ownedJob(actor, id);
      if (sessionOf(job) !== actor.sessionId) throw new LocalReviewError(404, 'Local review job not found in this chat');
      const service = serviceId ? services.get(serviceId) : undefined;
      if (serviceId && service?.jobId !== job.id) throw new LocalReviewError(404, 'Local service not found in this chat');
      const output = serviceId ? service?.output : outputs.get(id);
      if (!output) return { text: '', truncated: false };
      const redacted = redactOutput(output.text);
      const text = Buffer.from(redacted, 'utf8').subarray(0, 8192).toString('utf8').replace(/\uFFFD$/, '');
      return { text, truncated: output.truncated || Buffer.byteLength(redacted, 'utf8') > 8192 };
    },
    listServices(actor: TaskActor & { sessionId?: string }) {
      return servicesFor(actor, actor.sessionId).map(service => ({ ...service, output: undefined }));
    },
    stopService(actor: TaskActor & { sessionId?: string }, serviceId: string) {
      const service = services.get(serviceId);
      if (!service) throw new LocalReviewError(404, 'Local service not found');
      const job = ownedJob(actor, service.jobId);
      if (actor.sessionId && sessionOf(job) !== actor.sessionId) throw new LocalReviewError(404, 'Local service not found in this chat');
      if (activeLocalService(service)) {
        service.status = 'stop_requested'; service.updatedAt = options.now().toISOString();
        record(job.id, `Stop requested for service ${service.id.slice(0, 8)} (${service.executable}); other services stay running.`);
      }
      return serviceView(service);
    },
    async serviceState(token: string | undefined, jobId: string, serviceId: string, input: { digest: string; status: 'running' | 'exited' | 'failed' | 'stopped'; exitCode?: number | null }) {
      const resolved = await actorFor(token);
      if (!resolved) throw new LocalReviewError(401, 'Runner authorization expired');
      const job = ownedRunnerJob(resolved.device, jobId);
      const service = services.get(serviceId);
      if (!service || service.jobId !== job.id || service.digest !== input.digest || service.deviceId !== resolved.device.id) throw new LocalReviewError(404, 'Local service not found');
      // Delayed startup/heartbeat messages must never resurrect an exited service or clear a requested stop.
      if (!activeLocalService(service) || input.status === 'running' && service.status === 'stop_requested') return { accepted: true };
      const changed = service.status !== input.status;
      service.status = input.status; service.updatedAt = options.now().toISOString();
      if (input.exitCode !== undefined) service.exitCode = input.exitCode;
      if (changed) record(job.id, `Service ${service.id.slice(0, 8)} (${service.executable}) ${input.status}${input.exitCode != null ? ` with exit code ${input.exitCode}` : ''}.`);
      const sessionId = sessionOf(job);
      if (changed && ['exited', 'failed'].includes(input.status) && !['stop_requested', 'stopped'].includes(job.status) && sessionId && job.autonomy && options.onLocalEvent) {
        deliver(resolved.actor, undefined, { sessionId, jobId: job.id, kind: 'result', eventRef: `service:${service.id}:${input.status}`,
          summary: `Persistent ${service.mode} ${service.id} (${service.executable}, port ${service.port ?? 'none'}) ${input.status}, exit code ${input.exitCode ?? 'unknown'}. Other services were not stopped. Read this service's output and explain or diagnose the exit; do not assume the whole environment is still running.` });
      }
      return { accepted: true };
    },
    proposeGuided(actor: TaskActor, id: string, input: unknown) {
      const job = ownedJob(actor, id);
      assertSessionActive(actor, sessionOf(job));
      if (!job.mode || job.status !== 'plan_ready') throw new LocalReviewError(409, 'Guided analysis is not ready');
      const fields = parseActionProposal({ ...input as object, actionId: 'pending', ...(job.taskId ? { taskId: job.taskId } : { worktreeId: job.worktreeId, sourceKind: job.sourceKind, ...(job.sourceDigest ? { sourceDigest: job.sourceDigest } : {}) }),
        deviceId: job.deviceId, actorId: job.actorId, organizationId: job.organizationId,
        repository: job.repository, revision: job.commitSha, expiresAt: new Date(options.now().getTime() + 600_000).toISOString() });
      if (fields.mode === 'service' || fields.mode === 'device') {
        const active = [...services.values()].filter(service => service.deviceId === job.deviceId && activeLocalService(service));
        if (active.length >= 16) throw new LocalReviewError(409, 'Stop an existing local service before starting more than 16');
        if (fields.port && active.some(service => service.port === fields.port)) throw new LocalReviewError(409, 'A local service already owns this port. Reuse it or stop that service explicitly.');
      }
      try {
        const device = devices.get(job.deviceId);
        localFileActionPaths(fields, { root: device?.capabilities.worktreesRoot, platform: device?.capabilities.platform ?? '' });
        const proposal = guided.propose(actor, id, fields);
        outputs.delete(id);
        const command = [fields.executable, ...fields.args].join(' ').slice(0, 160);
        record(id, guided.get(actor, id).state === 'awaiting_approval' ? `Proposed on ${fields.target}: ${command}. Waiting for your approval.` : `Approved under this session's consent on ${fields.target}: ${command}.`);
        return proposal;
      }
      catch (error) { throw new LocalReviewError(409, error instanceof Error ? error.message : 'Invalid proposal'); }
    },
    approveGuided(actor: TaskActor, id: string, digest: string, confirmation?: string) {
      ownedJob(actor, id);
      try { const approved = guided.approve(actor, id, digest, confirmation); record(id, 'You approved the action; sending it to the runner.'); return approved; }
      catch (error) { throw new LocalReviewError(409, error instanceof Error ? error.message : 'Approval rejected'); }
    },
    async guidedAnalysis(token: string | undefined, id: string, evidence: { paths: string[]; notes?: string[] }) {
      const resolved = await actorFor(token);
      if (!resolved) throw new LocalReviewError(401, 'Runner authorization expired');
      const job = ownedRunnerJob(resolved.device, id);
      if (!job.mode || job.status !== 'inspecting') throw new LocalReviewError(409, 'Not waiting for guided analysis');
      let result;
      try { result = guided.analysis(resolved.device.id, id, evidence); }
      catch { throw new LocalReviewError(409, 'Invalid or stale analysis'); }
      job.status = 'plan_ready'; job.updatedAt = options.now();
      record(job.id, 'Inspection received; the agent is preparing the next action.');
      notifyLocalEvent(resolved.actor, job, 'analysis', `Pinned revision ${job.commitSha} inspected for ${job.repository} on the selected ${job.branch} branch. Review the job and propose the next bounded project-local action.`);
      return result;
    },
    async guidedResult(token: string | undefined, id: string, digest: string, result: { outcome: 'completed' | 'failed' | 'incompatible'; summary: string }) {
      const resolved = await actorFor(token);
      if (!resolved) throw new LocalReviewError(401, 'Runner authorization expired');
      const job = ownedRunnerJob(resolved.device, id);
      if (!job.mode || job.status === 'stop_requested' || job.status === 'stopped') throw new LocalReviewError(409, 'Job is not accepting results');
      try {
        const completed = guided.complete(resolved.device.id, id, digest, result);
        record(id, `Action ${result.outcome}: ${result.summary}`);
        notifyLocalEvent(resolved.actor, job, 'result', `Action outcome: ${result.outcome}. Runner summary: ${result.summary}`, digest, result.outcome === 'completed');
        return completed;
      }
      catch { throw new LocalReviewError(409, 'Invalid or stale action result'); }
    },
    async runnerActivity(token: string | undefined, id: string, message: string) {
      const resolved = await actorFor(token);
      if (!resolved) throw new LocalReviewError(401, 'Runner authorization expired');
      const job = ownedRunnerJob(resolved.device, id);
      if (['stopped', 'failed'].includes(job.status) && !activity.has(id)) throw new LocalReviewError(409, 'Job is not accepting activity');
      record(id, message);
      return { accepted: true };
    },
    async guidedOutput(token: string | undefined, id: string, input: { digest: string; text: string; truncated: boolean }) {
      const resolved = await actorFor(token);
      if (!resolved) throw new LocalReviewError(401, 'Runner authorization expired');
      const job = ownedRunnerJob(resolved.device, id);
      const service = [...services.values()].find(service => service.jobId === id && service.digest === input.digest);
      if (service) {
        service.output = { text: cleanText(input.text), truncated: input.truncated };
        // The current action's output remains the legacy job output; earlier services have independent logs.
        if (guided.get(resolved.actor, id).digest === input.digest) outputs.set(id, service.output);
        return { accepted: true };
      }
      if (!job.mode || job.status !== 'plan_ready') throw new LocalReviewError(409, 'Job is not accepting output');
      try { guided.assertRunning(resolved.device.id, id, input.digest); }
      catch { throw new LocalReviewError(409, 'Invalid or stale action output'); }
      const text = cleanText(input.text);
      if (!outputs.has(id) && outputs.size >= 32) outputs.delete(outputs.keys().next().value!);
      outputs.set(id, { text, truncated: input.truncated });
      return { accepted: true };
    },
    approve(actor: TaskActor, id: string, step: 'install' | 'start', planHash: string) {
      const job = ownedJob(actor, id);
      if (job.mode) throw new LocalReviewError(409, 'Use guided action approval');
      if (!job.plan || !job.planHash || !timingSafeEqual(Buffer.from(job.planHash), Buffer.from(planHash))) throw new LocalReviewError(409, 'Review plan changed; inspect it again before approval');
      if (step === 'install' && job.status === 'plan_ready') job.status = 'installing';
      else if (step === 'start' && job.status === 'awaiting_start') job.status = 'starting';
      else throw new LocalReviewError(409, 'This review step is not waiting for approval');
      job.updatedAt = options.now();
      return jobDto(job);
    },
    stop(actor: TaskActor, id: string) {
      const job = ownedJob(actor, id);
      outputs.delete(id);
      const liveServices = [...services.values()].some(service => service.jobId === id && activeLocalService(service));
      if (['failed', 'stopped'].includes(job.status) && !liveServices) return jobDto(job);
      job.preserveServices = false;
      requestServiceStops(job);
      if (job.mode) guided.stop(actor, id);
      job.snapshot = undefined;
      // Only an undispatched job can be stopped without notifying the runner.
      job.status = !liveServices && (job.status === 'queued' || job.status === 'awaiting_source_approval') ? 'stopped' : 'stop_requested';
      job.updatedAt = options.now();
      return jobDto(job);
    },
    /** Freeze further actions on the old source while its independent services keep running. */
    refreshSource(actor: TaskActor, id: string) {
      const job = ownedJob(actor, id);
      if (!job.mode || !job.worktreeId) throw new LocalReviewError(409, 'Only a guided worktree review can be refreshed');
      if (['failed', 'stopped', 'stop_requested'].includes(job.status)) { job.refresh = true; return jobDto(job); }
      job.refresh = true; job.preserveServices = true;
      requestServiceStops(job, true);
      if (job.mode) guided.stop(actor, id);
      job.snapshot = undefined;
      job.status = job.status === 'queued' || job.status === 'awaiting_source_approval' ? 'stopped' : 'stop_requested';
      job.updatedAt = options.now();
      record(id, 'New source requested. Existing services stay running on their approved source until individually stopped or restarted.');
      return jobDto(job);
    },
    async next(token: string | undefined) {
      const resolved = await actorFor(token);
      if (!resolved) throw new LocalReviewError(401, 'Local runner authorization expired');
      const { device } = resolved;
      const candidates = [...jobs.values()].filter(job => job.deviceId === device.id && !['ready', 'failed', 'stopped'].includes(job.status)).sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());
      const stops = candidates.filter(job => job.status === 'stop_requested').slice(0, 128);
      if (stops.length) return { job: runnerJob(stops[0]!, 'stop'), stops: stops.map(job => runnerJob(job, 'stop')) };
      const stopService = [...services.values()].find(service => service.deviceId === device.id && service.status === 'stop_requested');
      if (stopService) return { job: { ...runnerJob(jobs.get(stopService.jobId)!, 'stop-service'), serviceId: stopService.id, digest: stopService.digest } };
      const action = guided.next(device.id);
      if (action) {
        const job = jobs.get(action.id)!;
        if ((action.action.mode === 'service' || action.action.mode === 'device') && !services.has(action.action.actionId)) {
          // Keep a bounded history per job, without evicting running processes.
          const history = [...services.values()].filter(service => service.jobId === job.id && !activeLocalService(service));
          for (const old of history.slice(0, Math.max(0, history.length - 31))) services.delete(old.id);
          const proposal = action.action;
          const at = options.now().toISOString();
          services.set(proposal.actionId, { id: proposal.actionId, jobId: job.id, deviceId: device.id, digest: action.digest,
            repository: job.repository, revision: job.commitSha, executable: proposal.executable, args: proposal.args, cwd: proposal.cwd,
            target: proposal.target, mode: proposal.mode as 'service' | 'device', ...(proposal.port ? { port: proposal.port } : {}), status: 'starting', startedAt: at, updatedAt: at });
        }
        record(job.id, 'Runner started the approved action.');
        return { job: { ...runnerJob(job, 'execute'), proposal: action.action, digest: action.digest } };
      }
      const active = candidates.find(job => job.status === 'queued' || job.status === 'installing' || job.status === 'starting');
      if (!active) return { job: null };
      if (active.status === 'queued') { active.status = 'inspecting'; active.updatedAt = options.now(); record(active.id, 'Runner picked up the inspection.'); return { job: runnerJob(active, 'inspect') }; }
      if (active.status === 'installing') return { job: runnerJob(active, 'install') };
      if (active.status === 'starting') return { job: runnerJob(active, 'start') };
      if (active.status === 'stop_requested') return { job: runnerJob(active, 'stop') };
      return { job: null };
    },
    async submitPlan(token: string | undefined, id: string, input: unknown) {
      const resolved = await actorFor(token);
      if (!resolved) throw new LocalReviewError(401, 'Local runner authorization expired');
      const job = ownedRunnerJob(resolved.device, id);
      if (job.mode) throw new LocalReviewError(409, 'Guided job cannot submit fixed plan');
      if (job.status !== 'inspecting') throw new LocalReviewError(409, 'The local review is not waiting for a plan');
      let plan: LocalReviewPlan;
      try { plan = validateLocalReviewPlan(input, job.commitSha); }
      catch (error) { throw new LocalReviewError(400, error instanceof Error ? error.message : 'Invalid local review plan'); }
      job.plan = plan;
      job.planHash = hash(JSON.stringify(plan));
      job.status = 'plan_ready';
      job.updatedAt = options.now();
      return jobDto(job);
    },
    async updateState(token: string | undefined, id: string, input: { state: 'installed' | 'ready' | 'failed' | 'stopped'; previewUrl?: string; failure?: z.infer<typeof localReviewFailureSchema>; preserveServices?: boolean }) {
      const resolved = await actorFor(token);
      if (!resolved) throw new LocalReviewError(401, 'Local runner authorization expired');
      const job = ownedRunnerJob(resolved.device, id);
      if (input.state === 'stopped' && (job.status === 'stopped' || input.preserveServices === true && !job.preserveServices)) return jobDto(job);
      // A late action failure must not replace the stop request before the runner receives it.
      if (job.status === 'stop_requested' && input.state !== 'stopped') return jobDto(job);
      if (input.state === 'installed' && job.status === 'installing') job.status = 'awaiting_start';
      else if (input.state === 'ready' && job.status === 'starting') {
        if (!input.previewUrl || !isLoopbackPreviewUrl(input.previewUrl)) throw new LocalReviewError(409, 'Preview must bind to a loopback address');
        job.previewUrl = input.previewUrl;
        job.status = 'ready';
      } else if (input.state === 'failed' && !['stopped', 'failed'].includes(job.status)) {
        outputs.delete(id);
        job.failure = input.failure ?? 'preview-failed';
        record(id, `Failed (${job.failure}).`);
        job.status = 'failed';
        job.snapshot = undefined;
        // A failed inspection must reach the agent immediately, or the person only sees a silent card.
        notifyLocalEvent(resolved.actor, job, 'result', `The local inspection failed with ${job.failure}. Explain the cause and the exact fix the person must do on this computer; do not propose project commands until it is resolved.`);
      } else if (input.state === 'stopped' && job.status === 'stop_requested') {
        outputs.delete(id); job.status = 'stopped';
        if (!job.preserveServices) for (const service of services.values()) if (service.jobId === id && activeLocalService(service)) {
          service.status = 'stopped'; service.updatedAt = options.now().toISOString();
        }
      }
      else throw new LocalReviewError(409, 'Unexpected local review state');
      job.updatedAt = options.now();
      return jobDto(job);
    },
  };
}

export type LocalReviewRuntime = ReturnType<typeof createLocalReviewRuntime>;

export function registerLocalReviewRoutes(server: FastifyInstance, options: {
  runtime: LocalReviewRuntime;
  launcherOrigin?: () => Promise<string>;
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<TaskActor | undefined>;
}): void {
  const route = (operation: (request: FastifyRequest, actor: TaskActor) => unknown, created = false) => async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = await options.authorize(request, reply);
    if (!actor) return;
    try { return reply.code(created ? 201 : 200).send(await operation(request, actor)); }
    catch (error) {
      if (error instanceof LocalReviewError) return reply.code(error.statusCode).send({ error: error.message });
      if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
      throw error;
    }
  };
  const runnerToken = (request: FastifyRequest) => request.headers.authorization?.startsWith('Bearer ') ? request.headers.authorization.slice(7) : undefined;
  const runnerRoute = (operation: (request: FastifyRequest) => Promise<unknown>) => async (request: FastifyRequest, reply: FastifyReply) => {
    try { return reply.send(await operation(request)); }
    catch (error) {
      if (error instanceof LocalReviewError) return reply.code(error.statusCode).send({ error: error.message });
      if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
      throw error;
    }
  };
  const idParam = (request: FastifyRequest) => z.strictObject({ id: z.string().uuid() }).parse(request.params).id;
  const worktreeParam = (request: FastifyRequest) => z.strictObject({ id: z.union([z.string().regex(/^[a-f0-9]{8}$/i), z.string().uuid()]) }).parse(request.params).id;

  server.post('/api/local-review/pairings', route(async (request, actor) => {
    z.strictObject({}).parse(request.body ?? {});
    return options.runtime.createPairing(actor);
  }, true));
  server.post('/api/local-review/pairings/request', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (request, reply) => {
    const parsed = z.strictObject({ offerId: z.string().uuid(), capabilities: localRunnerCapabilitiesSchema, deviceId: z.string().uuid().optional() }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid request' });
    try { return reply.code(201).send(options.runtime.requestPairing(parsed.data.offerId, parsed.data.capabilities, parsed.data.deviceId)); }
    catch (error) {
      if (error instanceof LocalReviewError) return reply.code(error.statusCode).send({ error: error.message });
      if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
      throw error;
    }
  });
  server.post('/api/local-review/pairings/:code/authorize', route((request, actor) => {
    const { scope } = z.strictObject({ scope: z.literal('repository-user').optional() }).parse(request.body ?? {});
    return options.runtime.authorizePairing(actor, z.strictObject({ code: z.string().min(6).max(64) }).parse(request.params).code, scope);
  }));
  server.post('/api/local-review/pairings/claim', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    const parsed = z.strictObject({ code: z.string().min(6).max(128), capabilities: localRunnerCapabilitiesSchema, secret: z.string().min(32).max(128).optional() }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid request' });
    try { return reply.code(201).send(await options.runtime.claim(parsed.data.code, parsed.data.capabilities, parsed.data.secret)); }
    catch (error) {
      if (error instanceof LocalReviewError) return reply.code(error.statusCode).send({ error: error.message });
      throw error;
    }
  });
  server.post('/api/chat/sessions/:id/local-review-connections', route(async (request, actor) => {
    const { id } = z.strictObject({ id: z.string().min(1).max(128) }).parse(request.params);
    return { offer: await options.runtime.createConnection({ ...actor, sessionId: id }) };
  }, true));
  server.post('/api/local-review/connections', route(async (request, actor) => {
    z.strictObject({}).parse(request.body ?? {});
    return { offer: await options.runtime.createConnection(actor) };
  }, true));
  server.post('/api/local-review/connections/cancel', route((request, actor) => {
    z.strictObject({}).parse(request.body ?? {});
    return options.runtime.cancelConnection(actor);
  }));
  server.post('/api/chat/sessions/:id/local-review-offers', route(async (request, actor) => {
    const { id } = z.strictObject({ id: z.string().min(1).max(128) }).parse(request.params);
    const { worktreeId } = z.strictObject({ worktreeId: z.union([z.string().regex(/^[a-f0-9]{8}$/i), z.string().uuid()]) }).parse(request.body);
    return { offer: await options.runtime.createOffer({ ...actor, sessionId: id }, worktreeId) };
  }, true));
  server.get('/api/chat/sessions/:id/local-review', route(async (request, actor) => {
    const view = await options.runtime.sessionView(actor, z.strictObject({ id: z.string().min(1).max(128) }).parse(request.params).id);
    const origin = options.launcherOrigin ? await options.launcherOrigin() : requestOrigin(request.protocol, request.headers.host, request.headers['x-forwarded-proto'] as string | undefined);
    const launcher = view.offer ? await launcherFor(origin, view.offer.id).catch(() => null) : null;
    return { ...view, launcher };
  }));
  server.get('/api/local-review', route(async (request, actor) => {
    const view = await options.runtime.connectionView(actor);
    const origin = options.launcherOrigin ? await options.launcherOrigin() : requestOrigin(request.protocol, request.headers.host, request.headers['x-forwarded-proto'] as string | undefined);
    const launcher = view.offer ? await launcherFor(origin, view.offer.id).catch(() => null) : null;
    return { ...view, launcher };
  }));
  server.post('/api/chat/sessions/:id/local-review/disconnect', route((request, actor) => {
    z.strictObject({}).parse(request.body ?? {});
    return options.runtime.disconnectSession(actor, z.strictObject({ id: z.string().min(1).max(128) }).parse(request.params).id);
  }));
  server.post('/api/local-review/disconnect', route((request, actor) => {
    z.strictObject({}).parse(request.body ?? {});
    return options.runtime.disconnectConnection(actor);
  }));
  server.get('/api/local-review/runner.mjs', async (_request, reply) => {
    try {
      const { body, version } = await runnerBundle();
      return reply.header('content-type', 'text/javascript; charset=utf-8')
        .header('cache-control', 'public, max-age=31536000, immutable')
        .header('x-runner-version', version).send(body);
    } catch {
      return reply.code(503).send({ error: 'The local runner build is not available on this server' });
    }
  });
  server.get('/api/local-review/worktrees', route(async (_request, actor) => ({ worktrees: await options.runtime.worktrees(actor) }), true));
  server.get('/api/local-review/devices', route(async (_request, actor) => ({ devices: await options.runtime.devices(actor) })));
  server.get('/api/local-review/services', route((request, actor) => {
    const { sessionId } = z.strictObject({ sessionId: z.string().min(1).max(128).optional() }).parse(request.query);
    return { services: options.runtime.listServices({ ...actor, sessionId }) };
  }));
  server.post('/api/local-review/services/:id/stop', route((request, actor) => {
    z.strictObject({ confirmation: z.literal('stop') }).parse(request.body);
    return { service: options.runtime.stopService(actor, idParam(request)) };
  }));
  server.delete('/api/local-review/computers/:id', route((request, actor) => options.runtime.forgetComputer(actor, idParam(request))));
  server.delete('/api/local-review/devices/:id', route((request, actor) => options.runtime.revoke(actor, idParam(request))));
  server.post('/api/tasks/:id/local-review/jobs', route(async (request, actor) => {
    const { id } = z.strictObject({ id: z.string().uuid() }).parse(request.params);
    const input = z.strictObject({ deviceId: z.string().uuid(), revisionId: z.string().uuid(), mode: z.literal('guided').optional() }).parse(request.body);
    return { job: await options.runtime.createJob(actor, id, input) };
  }, true));
  server.post('/api/local-review/worktrees/:id/jobs', route(async (request, actor) => {
    const { deviceId, source, offerId } = z.strictObject({ deviceId: z.string().uuid(), source: z.enum(['published', 'snapshot']).optional(), offerId: z.string().uuid().optional() }).parse(request.body);
    return { job: await options.runtime.createWorktreeJob(actor, worktreeParam(request), deviceId, source, offerId) };
  }, true));
  server.get('/api/local-review/jobs/:id', route((request, actor) => ({ job: options.runtime.getJob(actor, idParam(request)) })));
  server.post('/api/local-review/jobs/:id/source/approve', route((request, actor) => {
    const { digest } = z.strictObject({ digest: z.string().regex(/^[a-f0-9]{64}$/) }).parse(request.body);
    return { job: options.runtime.approveSource(actor, idParam(request), digest) };
  }));
  server.post('/api/local-review/jobs/:id/actions', route((request, actor) => ({ ...options.runtime.proposeGuided(actor, idParam(request), request.body) }), true));
  server.post('/api/local-review/jobs/:id/actions/approve', route((request, actor) => {
    const { digest, confirmation } = z.strictObject({ digest: z.string().regex(/^[a-f0-9]{64}$/), confirmation: z.literal('install').optional() }).parse(request.body);
    return { job: options.runtime.approveGuided(actor, idParam(request), digest, confirmation) };
  }));
  server.post('/api/local-review/jobs/:id/approve', route((request, actor) => {
    const { step, planHash } = z.strictObject({ step: z.enum(['install', 'start']), planHash: z.string().regex(/^[a-f0-9]{64}$/) }).parse(request.body);
    return { job: options.runtime.approve(actor, idParam(request), step, planHash) };
  }));
  server.post('/api/local-review/jobs/:id/stop', route((request, actor) => {
    z.strictObject({ confirmation: z.literal('stop') }).parse(request.body);
    return { job: options.runtime.stop(actor, idParam(request)) };
  }));
  server.post('/api/local-review/runner/next', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, runnerRoute(request => {
    z.strictObject({}).parse(request.body ?? {});
    return options.runtime.next(runnerToken(request));
  }));
  server.post('/api/local-review/runner/jobs/:id/plan', runnerRoute(request => {
    const id = idParam(request);
    const { plan } = z.strictObject({ plan: z.unknown() }).parse(request.body);
    return options.runtime.submitPlan(runnerToken(request), id, plan).then(job => ({ job }));
  }));
  server.post('/api/local-review/runner/jobs/:id/analysis', runnerRoute(request => {
    const evidence = z.strictObject({ paths: z.array(z.string().min(1).max(256)).max(200), notes: z.array(z.string().max(512)).max(20).optional() }).parse(request.body);
    return options.runtime.guidedAnalysis(runnerToken(request), idParam(request), evidence).then(job => ({ job }));
  }));
  server.post('/api/local-review/runner/jobs/:id/activity', { config: { rateLimit: { max: 240, timeWindow: '1 minute' } } }, runnerRoute(request => {
    const { message } = z.strictObject({ message: z.string().min(1).max(300) }).parse(request.body);
    return options.runtime.runnerActivity(runnerToken(request), idParam(request), message);
  }));
  server.get('/api/local-review/runner/jobs/:id/snapshot', runnerRoute(request => options.runtime.sourceSnapshot(runnerToken(request), idParam(request))));
  server.post('/api/local-review/runner/jobs/:id/output', { bodyLimit: 200 * 1024, config: { rateLimit: { max: 600, timeWindow: '1 minute' } } }, runnerRoute(request => {
    const input = z.strictObject({ digest: z.string().regex(/^[a-f0-9]{64}$/), text: z.string().refine(text => Buffer.byteLength(text, 'utf8') <= 32768), truncated: z.boolean() }).parse(request.body);
    return options.runtime.guidedOutput(runnerToken(request), idParam(request), input);
  }));
  server.post('/api/local-review/runner/jobs/:id/services/:serviceId', { config: { rateLimit: { max: 600, timeWindow: '1 minute' } } }, runnerRoute(request => {
    const { id, serviceId } = z.strictObject({ id: z.string().uuid(), serviceId: z.string().uuid() }).parse(request.params);
    const input = z.strictObject({ digest: z.string().regex(/^[a-f0-9]{64}$/), status: z.enum(['running', 'exited', 'failed', 'stopped']), exitCode: z.number().int().nullable().optional() }).parse(request.body);
    return options.runtime.serviceState(runnerToken(request), id, serviceId, input);
  }));
  server.post('/api/local-review/runner/jobs/:id/result', runnerRoute(request => {
    const result = z.strictObject({ digest: z.string().regex(/^[a-f0-9]{64}$/), outcome: z.enum(['completed', 'failed', 'incompatible']), summary: z.string().max(1000) }).parse(request.body);
    return options.runtime.guidedResult(runnerToken(request), idParam(request), result.digest, result).then(job => ({ job }));
  }));
  server.post('/api/local-review/runner/jobs/:id/state', runnerRoute(request => {
    const id = idParam(request);
    const input = z.strictObject({ state: z.enum(['installed', 'ready', 'failed', 'stopped']), previewUrl: z.string().max(2048).optional(), failure: localReviewFailureSchema.optional(), preserveServices: z.boolean().optional() }).parse(request.body);
    return options.runtime.updateState(runnerToken(request), id, input).then(job => ({ job }));
  }));
}
