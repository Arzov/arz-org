import { describe, expect, it } from 'vitest';
import { inheritRuntimeSelection } from '../../packages/domain/src/runtime-selection.ts';
import { buildCommitAttribution } from '../../packages/domain/src/commit-attribution.ts';

describe('logical agents inherit the initiating runtime selection', () => {
  const selection = { harness: 'codex' as const, model: 'account-available-model', accountRef: 'private-account-ref', conversationId: 'conversation-1' };
  it('copies and freezes runtime/model/account provenance without a provider-specific Worker', () => {
    const inherited = inheritRuntimeSelection(selection, ['codex', 'claude', 'opencode']);
    expect(inherited).toEqual({ ...selection, origin: 'inherited' });
    expect(inherited).not.toBe(selection);
    expect(Object.isFrozen(inherited)).toBe(true);
    expect(selection).not.toHaveProperty('origin');
  });
  it('fails rather than silently selecting another harness, model or account', () => {
    expect(() => inheritRuntimeSelection(selection, ['claude'])).toThrow();
    for (const key of ['model', 'accountRef', 'conversationId'] as const) expect(() => inheritRuntimeSelection({ ...selection, [key]: '' }, ['codex'])).toThrow();
    expect(() => inheritRuntimeSelection({ ...selection, harness: 'unknown' as 'codex' }, ['codex'])).toThrow();
  });
});

describe('managed Git attribution without borrowing collaborator credentials', () => {
  const input = {
    actor: { id: 'user-123', displayName: 'Franco Barrientos' },
    service: { name: 'Arzov Automation', email: 'synthetic-bot@arzov.com', verified: true },
    taskRef: 'ARZ-7', agentKey: 'worker', runRef: 'run-123',
  };
  it('separates visible human authorship from the service committer and stable provenance', () => {
    const result = buildCommitAttribution(input);
    expect(result.env).toEqual({ GIT_AUTHOR_NAME: 'Franco Barrientos via Arzov Control', GIT_AUTHOR_EMAIL: input.service.email, GIT_COMMITTER_NAME: input.service.name, GIT_COMMITTER_EMAIL: input.service.email });
    expect(result.trailers).toEqual(['Arzov-Actor: user-123', 'Arzov-Task: ARZ-7', 'Arzov-Agent: worker', 'Arzov-Run: run-123']);
    expect(result).not.toHaveProperty('command');
  });
  it('rejects unverified/noncorporate service identities and header/trailer injection', () => {
    expect(() => buildCommitAttribution({ ...input, service: { ...input.service, verified: false } })).toThrow();
    expect(() => buildCommitAttribution({ ...input, service: { ...input.service, email: 'person@example.com' } })).toThrow();
    expect(() => buildCommitAttribution({ ...input, actor: { ...input.actor, displayName: 'Name\nInjected: value' } })).toThrow();
    expect(() => buildCommitAttribution({ ...input, taskRef: 'ARZ-7\nForged: yes' })).toThrow();
    expect(() => buildCommitAttribution({ ...input, actor: { ...input.actor, id: '' } })).toThrow();
    expect(() => buildCommitAttribution({ ...input, agentKey: 'bad agent reference' })).toThrow();
    expect(() => buildCommitAttribution({ ...input, service: { ...input.service, name: 'Bad <name>' } })).toThrow();
  });
});
