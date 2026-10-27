import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';
import { createPersonalServices } from '../../apps/api/src/personal.ts';
import { adapters } from '../../packages/runner/src/adapters.ts';
import type { SpawnProcess } from '../../packages/runner/src/claude.ts';
import { adoptSharedLogins, createUserHomes } from '../../packages/runner/src/homes.ts';

let directory: string;
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'arz-personal-')); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

describe('one private runtime home per person', () => {
  it('points every CLI at the person\'s own home, privately, and rejects unsafe ids', async () => {
    const homes = createUserHomes(join(directory, 'users'), { PATH: '/bin', HOME: '/home/node', CLAUDE_CONFIG_DIR: '/home/node/.claude', SECRET: 'x' });
    const env = homes.env('user-1');
    const home = join(directory, 'users', 'user-1');
    expect(env).toEqual({ PATH: '/bin', HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude'), CODEX_HOME: join(home, '.codex'), GH_CONFIG_DIR: join(home, '.config/gh') });
    expect((await stat(home)).mode & 0o777).toBe(0o700);
    expect(homes.env('user-2').HOME).not.toBe(env.HOME);
    for (const unsafe of ['../root', '', 'a/b']) expect(() => homes.env(unsafe)).toThrow('Invalid user id');
  });

  it('hands the former shared logins to one person once, keeping anything they already have', async () => {
    const shared = join(directory, 'node');
    const claude = join(directory, 'claude-volume');
    const home = join(directory, 'users', 'admin');
    await mkdir(join(shared, '.codex'), { recursive: true });
    await writeFile(join(shared, '.codex', 'auth.json'), 'codex-login');
    await mkdir(join(shared, '.config/gh'), { recursive: true });
    await writeFile(join(shared, '.config/gh', 'hosts.yml'), 'shared-gh');
    await mkdir(claude, { recursive: true });
    await writeFile(join(claude, '.credentials.json'), 'claude-login');
    await mkdir(join(home, '.config/gh'), { recursive: true });
    await writeFile(join(home, '.config/gh', 'hosts.yml'), 'own-gh');
    expect(await adoptSharedLogins(shared, home, claude)).toEqual(['.claude', '.codex']);
    expect(await readFile(join(home, '.claude', '.credentials.json'), 'utf8')).toBe('claude-login');
    expect(await readFile(join(home, '.codex', 'auth.json'), 'utf8')).toBe('codex-login');
    expect(await readFile(join(home, '.config/gh', 'hosts.yml'), 'utf8')).toBe('own-gh');
    expect(await readdir(claude)).toEqual([]);
    expect(await readdir(join(shared, '.codex'))).toEqual([]);
    await writeFile(join(claude, '.credentials.json'), 'new-shared');
    expect(await adoptSharedLogins(shared, home, claude)).toEqual([]);
    expect(await readFile(join(home, '.claude', '.credentials.json'), 'utf8')).toBe('claude-login');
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
    const personal = createPersonalServices({ homes, owner: 'Arzov', spawn });
    expect(personal.connections('ana')).toBe(personal.connections('ana'));
    expect(personal.connections('ana')).not.toBe(personal.connections('ben'));
    await personal.connections('ana').codex!.status();
    await personal.connections('ben').claude!.status();
    expect(seen.at(-1)!.HOME).toBe(join(directory, 'users', 'ben'));
    expect(new Set(seen.slice(0, -1).map((env) => env.HOME))).toEqual(new Set([join(directory, 'users', 'ana')]));
    expect(await personal.connections('ana').opencode!.list()).toEqual([]);
    expect(personal.environment('ana')).toEqual({ env: homes.env('ana'), deniedPaths: [join(directory, 'users')] });
  });
});

describe('agent runs act with the sender\'s logins and cannot read other homes', () => {
  it('denies Claude file tools on the homes root and merges run variables over the personal environment', () => {
    const input = { model: 'sonnet', effort: null, sessionRef: 's1', resume: false, cwd: '/app', systemPrompt: 'S', workerPrompt: 'W', prompt: 'P', deniedPaths: ['/home/node/users/'] };
    const args = adapters.claude.invocation(input).args;
    expect(args.slice(args.indexOf('--disallowedTools'), args.indexOf('--disallowedTools') + 2)).toEqual(['--disallowedTools', 'Read(//home/node/users/**)']);
    expect(adapters.claude.invocation({ ...input, deniedPaths: [] }).args).not.toContain('--disallowedTools');
  });

  it('hands the bootstrap administrator the shared logins at startup', async () => {
    const adopt = vi.fn(async () => []);
    const app = await createApp({ databasePath: join(directory, 'app.sqlite'), configRoot: process.cwd(), baseUrl: 'http://localhost:3000', authSecret: 'synthetic-personal-key-not-real-credentials', bootstrapEmail: 'admin@arzov.local', bootstrapPasswordFile: join(directory, 'initial'), adoptSharedLogins: adopt });
    try { expect(adopt).toHaveBeenCalledWith(expect.stringMatching(/\S/)); }
    finally { await app.close(); }
  });
});
