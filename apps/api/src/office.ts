import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/** What an agent is doing in the office, most urgent first: a click it waits for, work, a failure, a fresh success, nothing. */
export type OfficeState = 'waiting' | 'working' | 'stuck' | 'done' | 'idle';
const RANK: Record<OfficeState, number> = { waiting: 4, working: 3, stuck: 2, done: 1, idle: 0 };

export interface OfficeSession { id: string; title: string; state: Exclude<OfficeState, 'idle'>; step: string | null; since: string; delegatingTo?: string[] }
export interface OfficeAgent { key: string; state: OfficeState; sessions: OfficeSession[] }

interface Source {
  sessions: { id: string; title: string; agentKey: string }[];
  runs: { id: string; sessionId: string; parentRunId: string | null; agentKey: string; status: 'running' | 'succeeded' | 'failed'; stopped: boolean; startedAt: string; finishedAt: string | null }[];
  /** Newest first. `agent` is the side that wrote it: the primary ('ceo') or a subagent ('worker'). */
  steps: { runId: string; agent: 'ceo' | 'worker'; kind: string; text: string }[];
}

/** A failure stays visible this long, a success is celebrated this long. */
export const STUCK_MS = 30 * 60_000;
export const DONE_MS = 3 * 60_000;
const STEP_LENGTH = 120;
const short = (text: string) => { const line = text.replace(/\s+/g, ' ').trim(); return line.length > STEP_LENGTH ? `${line.slice(0, STEP_LENGTH - 1)}…` : line; };

/**
 * Turns one person's chats into the state of each agent of the organization. Only their own chats are read, so the office never
 * shows another person's work. A turn waiting for the person's approval outranks anything else in that chat.
 */
export function officeState(agentKeys: string[], source: Source, waiting: Set<string>, now: Date): OfficeAgent[] {
  const known = new Set(agentKeys);
  const byAgent = new Map<string, OfficeSession[]>(agentKeys.map(key => [key, []]));
  const add = (key: string, entry: OfficeSession) => { if (known.has(key)) byAgent.get(key)!.push(entry); };
  const step = (runId: string, side: 'ceo' | 'worker') => {
    const found = source.steps.find(entry => entry.runId === runId && entry.agent === side && entry.kind === 'tool')
      ?? source.steps.find(entry => entry.runId === runId && entry.agent === side);
    return found ? short(found.text) : null;
  };
  const at = now.getTime();
  for (const session of source.sessions) {
    const runs = source.runs.filter(run => run.sessionId === session.id);
    const primary = runs.filter(run => run.parentRunId === null);
    const active = primary.find(run => run.status === 'running');
    const title = session.title;
    if (active) {
      const children = runs.filter(run => run.parentRunId === active.id && run.status === 'running');
      add(active.agentKey, { id: session.id, title, state: 'working', step: step(active.id, 'ceo'), since: active.startedAt,
        ...children.length ? { delegatingTo: [...new Set(children.map(child => child.agentKey))] } : {} });
      for (const child of children) add(child.agentKey, { id: session.id, title, state: 'working', step: step(active.id, 'worker') ?? short(`Working for ${active.agentKey}`), since: child.startedAt });
      continue;
    }
    if (waiting.has(session.id)) { add(session.agentKey, { id: session.id, title, state: 'waiting', step: 'Waiting for your approval', since: now.toISOString() }); continue; }
    const last = primary.filter(run => run.finishedAt).sort((left, right) => right.finishedAt!.localeCompare(left.finishedAt!))[0];
    if (!last) continue;
    const age = at - Date.parse(last.finishedAt!);
    if (last.status === 'failed' && !last.stopped && age <= STUCK_MS) add(last.agentKey, { id: session.id, title, state: 'stuck', step: 'The last turn failed', since: last.finishedAt! });
    else if (last.status === 'succeeded' && age <= DONE_MS) add(last.agentKey, { id: session.id, title, state: 'done', step: 'Finished', since: last.finishedAt! });
  }
  return agentKeys.map(key => {
    const sessions = byAgent.get(key)!.sort((left, right) => RANK[right.state] - RANK[left.state] || right.since.localeCompare(left.since));
    return { key, state: sessions[0]?.state ?? 'idle', sessions };
  });
}

export function registerOfficeRoutes(server: FastifyInstance, options: {
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<{ id: string; organizationId: string } | undefined>;
  agentKeys: (organizationId: string) => Promise<string[]>;
  source: (owner: { id: string; organizationId: string }, since: Date) => Promise<Source>;
  /** Chats of this person where a click is awaited: a local action or file transfer, or an artifact change. */
  waiting: (owner: { id: string; organizationId: string }) => string[];
  now: () => Date;
}) {
  server.get('/api/office', async (request, reply) => {
    const actor = await options.authorize(request, reply);
    if (!actor) return;
    const owner = { id: actor.id, organizationId: actor.organizationId };
    const now = options.now();
    const agents = officeState(await options.agentKeys(owner.organizationId), await options.source(owner, new Date(now.getTime() - STUCK_MS)), new Set(options.waiting(owner)), now);
    return reply.header('Cache-Control', 'private, no-store').send({ updatedAt: now.toISOString(), agents });
  });
}
