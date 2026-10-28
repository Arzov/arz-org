import type { CommandRunner } from './command.ts';

export interface GitIdentityView { name: string; email: string; from: 'github' | 'custom' }
export class IdentityError extends Error {
  constructor(public readonly statusCode: 400 | 503, message: string) { super(message); }
}

const NAME = /^[^\n\r<>]{1,100}$/;
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
/** Which GitHub account the identity was taken from; another account replaces it, the person's own changes stay. */
const SOURCE = 'arzov-org.github-login';
/** Whether the identity is the GitHub account's or the person's own choice. */
const ORIGIN = 'arzov-org.identity';
/** What the app used to impose on everyone: replaced once by the person's own identity. */
const legacy = (name: string, email: string) => name.endsWith(' via Arzov Org') && email.endsWith('@users.noreply.github.com');

/**
 * The person's Git identity (their global git config, in their own home). It comes from the GitHub account they connect:
 * profile name, primary verified email, else the public email, else GitHub's private noreply address. After that it is
 * theirs to change, by hand or through their agent, and the app never writes over it.
 */
export function createGitIdentity(options: { run: CommandRunner }) {
  const { run } = options;
  const read = async (key: string) => {
    const result = await run('git', ['config', '--global', '--get', key]);
    return result?.code === 0 ? result.stdout.trim() : '';
  };
  const write = (key: string, value: string) => run('git', ['config', '--global', key, value]);

  async function github() {
    const user = await run('gh', ['api', 'user', '--jq', '[.id, .login, (.name // ""), (.email // "")] | @tsv']);
    const [id, login, name, email] = (user?.code === 0 ? user.stdout.replace(/\n$/, '') : '').split('\t');
    if (!id || !login) throw new IdentityError(503, 'Connect GitHub in Connectors first.');
    // The primary address needs the user:email scope; logins made before it was requested fall back quietly.
    const emails = await run('gh', ['api', 'user/emails', '--jq', 'map(select(.primary and .verified))[0].email // ""']);
    const primary = emails?.code === 0 ? emails.stdout.trim() : '';
    return { login, name: name?.trim() || login, email: primary || email?.trim() || `${id}+${login}@users.noreply.github.com` };
  }

  async function get(): Promise<GitIdentityView | null> {
    const [name, email] = [await read('user.name'), await read('user.email')];
    if (!name || !email) return null;
    return { name, email, from: await read(ORIGIN) === 'github' && !legacy(name, email) ? 'github' : 'custom' };
  }

  return {
    get,
    /** Takes the connected GitHub account's identity unless the person already chose one for this same account. */
    async adopt(): Promise<GitIdentityView> {
      const account = await github();
      const [name, email, source] = [await read('user.name'), await read('user.email'), await read(SOURCE)];
      if (source !== account.login) await write(SOURCE, account.login);
      if (name && email && !legacy(name, email) && (!source || source === account.login)) return (await get())!;
      await write('user.name', account.name);
      await write('user.email', account.email);
      await write(ORIGIN, 'github');
      return { name: account.name, email: account.email, from: 'github' };
    },
    /** The person's own choice, by hand or through their agent. */
    async set(input: { name: string; email: string }): Promise<GitIdentityView> {
      const name = input.name.trim();
      const email = input.email.trim();
      if (!NAME.test(name)) throw new IdentityError(400, 'Use a name of up to 100 characters, without line breaks or angle brackets.');
      if (email.length > 254 || !EMAIL.test(email)) throw new IdentityError(400, 'Use a valid email address.');
      await write('user.name', name);
      await write('user.email', email);
      await write(ORIGIN, 'custom');
      return { name, email, from: 'custom' };
    },
  };
}
