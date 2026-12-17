import type { Layout } from './layout';

export type OfficeState = 'waiting' | 'working' | 'stuck' | 'done' | 'idle';
export interface OfficeSession { id: string; title: string; state: Exclude<OfficeState, 'idle'>; step: string | null; since: string; delegatingTo?: string[] }
export interface OfficeAgent { key: string; state: OfficeState; sessions: OfficeSession[] }

export type Pose = 'stand' | 'sit';
/** `type`: typing at the desk; `hand`: a raised hand with "!"; `sweat`: stuck; `cheer`: a one-off celebration. */
export type Effect = 'type' | 'hand' | 'sweat' | 'cheer' | 'coffee' | null;
export interface Intent { target: [number, number] | null; pose: Pose; effect: Effect; wander: boolean }

/**
 * Where an agent goes for its state. Working, stuck and celebrating agents stay at their desk; one that waits for the person
 * queues at the approvals board; an idle one wanders between the lounge spots (picked by the engine, as `wander`).
 * `queue` is this agent's place among the waiting ones, so they line up instead of standing on each other.
 */
export function intentFor(state: OfficeState, layout: Layout, key: string, queue = 0): Intent {
  const desk = layout.desks.get(key);
  const seat = desk?.seat ?? null;
  switch (state) {
    case 'working': return { target: seat, pose: 'sit', effect: 'type', wander: false };
    case 'stuck': return { target: seat, pose: 'sit', effect: 'sweat', wander: false };
    case 'done': return { target: seat, pose: 'stand', effect: 'cheer', wander: false };
    case 'waiting': return { target: layout.approval[queue % layout.approval.length] ?? seat, pose: 'stand', effect: 'hand', wander: false };
    default: return { target: null, pose: 'stand', effect: null, wander: true };
  }
}

/** Reserve a free destination before walking. Only coffee trips use the tile at the espresso machine. */
export function breakSpot(places: Layout['idle'], taken: Set<number>, coffee: boolean, roll: number) {
  const free = places.flatMap((place, i) => !!place.coffee === coffee && !taken.has(i) ? [i] : []);
  return free[Math.floor(roll * free.length)] ?? null;
}

/** A short line for an agent's tag and panel: what it does now, in plain words. */
export function describe(agent: OfficeAgent | undefined, names: (key: string) => string): string {
  if (!agent || agent.state === 'idle') return 'Not working in any of your chats right now.';
  const top = agent.sessions[0]!;
  if (agent.state === 'waiting') return 'Waiting for your approval';
  if (agent.state === 'stuck') return 'Stuck: the last turn failed';
  if (agent.state === 'done') return 'Just finished';
  if (top.delegatingTo?.length) return `Delegating to ${top.delegatingTo.map(names).join(', ')}`;
  return top.step ?? 'Working';
}
