import { expect, it } from 'vitest';
import { displayLabel } from '../../apps/web/src/RuntimePicker.tsx';

it('drops the provider prefix and title-cases raw model ids', () => {
  expect(displayLabel('opencode/big-pickle', 'opencode/big-pickle')).toBe('Big Pickle');
  expect(displayLabel('opencode-go/kimi-k2', 'opencode-go/kimi-k2')).toBe('Kimi K2');
  expect(displayLabel('opus', 'opus')).toBe('Opus');
  expect(displayLabel('sonnet', 'sonnet')).toBe('Sonnet');
});

it('keeps a provider display name that is already formatted', () => {
  expect(displayLabel('gpt-5-codex', 'GPT-5-Codex')).toBe('GPT-5-Codex');
});
