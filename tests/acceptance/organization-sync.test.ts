import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, type AppOptions } from '../../apps/api/src/app.ts';
import { loadConfiguration } from '../../packages/configuration/src/index.ts';
import type { AgentRunner, RunInput } from '../../packages/runner/src/claude.ts';
import { gitRun, type GitEnv, type GitRun } from '../../packages/runner/src/git.ts';
import { addAgent, addProject, commitAll, git, originRepository } from '../organization-fixture.ts';

describe('organization configuration from the central repository', () => {
  let directory: string;
  let origin: Awaited<ReturnType<typeof originRepository>>;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  let branch: string;
  let run: GitRun;
  const environments: GitEnv[] = [];
  const calls: RunInput[] = [];
  const runner: AgentRunner = { run: async (input) => { calls.push(input); return { exitCode: 0, failure: null }; } };
  const site = 'http://localhost:3000';
  const password = 'Synthetic-Organization-Password-2026!';
  const headers = () => ({ origin: site, cookie });
  const checkout = () => join(directory, 'data/orgs/arzov/central');
  const settings = (): AppOptions => ({
    databasePath: join(directory, 'app.sqlite'), configRoot: process.cwd(), baseUrl: site, authSecret: 'synthetic-organization-key-not-real-only',
    bootstrapEmail: 'admin@arzov.local', bootstrapPasswordFile: join(directory, 'initial'), agentRunner: runner,
    organization: { directory: join(directory, 'data/orgs'), repository: origin.url, branch, run: (args, options) => run(args, options), gitEnv: (user) => {
      const env = { GH_CONFIG_DIR: `/synthetic/${user.email}` };
      environments.push(env);
      return env;
    } },
  });
  const status = async () => (await app.inject({ url: '/api/organization', headers: headers() })).json();
  const sync = () => app.inject({ method: 'POST', url: '/api/organization/sync', headers: headers(), payload: {} });

  async function login(email: string, secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin: site }, payload: { email, password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  async function start() {
    app = await createApp(settings());
    cookie = await login('admin@arzov.local', password);
  }
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'arz-organization-test-'));
    origin = await originRepository(join(directory, 'origin'));
    branch = 'dev';
    run = gitRun;
    environments.length = 0;
    calls.length = 0;
    app = await createApp(settings());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login('admin@arzov.local', initial);
    await app.inject({ method: 'POST', url: '/api/account/password', headers: headers(), payload: { currentPassword: initial, newPassword: password } });
    cookie = await login('admin@arzov.local', password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('starts from the image configuration as not synced, then syncs the tracked branch with the admin login', async () => {
    const image = await loadConfiguration(process.cwd());
    expect(await status()).toEqual({
      repository: 'file://' + origin.directory, branch: 'dev', commit: null, revision: image.revision, status: 'not-synced', lastSyncAt: null, lastAttemptAt: null, error: null, configured: true,
    });
    const synced = await sync();
    expect(synced.statusCode).toBe(200);
    expect(synced.json().organization).toMatchObject({ status: 'ok', commit: origin.commit, revision: image.revision, error: null, lastSyncAt: expect.any(String) });
    expect(environments).toEqual([{ GH_CONFIG_DIR: '/synthetic/admin@arzov.local' }]);
    expect(git(checkout(), 'rev-parse', 'HEAD')).toBe(origin.commit);
  });

  it('accepts any valid change from the repository, records it and applies it without restart', async () => {
    await sync();
    await addAgent(origin.directory, { key: 'reviewer', name: 'Reviewer', reportsTo: 'ceo' });
    await addProject(origin.directory, { key: 'website', name: 'Website', acronym: 'WEB', repositories: [{ github: 'Arzov/web-site', layer: 'Website', purpose: 'Public site.' }] });
    const next = commitAll(origin.directory, 'Add reviewer and website');
    const before = (await app.inject({ url: '/api/catalog', headers: headers() })).json().revision;
    const synced = await sync();
    expect(synced.statusCode).toBe(200);
    const catalog = (await app.inject({ url: '/api/catalog', headers: headers() })).json();
    expect(catalog.agents.map((agent: { key: string }) => agent.key)).toEqual(['ceo', 'reviewer', 'worker']);
    expect(catalog.projects.map((project: { key: string }) => project.key)).toEqual(['arzov', 'streeling', 'website']);
    expect(synced.json().organization).toMatchObject({ commit: next, revision: catalog.revision, status: 'ok' });
    expect(catalog.revision).not.toBe(before);
    // Agent instructions are read from the active checkout.
    const reviewer = await app.inject({ url: '/api/agents/reviewer', headers: headers() });
    expect(reviewer.json().instructions).toBe('# Reviewer\n\nReviewer instructions.');
    // New projects get their own task counter.
    const task = await app.inject({ method: 'POST', url: '/api/tasks', headers: headers(), payload: { title: 'Launch', projectKey: 'website', repositories: ['web-site'] } });
    expect(task.json().task.identifier).toBe('WEB-1');
  });

  it('runs agents in the active checkout once synced', async () => {
    const open = async () => (await app.inject({ method: 'POST', url: '/api/chat/sessions', headers: headers(), payload: { agentKey: 'ceo', harness: 'claude', model: 'sonnet' } })).json().session.id as string;
    const message = async (id: string) => app.inject({ method: 'POST', url: `/api/chat/sessions/${id}/messages`, headers: headers(), payload: { body: 'Hello', model: 'sonnet' } });
    await message(await open());
    await sync();
    const agentsFile = join(origin.directory, 'agents/ceo/AGENTS.md');
    await writeFile(agentsFile, `${await readFile(agentsFile, 'utf8')}\nSynced marker instruction.\n`);
    commitAll(origin.directory, 'Change CEO instructions');
    await sync();
    await message(await open());
    await expect.poll(() => calls.length).toBe(2);
    expect(calls[0]!.invocation.cwd).toBe(process.cwd());
    expect(calls[1]!.invocation.cwd).toBe(checkout());
    expect(calls[1]!.invocation.args.join(' ')).toContain('Synced marker instruction.');
  });

  it('keeps the last good configuration and checkout when the repository becomes invalid', async () => {
    await sync();
    const good = (await app.inject({ url: '/api/catalog', headers: headers() })).json();
    await writeFile(join(origin.directory, 'organization/organization.yaml'), 'key: [');
    commitAll(origin.directory, 'Break organization');
    const failed = await sync();
    expect(failed.statusCode).toBe(422);
    expect(failed.json().error).toMatch(/^The organization configuration at [a-f0-9]{7} is invalid: Invalid YAML/);
    expect(failed.json().organization).toMatchObject({ status: 'error', commit: origin.commit, revision: good.revision, lastAttemptAt: expect.any(String) });
    expect((await app.inject({ url: '/api/catalog', headers: headers() })).json()).toEqual(good);
    expect(git(checkout(), 'rev-parse', 'HEAD')).toBe(origin.commit);
    expect((await app.inject({ url: '/api/agents/worker', headers: headers() })).statusCode).toBe(200);
  });

  it('reports schema errors concisely', async () => {
    await writeFile(join(origin.directory, 'projects/streeling/project.yaml'), 'key: streeling\nname: Streeling\nacronym: st\n');
    commitAll(origin.directory, 'Break acronym');
    const failed = await sync();
    expect(failed.statusCode).toBe(422);
    expect(failed.json().error).toMatch(/is invalid: acronym: /);
    expect(failed.json().organization).toMatchObject({ status: 'error', commit: null });
  });

  it('reports git failures and keeps serving the previous configuration', async () => {
    branch = 'missing';
    await app.close();
    await start();
    const failed = await sync();
    expect(failed.statusCode).toBe(502);
    expect(failed.json()).toMatchObject({ error: `Branch missing does not exist in file://${origin.directory}.`, organization: { status: 'error', commit: null } });
    expect((await status()).error).toBe(`Branch missing does not exist in file://${origin.directory}.`);
  });

  it('serializes concurrent syncs', async () => {
    let active = 0;
    let peak = 0;
    run = async (args, options) => {
      active += 1;
      peak = Math.max(peak, active);
      try { await new Promise((resolve) => setTimeout(resolve, 5)); return await gitRun(args, options); }
      finally { active -= 1; }
    };
    const results = await Promise.all([sync(), sync(), sync()]);
    expect(results.map((result) => result.statusCode)).toEqual([200, 200, 200]);
    expect(peak).toBe(1);
  });

  it('restarts from a valid checkout and falls back to the image when the checkout is unusable', async () => {
    await addAgent(origin.directory, { key: 'reviewer', name: 'Reviewer', reportsTo: 'ceo' });
    const next = commitAll(origin.directory, 'Add reviewer');
    await sync();
    await app.close();
    await start();
    expect(await status()).toMatchObject({ status: 'ok', commit: next, lastSyncAt: expect.any(String) });
    expect((await app.inject({ url: '/api/catalog', headers: headers() })).json().agents).toHaveLength(3);
    // A corrupted checkout never blocks startup: the last synced catalog stays, sources fall back to the image.
    await app.close();
    await writeFile(join(checkout(), 'config/instance.yaml'), 'schemaVersion: [');
    await start();
    expect(await status()).toMatchObject({ status: 'not-synced', commit: next });
    expect((await app.inject({ url: '/api/catalog', headers: headers() })).json().agents).toHaveLength(3);
    expect((await app.inject({ url: '/api/agents/worker', headers: headers() })).statusCode).toBe(200);
    const recovered = await sync();
    expect(recovered.json().organization).toMatchObject({ status: 'ok', commit: next });
  });

  it('allows only administrators to sync and only signed-in users to read the status', async () => {
    const invitation = await app.inject({ method: 'POST', url: '/api/invitations', headers: headers(), payload: { email: 'member@example.com', name: 'Member' } });
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin: site }, payload: { token: invitation.json().invitationToken, password } });
    cookie = await login('member@example.com', password);
    expect((await sync()).statusCode).toBe(403);
    expect((await status()).status).toBe('not-synced');
    expect((await app.inject({ url: '/api/organization', headers: { origin: site } })).statusCode).toBe(401);
  });

  it('uses the runtime login without a per-user environment and reports unexpected failures generically', async () => {
    await app.close();
    const base = settings();
    app = await createApp({ ...base, organization: { ...base.organization!, gitEnv: undefined } });
    cookie = await login('admin@arzov.local', password);
    expect((await sync()).json().organization.status).toBe('ok');
    await app.close();
    app = await createApp({ ...base, organization: { ...base.organization!, gitEnv: () => { throw new Error('internal detail'); } } });
    cookie = await login('admin@arzov.local', password);
    const failed = await sync();
    expect(failed.statusCode).toBe(500);
    expect(failed.json()).toMatchObject({ error: 'Organization sync failed unexpectedly.', organization: { status: 'error' } });
  });

  it('answers 503 for sync when no organization repository is configured', async () => {
    await app.close();
    app = await createApp({ ...settings(), organization: undefined });
    cookie = await login('admin@arzov.local', password);
    expect((await sync()).statusCode).toBe(503);
    expect(await status()).toMatchObject({ configured: false, repository: null, branch: null, status: 'not-synced' });
  });
});
