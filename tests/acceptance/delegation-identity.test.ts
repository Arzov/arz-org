import { describe, expect, it } from 'vitest';
import { inheritRuntimeSelection } from '../../packages/domain/src/runtime-selection.ts';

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
