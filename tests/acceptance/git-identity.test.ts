import { describe, expect, it } from 'vitest';
import { createGitIdentity, IdentityError } from '../../packages/runner/src/git-identity.ts';
import type { CommandRunner } from '../../packages/runner/src/command.ts';

/** A pretend `git` (a global config held in memory) and `gh` (one GitHub account, optionally without the user:email scope). */
function fakes(account: { id?: number; login?: string; name?: string; email?: string; primary?: string | null; connected?: boolean } = {}, config: Record<string, string> = {}) {
  const github = { id: 42, login: 'octo-dev', name: 'Ada Lovelace', email: '', primary: 'ada@company.example' as string | null, connected: true, ...account };
  const writes: string[] = [];
  const run: CommandRunner = async (command, args) => {
    if (command === 'gh' && args[1] === 'user') return github.connected ? { code: 0, stdout: [github.id, github.login, github.name, github.email].join('\t') + '\n' } : { code: 1, stdout: '', stderr: 'gh auth login' };
    if (command === 'gh' && args[1] === 'user/emails') return github.primary === null ? { code: 1, stdout: '', stderr: 'HTTP 404: needs the user:email scope' } : { code: 0, stdout: `${github.primary}\n` };
    if (command !== 'git' || args[0] !== 'config' || args[1] !== '--global') return null;
    if (args[2] === '--get') return config[args[3]!] === undefined ? { code: 1, stdout: '' } : { code: 0, stdout: `${config[args[3]!]}\n` };
    config[args[2]!] = args[3]!;
    writes.push(`${args[2]}=${args[3]}`);
    return { code: 0, stdout: '' };
  };
  return { identity: createGitIdentity({ run }), config, writes, github };
}

describe('git identity: the person\'s own GitHub account, changeable afterwards', () => {
  it('takes name and primary verified email from the connected GitHub account, with no product branding', async () => {
    const { identity, config } = fakes();
    expect(await identity.adopt()).toEqual({ name: 'Ada Lovelace', email: 'ada@company.example', from: 'github' });
    expect(config).toMatchObject({ 'user.name': 'Ada Lovelace', 'user.email': 'ada@company.example', 'arzov-org.github-login': 'octo-dev' });
    expect(config['user.name']).not.toMatch(/Arzov Org/);
  });

  it('falls back to the public email, then to the private noreply address, and to the login as the name', async () => {
    expect(await fakes({ primary: null, email: 'public@example.com' }).identity.adopt()).toMatchObject({ email: 'public@example.com' });
    expect(await fakes({ primary: null, name: '' }).identity.adopt()).toEqual({ name: 'octo-dev', email: '42+octo-dev@users.noreply.github.com', from: 'github' });
    expect(await fakes({ primary: '' }).identity.adopt()).toMatchObject({ email: '42+octo-dev@users.noreply.github.com' });
  });

  it('never overwrites an identity the person changed, but follows a different GitHub account and replaces the old product default', async () => {
    const { identity, config, writes } = fakes();
    await identity.adopt();
    await identity.set({ name: 'Ada L.', email: 'ada@arzov.example' });
    writes.length = 0;
    expect(await identity.adopt()).toEqual({ name: 'Ada L.', email: 'ada@arzov.example', from: 'custom' });
    expect(writes).toEqual([]);
    // Connecting another GitHub account takes that account's identity.
    const other = fakes({ login: 'grace', id: 7, name: 'Grace Hopper', primary: 'grace@navy.example' }, config);
    expect(await other.identity.adopt()).toEqual({ name: 'Grace Hopper', email: 'grace@navy.example', from: 'github' });
    // The identity the app used to impose is replaced once; anything else set before connecting is kept.
    const legacy = fakes({}, { 'user.name': 'Ada via Arzov Org', 'user.email': '42+octo-dev@users.noreply.github.com' });
    expect(await legacy.identity.adopt()).toMatchObject({ name: 'Ada Lovelace', from: 'github' });
    const own = fakes({}, { 'user.name': 'Me', 'user.email': 'me@example.com' });
    expect(await own.identity.adopt()).toEqual({ name: 'Me', email: 'me@example.com', from: 'custom' });
    expect(own.config['arzov-org.github-login']).toBe('octo-dev');
  });

  it('reads the identity without GitHub, validates changes, and says when GitHub is not connected', async () => {
    const { identity } = fakes({ connected: false });
    expect(await identity.get()).toBeNull();
    await expect(identity.adopt()).rejects.toMatchObject({ statusCode: 503 });
    expect(await identity.set({ name: '  Ada  ', email: ' ada@example.com ' })).toEqual({ name: 'Ada', email: 'ada@example.com', from: 'custom' });
    expect(await identity.get()).toEqual({ name: 'Ada', email: 'ada@example.com', from: 'custom' });
    for (const bad of [{ name: '', email: 'a@b.co' }, { name: 'A\nB', email: 'a@b.co' }, { name: 'A <b>', email: 'a@b.co' }, { name: 'A', email: 'not-an-email' }, { name: 'A', email: 'a b@c.co' }, { name: 'x'.repeat(101), email: 'a@b.co' }]) {
      await expect(identity.set(bad)).rejects.toBeInstanceOf(IdentityError);
    }
  });
});
