import { expect, it } from 'vitest';
import { adapters } from '../../packages/runner/src/adapters.ts';

const input = { model: 'sonnet', effort: null, sessionRef: 'session', resume: false, cwd: '/run', prompt: 'Inspect screenshot', systemPrompt: 'Instructions', subagents: [], attachments: [{ id: 'file', name: 'shot.png', path: '/run/attachments/input/file/shot.png', mime: 'image/png', kind: 'image' as const, base64: 'AAAA' }] };

it('sends Claude images as JSONL user input, not a path-only mention', () => {
  const invocation = adapters.claude.invocation(input);
  expect(invocation.args).toEqual(expect.arrayContaining(['--input-format', 'stream-json']));
  const record = JSON.parse(invocation.stdin.trim());
  expect(record.message.content).toEqual(expect.arrayContaining([{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } }]));
});
it('adds Codex native images at the correct fresh and resumed command level', () => {
  const fresh = adapters.codex.invocation({ ...input, model: 'default' });
  expect(fresh.args).toEqual(expect.arrayContaining(['--image', input.attachments[0]!.path]));
  const resumed = adapters.codex.invocation({ ...input, model: 'default', resume: true });
  expect(resumed.args.indexOf('--image')).toBeGreaterThan(resumed.args.indexOf('resume'));
});
it('uses installed OpenCode file input before its prompt delimiter', () => {
  const invocation = adapters.opencode.invocation({ ...input, model: 'opencode/example' });
  expect(invocation.args).toEqual(expect.arrayContaining(['--file', input.attachments[0]!.path]));
  expect(invocation.args.indexOf('--file')).toBeLessThan(invocation.args.indexOf('--'));
});
