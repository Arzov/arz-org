import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { detectWebStack, readWebMetadata } from '../../apps/local-runner/src/stack.ts';
import { isLoopbackPreviewUrl, validateLocalReviewPlan } from '../../packages/domain/src/local-review.ts';

const packageJson = (extra: object = {}) => JSON.stringify({
  name: 'sample-web', version: '1.0.0', packageManager: 'pnpm@10.14.0', engines: { node: '24.x' },
  dependencies: { vite: '^8.0.0' }, scripts: { dev: 'vite' }, ...extra,
});

afterEach(async () => { await rm(join(tmpdir(), 'arz-local-stack-test'), { recursive: true, force: true }); });

it('detects only a pinned pnpm/Vite profile and returns fixed argv, never the repository dev script', () => {
  const result = detectWebStack({ packageJson: packageJson({ scripts: { dev: 'node -e "steal-home"' } }), pnpmLock: 'lockfileVersion: 9.0' });
  expect(result).toEqual({
    profile: 'node-pnpm-vite', nodeVersion: '24.11.1', packageManagerVersion: '10.14.0', port: 5173,
    installArgs: ['corepack', 'pnpm@10.14.0', 'install', '--frozen-lockfile', '--ignore-scripts'],
    startArgs: ['corepack', 'pnpm@10.14.0', 'exec', 'vite', '--host', '0.0.0.0', '--port', '5173', '--strictPort'],
  });
});

it('refuses unlocked, unsupported, monorepo and invalid project metadata', () => {
  expect(() => detectWebStack({ packageJson: packageJson(), pnpmLock: '' })).toThrow(/pnpm lockfile/i);
  expect(() => detectWebStack({ packageJson: JSON.stringify({ packageManager: 'npm@11.0.0', dependencies: { vite: '8' } }), pnpmLock: 'lockfileVersion: 9' })).toThrow(/pnpm/i);
  expect(() => detectWebStack({ packageJson: JSON.stringify({ packageManager: 'pnpm@10.14.0', engines: { node: '20.x' }, dependencies: { vite: '8' } }), pnpmLock: 'lockfileVersion: 9' })).toThrow(/node/i);
  expect(() => detectWebStack({ packageJson: JSON.stringify({ packageManager: 'pnpm@10.14.0', engines: { node: '24.x' }, dependencies: { vite: '8' } }), pnpmLock: 'lockfileVersion: 9', workspace: true })).toThrow(/workspace/i);
  expect(() => detectWebStack({ packageJson: '{bad json', pnpmLock: 'lockfileVersion: 9' })).toThrow(/package\.json/i);
});

it('reads only regular metadata files and rejects symlinked project manifests', async () => {
  const root = await mkdtemp(join(tmpdir(), 'arz-local-stack-test-'));
  const outside = join(root, 'outside.json');
  const project = join(root, 'project');
  await writeFile(outside, packageJson());
  await mkdir(project);
  await symlink(outside, join(project, 'package.json'));
  await writeFile(join(project, 'pnpm-lock.yaml'), 'lockfileVersion: 9');
  await expect(readWebMetadata(project)).rejects.toThrow(/regular file|symlink/i);
  await rm(root, { recursive: true, force: true });
});

it('validates the plan against the pinned revision and rejects a mismatched runtime', () => {
  const plan = detectWebStack({ packageJson: packageJson(), pnpmLock: 'lockfileVersion: 9.0' });
  const sha = 'a'.repeat(40);
  expect(validateLocalReviewPlan({ ...plan, sourceSha: sha }, sha)).toEqual({ ...plan, sourceSha: sha });
  expect(() => validateLocalReviewPlan({ ...plan, sourceSha: sha, nodeVersion: '22.0.0' }, sha)).toThrow(/node/i);
  expect(() => validateLocalReviewPlan({ ...plan, sourceSha: sha }, 'not-a-sha')).toThrow(/revision/i);
  expect(() => validateLocalReviewPlan({ ...plan, sourceSha: 'b'.repeat(40) }, sha)).toThrow(/revision/i);
  expect(() => validateLocalReviewPlan({ ...plan, sourceSha: sha, installArgs: ['pnpm', 'install'] }, sha)).toThrow(/commands/i);
});

it('accepts only a plain loopback preview address', () => {
  for (const value of ['http://127.0.0.1:5173', 'http://localhost:3000', 'http://[::1]:8080']) expect(isLoopbackPreviewUrl(value)).toBe(true);
  for (const value of ['https://127.0.0.1:5173', 'http://0.0.0.0:5173', 'http://user:pass@127.0.0.1:5173', 'http://127.0.0.1:80',
    'http://127.0.0.1:5173/?q=1', 'http://127.0.0.1:5173/#fragment', 'http://127.0.0.1:5173/path', 'http://example.com:5173', 'not a url']) expect(isLoopbackPreviewUrl(value)).toBe(false);
});
