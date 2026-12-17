import { expect, it } from 'vitest';
import { DONE_MS, officeState, STUCK_MS } from '../../apps/api/src/office.ts';

const now = new Date('2026-12-16T12:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
const run = (extra: Partial<Parameters<typeof officeState>[1]['runs'][number]> & { id: string; sessionId: string }) =>
  ({ parentRunId: null, agentKey: 'ceo', status: 'running' as const, stopped: false, startedAt: ago(60_000), finishedAt: null, ...extra });

it('puts a primary agent to work in its chat, with its latest step, and its subagent beside it', () => {
  const agents = officeState(['ceo', 'designer', 'writer'], {
    sessions: [{ id: 's1', title: 'Landing page', agentKey: 'ceo' }],
    runs: [run({ id: 'r1', sessionId: 's1' }), run({ id: 'c1', sessionId: 's1', parentRunId: 'r1', agentKey: 'designer' })],
    steps: [
      { runId: 'r1', agent: 'worker', kind: 'tool', text: 'Workspace · npm run build' },
      { runId: 'r1', agent: 'ceo', kind: 'delegation', text: 'Delegated to designer: hero' },
      { runId: 'r1', agent: 'ceo', kind: 'tool', text: 'Read   package.json' },
    ],
  }, new Set(), now);
  expect(agents.find(agent => agent.key === 'ceo')).toMatchObject({ state: 'working', sessions: [{ id: 's1', title: 'Landing page', step: 'Read package.json', delegatingTo: ['designer'] }] });
  expect(agents.find(agent => agent.key === 'designer')).toMatchObject({ state: 'working', sessions: [{ id: 's1', step: 'Workspace · npm run build' }] });
  expect(agents.find(agent => agent.key === 'writer')).toEqual({ key: 'writer', state: 'idle', sessions: [] });
});

it('raises a hand for a chat that waits for approval, and outranks other chats of the same agent', () => {
  const agents = officeState(['ceo'], {
    sessions: [{ id: 'busy', title: 'Busy', agentKey: 'ceo' }, { id: 'ask', title: 'Needs you', agentKey: 'ceo' }],
    runs: [run({ id: 'r1', sessionId: 'busy' }), run({ id: 'r2', sessionId: 'ask', status: 'succeeded', finishedAt: ago(10 * 60_000) })],
    steps: [],
  }, new Set(['ask']), now);
  expect(agents[0]).toMatchObject({ state: 'waiting', sessions: [{ id: 'ask', state: 'waiting' }, { id: 'busy', state: 'working' }] });
});

it('shows a recent failure as stuck and a fresh success as done, then forgets them', () => {
  const state = (runs: ReturnType<typeof run>[]) => officeState(['ceo'], { sessions: [{ id: 's1', title: 'Chat', agentKey: 'ceo' }], runs, steps: [] }, new Set(), now)[0]!.state;
  expect(state([run({ id: 'r', sessionId: 's1', status: 'failed', finishedAt: ago(60_000) })])).toBe('stuck');
  expect(state([run({ id: 'r', sessionId: 's1', status: 'failed', finishedAt: ago(STUCK_MS + 1) })])).toBe('idle');
  // A run the person stopped is not a failure to worry about.
  expect(state([run({ id: 'r', sessionId: 's1', status: 'failed', stopped: true, finishedAt: ago(60_000) })])).toBe('idle');
  expect(state([run({ id: 'r', sessionId: 's1', status: 'succeeded', finishedAt: ago(30_000) })])).toBe('done');
  expect(state([run({ id: 'r', sessionId: 's1', status: 'succeeded', finishedAt: ago(DONE_MS + 1) })])).toBe('idle');
  // Only the latest turn counts: a success after a failure is not stuck.
  expect(state([run({ id: 'a', sessionId: 's1', status: 'failed', finishedAt: ago(120_000) }), run({ id: 'b', sessionId: 's1', status: 'succeeded', finishedAt: ago(60_000) })])).toBe('done');
});

it('ignores agents that are not in the organization any more', () => {
  const agents = officeState(['ceo'], { sessions: [{ id: 's1', title: 'Chat', agentKey: 'ceo' }], runs: [run({ id: 'r1', sessionId: 's1', agentKey: 'retired' })], steps: [] }, new Set(), now);
  expect(agents).toEqual([{ key: 'ceo', state: 'idle', sessions: [] }]);
});
