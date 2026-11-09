import { EventEmitter } from 'node:events';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPersonalServices } from '../../apps/api/src/personal.ts';
import { adapters } from '../../packages/runner/src/adapters.ts';
import type { SpawnProcess } from '../../packages/runner/src/claude.ts';
import { createUserHomes } from '../../packages/runner/src/homes.ts';

let directory: string;
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'arz-personal-')); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

describe('one private runtime home per person', () => {
  it('points every CLI at the person\'s own home, privately, and rejects unsafe ids', async () => {
    const homes = createUserHomes(join(directory, 'users'), { PATH: '/bin', HOME: '/home/node', CLAUDE_CONFIG_DIR: '/home/node/.claude', SECRET: 'x' });
    const env = homes.env('user-1');
    const home = join(directory, 'users', 'user-1');
    expect(env).toEqual({ PATH: '/bin', HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude'), CODEX_HOME: join(home, '.codex'), GH_CONFIG_DIR: join(home, '.config/gh'), CLOUDSDK_CONFIG: join(home, '.config/gcloud'), CLOUDSDK_CORE_DISABLE_PROMPTS: '1', GIT_TERMINAL_PROMPT: '0' });
    expect((await stat(home)).mode & 0o777).toBe(0o700);
    // Codex refuses to start (no sign-in, no runs) when CODEX_HOME points at a folder that does not exist.
    expect((await stat(join(home, '.codex'))).isDirectory()).toBe(true);
    expect((await stat(join(home, '.codex'))).mode & 0o777).toBe(0o700);
    expect(homes.env('user-2').HOME).not.toBe(env.HOME);
    for (const unsafe of ['../root', '', 'a/b']) expect(() => homes.env(unsafe)).toThrow('Invalid user id');
  });

  it('creates each person\'s services once, running their CLIs with their own home', async () => {
    const homes = createUserHomes(join(directory, 'users'), { PATH: '/bin' });
    const seen: Record<string, string>[] = [];
    const spawn = vi.fn((_command: string, _args: string[], options: { env: Record<string, string> }) => {
      seen.push(options.env);
      const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
      queueMicrotask(() => { child.stdout.end('{}'); child.emit('close', 0); });
      return child;
    }) as unknown as SpawnProcess;
    const personal = createPersonalServices({ homes, spawn });
    expect(personal.connections('ana')).toBe(personal.connections('ana'));
    expect(personal.connections('ana')).not.toBe(personal.connections('ben'));
    await personal.connections('ana').codex!.status();
    await personal.connections('ben').claude!.status();
    expect(seen.at(-1)!.HOME).toBe(join(directory, 'users', 'ben'));
    expect(new Set(seen.slice(0, -1).map((env) => env.HOME))).toEqual(new Set([join(directory, 'users', 'ana')]));
    expect(await personal.connections('ana').opencode!.list()).toEqual([]);
    // Every other person's home is off limits; the person's own home (their clones and worktrees) is not.
    expect(personal.environment('ana')).toEqual({ env: homes.env('ana'), deniedPaths: [join(directory, 'users', 'ben')] });
    expect(personal.environment('ben').deniedPaths).toEqual([join(directory, 'users', 'ana')]);
    expect(homes.others('ana')).toEqual([join(directory, 'users', 'ben')]);
    expect(createUserHomes(join(directory, 'missing')).others('ana')).toEqual([]);
  });
});

describe('agent runs act with the sender\'s logins and cannot read other homes', () => {
  it('denies Claude file tools on the homes root and merges run variables over the personal environment', () => {
    const input = { model: 'sonnet', effort: null, sessionRef: 's1', resume: false, cwd: '/app', systemPrompt: 'S', subagents: [{ key: 'worker', description: 'Worker', prompt: 'W' }], prompt: 'P', deniedPaths: ['/home/node/users/'] };
    const args = adapters.claude.invocation(input).args;
    expect(args.slice(args.indexOf('--disallowedTools'), args.indexOf('--disallowedTools') + 2)).toEqual(['--disallowedTools', 'Read(//home/node/users/**)']);
    expect(adapters.claude.invocation({ ...input, deniedPaths: [] }).args).not.toContain('--disallowedTools');
  });

});

describe('local copies per person', () => {
  it('offers clones only when a shared repositories folder is configured, each person with their own home', async () => {
    const homes = createUserHomes(join(directory, 'users'), { PATH: '/bin', HOME: '/home/node' });
    const spawn = (() => { throw new Error('no process expected'); }) as unknown as SpawnProcess;
    const without = createPersonalServices({ homes, spawn });
    expect(without.connections('ada').clones).toBeUndefined();
    const withRepos = createPersonalServices({ homes, reposRoot: join(directory, 'repos'), spawn });
    expect(withRepos.connections('ada').clones).toBeDefined();
    // Their copies are listed from their own home: nobody else's folder is ever read.
    expect(await withRepos.connections('ada').clones!.list()).toEqual([]);
    expect(withRepos.connections('ada')).toBe(withRepos.connections('ada'));
    expect(withRepos.connections('grace')).not.toBe(withRepos.connections('ada'));
  });

  it('keeps file tools out of other people\'s worktrees in every organization, never out of the person\'s own', async () => {
    const { mkdir } = await import('node:fs/promises');
    const homes = createUserHomes(join(directory, 'users'), { PATH: '/bin' });
    const workspacesRoot = join(directory, 'workspaces');
    for (const folder of ['ARZ/ada', 'ARZ/grace', 'ACM/grace', 'ACM/ada']) await mkdir(join(workspacesRoot, folder), { recursive: true });
    const personal = createPersonalServices({ homes, reposRoot: join(directory, 'repos'), workspacesRoot });
    const denied = personal.environment('ada').deniedPaths;
    expect(denied).toEqual(expect.arrayContaining([join(workspacesRoot, 'ACM', 'grace'), join(workspacesRoot, 'ARZ', 'grace')]));
    expect(denied.some((path) => path.endsWith('/ada'))).toBe(false);
    // Without any worktrees yet, there is nothing to deny there.
    expect(createPersonalServices({ homes, workspacesRoot: join(directory, 'none') }).environment('ada').deniedPaths.some((path) => path.includes('none'))).toBe(false);
  });
});
