import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';
import type { AgentRunner, ClaudeEvent, RunInput } from '../../packages/runner/src/claude.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';
import { createRepositoryAccess } from '../../packages/runner/src/repository-access.ts';
import type { CommandRunner } from '../../packages/runner/src/command.ts';

type Script = (input: RunInput) => Promise<{ exitCode: number | null; failure: string | null; stopped?: boolean }>;

function scripted(events: ClaudeEvent[], result: { exitCode: number | null; failure: string | null } = { exitCode: 0, failure: null }): Script {
  return async ({ onEvent }) => { for (const event of events) onEvent(event); return result; };
}

describe('each person\'s access to the repositories of a project', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  let script: Script;
  const calls: RunInput[] = [];
  const runner: AgentRunner = { run: (input) => { calls.push(input); return script(input); } };
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Chat-Password-2026!';
  let sandboxAvailable = false;
  const settings = (agentRunner?: AgentRunner) => ({ connections: () => ({ access }), sandbox: async () => ({ available: sandboxAvailable, detail: 'test' }), databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-chat-key-not-real-credentials-only', bootstrapEmail: 'admin@arzov.local', bootstrapOrganization: { key: 'ARZ', name: 'Arzov' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, agentRunner,
    environment: (userId: string) => ({ env: { HOME: `/homes/${userId}`, PATH: '/bin' }, deniedPaths: ['/homes'] }), runRetryDelayMs: 1 });
  const headers = () => ({ origin, cookie });

  async function login(email: string, secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    calls.length = 0;
    sandboxAvailable = false;
    script = scripted([]);
    directory = await mkdtemp(join(tmpdir(), 'arz-access-test-'));
    app = await createApp(settings(runner));
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login('admin@arzov.local', initial);
    await app.inject({ method: 'POST', url: '/api/account/password', headers: headers(), payload: { currentPassword: initial, newPassword: password } });
    cookie = await login('admin@arzov.local', password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  const open = async (payload: object = { agentKey: 'ceo', harness: 'claude', model: 'sonnet' }) => app.inject({ method: 'POST', url: '/api/chat/sessions', headers: headers(), payload });
  const session = async () => (await open()).json().session as { id: string };
  const send = (id: string, payload: object) => app.inject({ method: 'POST', url: `/api/chat/sessions/${id}/messages`, headers: headers(), payload });
  const thread = async (id: string) => (await app.inject({ url: `/api/chat/sessions/${id}`, headers: headers() })).json();
  const settled = (id: string) => vi.waitFor(async () => {
    const current = await thread(id);
    expect(current.runs.some((run: { status: string }) => run.status === 'running')).toBe(false);
    return current;
  });

  /** GitHub, as the person sees it; one service per person, as the app keeps them. */
  let permissions: Record<string, string> = {};
  const gh: CommandRunner = async (_command, args) => {
    const answer = permissions[args[1]!.slice('repos/'.length)];
    return answer === undefined ? { code: 1, stdout: '', stderr: 'HTTP 502' } : answer === 'none' ? { code: 1, stdout: '', stderr: 'HTTP 404: Not Found' } : { code: 0, stdout: `${answer}\n` };
  };
  let access = createRepositoryAccess({ run: gh });
  beforeEach(() => { access = createRepositoryAccess({ run: gh }); });
  const repositoriesOf = async (key: string) => (await app.inject({ url: '/api/catalog', headers: headers() })).json().projects.find((project: { key: string }) => project.key === key).repositories.map((repository: { github: string }) => repository.github) as string[];

  it('reports what the person may do in every registered repository, refreshing on request', async () => {
    const [first, second] = await repositoriesOf('STG');
    permissions = { [first!]: 'true true', [second!]: 'none' };
    const response = await app.inject({ url: '/api/projects/access', headers: headers() });
    expect(response.statusCode).toBe(200);
    expect(response.json().access).toMatchObject({ [first!]: 'write', [second!]: 'none' });
    permissions[second!] = 'true false';
    expect((await app.inject({ url: '/api/projects/access', headers: headers() })).json().access[second!]).toBe('none');
    expect((await app.inject({ url: '/api/projects/access?refresh=true', headers: headers() })).json().access[second!]).toBe('read');
  });

  it('tells the agent which project repositories the person can push to, only read, or cannot reach', async () => {
    const [first, second] = await repositoriesOf('STG');
    permissions = { [first!]: 'true true', [second!]: 'none' };
    const { id } = (await app.inject({ method: 'POST', url: '/api/chat/sessions', headers: headers(), payload: { agentKey: 'ceo', harness: 'claude', model: 'sonnet', projectKey: 'STG' } })).json().session;
    script = scripted([]);
    await app.inject({ method: 'POST', url: `/api/chat/sessions/${id}/messages`, headers: headers(), payload: { body: 'Go', model: 'sonnet', effort: null } });
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    const args = calls[0]!.invocation.args;
    const prompt = args[args.indexOf('--append-system-prompt') + 1]!;
    expect(prompt).toMatch(new RegExp(`- ${first}.* — you can push`));
    expect(prompt).toMatch(new RegExp(`- ${second}.* — no access on GitHub: tell the person`));
  });

  it('answers 503 without the service, and needs a signed-in person', async () => {
    await app.close();
    app = await createApp({ ...settings(runner), connections: () => ({}) });
    expect((await app.inject({ url: '/api/projects/access', headers: headers() })).statusCode).toBe(503);
    expect((await app.inject({ url: '/api/projects/access', headers: { origin } })).statusCode).toBe(401);
  });
});
