import { expect, it } from 'vitest';
import { createLocalReviewRuntime } from '../../apps/api/src/local-review.ts';

it('consumes a pairing code once even when two claims overlap', async () => {
  const actor = { id: 'user', organizationId: 'org', role: 'admin' as const };
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const runtime = createLocalReviewRuntime({
    persistence: {} as never,
    localValidation: {} as never,
    now: () => new Date('2026-10-31T12:00:00Z'),
    resolveActor: async () => { await gate; return actor; },
  });
  const { code } = runtime.createPairing(actor);
  const tool = { available: true, version: null };
  const capabilities = { platform: 'darwin', arch: 'arm64', git: tool, githubCli: tool, docker: tool };
  const first = runtime.claim(code, capabilities);
  const second = runtime.claim(code, capabilities);
  const results = Promise.allSettled([first, second]);
  release();
  const settled = await results;
  expect(settled.filter(result => result.status === 'fulfilled')).toHaveLength(1);
  expect(settled.filter(result => result.status === 'rejected')).toHaveLength(1);
});

it('rejects a runner request if the device is revoked while membership is being checked', async () => {
  const actor = { id: 'user', organizationId: 'org', role: 'admin' as const };
  let wait = false;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const runtime = createLocalReviewRuntime({ persistence: {} as never, localValidation: {} as never,
    now: () => new Date('2026-10-31T12:00:00Z'), resolveActor: async () => { if (wait) await gate; return actor; } });
  const { code } = runtime.createPairing(actor);
  const tool = { available: true, version: null };
  const { token, device } = await runtime.claim(code, { platform: 'darwin', arch: 'arm64', git: tool, githubCli: tool, docker: tool });
  wait = true;
  const next = runtime.next(token);
  runtime.revoke(actor, device.id);
  release();
  await expect(next).rejects.toMatchObject({ statusCode: 401 });
});
