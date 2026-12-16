import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpawnProcess } from '../../packages/runner/src/claude.ts';
import { createCommandRunner, type CommandRunner } from '../../packages/runner/src/command.ts';
import { codexLogin, githubLogin, missingGithubScopes } from '../../packages/runner/src/device-login.ts';
import { createOpenCodeCredentials } from '../../packages/runner/src/opencode-auth.ts';
import { createRuntimeCatalog } from '../../packages/runner/src/catalog.ts';
import { createGitHub, GitHubError } from '../../packages/runner/src/github.ts';

function child() {
  return Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
}
type Child = ReturnType<typeof child>;
function fakeSpawn(script: (command: string, args: string[], process: Child) => void) {
  const spawned: { command: string; args: string[]; process: Child; env: Record<string, string> }[] = [];
  const spawn = vi.fn((command: string, args: string[], options: { env: Record<string, string> }) => {
    const process = child();
    spawned.push({ command, args, process, env: options.env });
    queueMicrotask(() => script(command, args, process));
    return process;
  }) as unknown as SpawnProcess;
  return { spawn, spawned };
}
const finish = (process: Child, stdout: string, code = 0) => { process.stdout.end(stdout); process.emit('close', code); };

describe('command runner', () => {
  it('captures stdout and exit code, passes only the allowlisted env, and reports a missing CLI as null', async () => {
    const { spawn, spawned } = fakeSpawn((_command, _args, process) => finish(process, 'out', 3));
    const run = createCommandRunner({ spawn, env: { PATH: '/bin', SECRET: 'x' } });
    expect(await run('codex', ['login', 'status'], { stdin: 'input' })).toEqual({ code: 3, stdout: 'out', stderr: '' });
    expect(spawned[0]!.env).toEqual({ PATH: '/bin' });
    const missing = createCommandRunner({ env: {}, spawn: fakeSpawn((_command, _args, process) => process.emit('error', Object.assign(new Error('x'), { code: 'ENOENT' }))).spawn });
    expect(await missing('gh', ['--version'])).toBeNull();
    vi.useFakeTimers();
    try {
      const hanging = fakeSpawn(() => undefined);
      const pending = createCommandRunner({ env: {}, spawn: hanging.spawn, timeoutMs: 100 })('opencode', ['models']);
      await vi.advanceTimersByTimeAsync(100);
      expect(hanging.spawned[0]!.process.kill).toHaveBeenCalledWith('SIGTERM');
      hanging.spawned[0]!.process.emit('close', null);
      expect(await pending).toEqual({ code: null, stdout: '', stderr: '' });
    } finally { vi.useRealTimers(); }
  });
});

describe('device-code logins (Codex, GitHub)', () => {
  // Output shapes observed from codex 0.162.1 `login --device-auth` and gh 2.102.0 `auth login --web`.
  const codexOutput = 'Welcome to Codex\n1. Open this link in your browser and sign in to your account\n   \u001b[94mhttps://auth.openai.com/codex/device\u001b[0m\n2. Enter this one-time code \u001b[90m(expires in 15 minutes)\u001b[0m\n   \u001b[94mJID1-XU7M3\u001b[0m\n';
  const ghOutput = '! First copy your one-time code: AB12-CD34\nOpen this URL to continue in your web browser: https://github.com/login/device\n';

  it('starts a Codex device login, shows URL and code, reuses it while pending, and reports status', async () => {
    let loggedIn = false;
    const { spawn, spawned } = fakeSpawn((_command, args, process) => {
      // codex 0.162.1 prints its login status on stderr.
      if (args[0] === 'login' && args[1] === 'status') { process.stderr.write(loggedIn ? 'Logged in using ChatGPT\n' : 'Not logged in\n'); return finish(process, '', loggedIn ? 0 : 1); }
      if (args[0] === 'login') { process.stderr.write(codexOutput); return; }
      if (args[0] === 'logout') { loggedIn = false; return finish(process, ''); }
    });
    const login = codexLogin({ spawn, env: {} });
    expect(await login.status()).toEqual({ installed: true, connected: false, account: null, loginPending: false });
    expect(await login.start()).toEqual({ url: 'https://auth.openai.com/codex/device', code: 'JID1-XU7M3' });
    expect(await login.start()).toEqual({ url: 'https://auth.openai.com/codex/device', code: 'JID1-XU7M3' });
    expect(spawned.filter((entry) => entry.args.join(' ') === 'login --device-auth')).toHaveLength(1);
    expect((await login.status()).loginPending).toBe(true);
    loggedIn = true;
    finish(spawned.find((entry) => entry.args[1] === '--device-auth')!.process, '', 0);
    await vi.waitFor(async () => expect(await login.status()).toEqual({ installed: true, connected: true, account: 'ChatGPT', loginPending: false }));
    expect((await login.logout()).connected).toBe(false);
  });

  it('starts a GitHub device login after pressing Enter and reports the signed-in account', async () => {
    let login = '';
    const { spawn, spawned } = fakeSpawn((_command, args, process) => {
      if (args[0] === 'api') return finish(process, login ? `HTTP/2.0 200 OK\nX-Oauth-Scopes: repo, read:org, gist, user:email, workflow, project\n\n{"login":"${login}"}\n` : '', login ? 0 : 1);
      if (args[0] === 'auth' && args[1] === 'login') { process.stdin.on('data', () => process.stderr.write(ghOutput)); return; }
      if (args[0] === 'auth' && args[1] === 'logout') { login = ''; return finish(process, ''); }
    });
    const github = githubLogin({ spawn, env: {} });
    expect((await github.status()).connected).toBe(false);
    expect(await github.start()).toEqual({ url: 'https://github.com/login/device', code: 'AB12-CD34' });
    expect(spawned.find((entry) => entry.args[1] === 'login')!.args).toEqual(['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web', '--skip-ssh-key', '--scopes', 'user:email,workflow,project']);
    login = 'aurora-admin';
    github.cancel();
    expect(spawned.find((entry) => entry.args[1] === 'login')!.process.kill).toHaveBeenCalledWith('SIGTERM');
    expect(await github.status()).toEqual({ installed: true, connected: true, account: 'aurora-admin', loginPending: false });
    expect((await github.logout()).connected).toBe(false);
    expect(spawned.find((entry) => entry.args[1] === 'logout')!.args).toEqual(['auth', 'logout', '--hostname', 'github.com']);
  });

  it('asks GitHub for the permissions agents need, reports the ones a sign-in lacks, and extends it without starting over', async () => {
    expect(missingGithubScopes('HTTP/2.0 200 OK\nX-OAuth-Scopes: gist, read:org, repo, user:email')).toEqual(['workflow', 'project']);
    expect(missingGithubScopes('x-oauth-scopes: repo, workflow, project, user')).toEqual([]);
    expect(missingGithubScopes('HTTP/2.0 200 OK\nContent-Type: application/json')).toBeNull();
    let scopes = 'gist, read:org, repo, user:email';
    const { spawn, spawned } = fakeSpawn((_command, args, process) => {
      if (args[0] === 'api') return finish(process, `HTTP/2.0 200 OK\nX-Oauth-Scopes: ${scopes}\n\n{"login":"ada"}\n`);
      if (args[0] === 'auth') { process.stdin.on('data', () => process.stderr.write(ghOutput)); return; }
    });
    const github = githubLogin({ spawn, env: {} });
    expect(await github.status()).toEqual({ installed: true, connected: true, account: 'ada', loginPending: false, missingScopes: ['workflow', 'project'] });
    expect(await github.start({ upgrade: true })).toEqual({ url: 'https://github.com/login/device', code: 'AB12-CD34' });
    expect(spawned.find((entry) => entry.args[0] === 'auth')!.args).toEqual(['auth', 'refresh', '--hostname', 'github.com', '--scopes', 'user:email,workflow,project']);
    github.cancel();
    scopes = 'gist, read:org, repo, user:email, workflow, project';
    expect(await github.status()).toEqual({ installed: true, connected: true, account: 'ada', loginPending: false });
  });

  it('reports a missing CLI, a login that never shows a code, and a timeout', async () => {
    const missing = codexLogin({ env: {}, spawn: fakeSpawn((_command, _args, process) => process.emit('error', Object.assign(new Error('x'), { code: 'ENOENT' }))).spawn });
    expect(await missing.status()).toEqual({ installed: false, connected: false, account: null, loginPending: false });
    await expect(missing.start()).rejects.toThrow('Login could not start');
    const silent = codexLogin({ env: {}, spawn: fakeSpawn((_command, _args, process) => finish(process, 'error', 1)).spawn });
    await expect(silent.start()).rejects.toThrow('Login could not start');
    vi.useFakeTimers();
    try {
      const pending = fakeSpawn((_command, args, process) => { if (args[1] === '--device-auth') process.stdout.write(codexOutput); });
      const login = codexLogin({ env: {}, spawn: pending.spawn, timeoutMs: 1000 });
      await login.start();
      vi.advanceTimersByTime(1000);
      expect(pending.spawned[0]!.process.kill).toHaveBeenCalledWith('SIGTERM');
    } finally { vi.useRealTimers(); }
  });
});

describe('OpenCode credentials', () => {
  let home: string;
  beforeEach(async () => { home = await mkdtemp(join(tmpdir(), 'aur-opencode-')); });
  afterEach(async () => { await rm(home, { recursive: true, force: true }); });

  it('stores API keys privately in auth.json, lists providers without secrets, and removes them', async () => {
    const credentials = createOpenCodeCredentials(home);
    expect(await credentials.list()).toEqual([]);
    await credentials.setApiKey('openai', 'sk-synthetic-key-123');
    await credentials.setApiKey('anthropic', 'sk-ant-synthetic-456');
    expect(await credentials.list()).toEqual([{ provider: 'anthropic', type: 'api' }, { provider: 'openai', type: 'api' }]);
    const file = join(home, '.local/share/opencode/auth.json');
    expect((await stat(file)).mode & 0o077).toBe(0);
    expect(JSON.parse(await readFile(file, 'utf8')).openai).toEqual({ type: 'api', key: 'sk-synthetic-key-123' });
    await credentials.setApiKey('opencode-go', '  oc_synthetic_go_key_789\n');
    expect(JSON.parse(await readFile(file, 'utf8'))['opencode-go']).toEqual({ type: 'api', key: 'oc_synthetic_go_key_789' });
    expect(await credentials.getApiKey('opencode-go')).toBe('oc_synthetic_go_key_789');
    expect(await credentials.getApiKey('missing')).toBeNull();
    expect(JSON.stringify(await credentials.list())).not.toContain('oc_synthetic_go_key_789');
    await credentials.remove('opencode-go');
    await credentials.remove('openai');
    expect(await credentials.list()).toEqual([{ provider: 'anthropic', type: 'api' }]);
    for (const [provider, key] of [['Bad Provider', 'sk-12345678'], ['openai', 'short'], ['openai', 'has space 12345']]) {
      await expect(credentials.setApiKey(provider!, key!)).rejects.toThrow('Invalid provider or API key');
    }
    await writeFile(file, 'not json');
    await expect(credentials.list()).rejects.toThrow('Unreadable OpenCode credentials');
  });

  it('uses one OpenCode key for both internal providers without exposing it in connection status', async () => {
    const credentials = createOpenCodeCredentials(home);
    expect(await credentials.getUnifiedStatus()).toEqual({ connected: false, configured: false });
    await credentials.setUnifiedApiKey(' oc_synthetic_unified_key_789\n');
    expect(await credentials.getApiKey('opencode')).toBe('oc_synthetic_unified_key_789');
    expect(await credentials.getApiKey('opencode-go')).toBe('oc_synthetic_unified_key_789');
    expect(await credentials.getUnifiedStatus()).toEqual({ connected: true, configured: true });
    expect(JSON.stringify(await credentials.getUnifiedStatus())).not.toContain('oc_synthetic_unified_key_789');
    // OpenCode 2 reads no key file: the keys are handed to it as provider options, valid providers only.
    expect(await credentials.providers()).toEqual({ opencode: { options: { apiKey: 'oc_synthetic_unified_key_789' } }, 'opencode-go': { options: { apiKey: 'oc_synthetic_unified_key_789' } } });
    await credentials.setApiKey('openai', 'sk-other-provider-123');
    await credentials.removeUnifiedApiKey();
    expect(await credentials.getUnifiedStatus()).toEqual({ connected: false, configured: false });
    expect(await credentials.getApiKey('openai')).toBe('sk-other-provider-123');
  });
});

describe('runtime catalog', () => {
  const codexModels = JSON.stringify({ models: [
    { slug: 'gpt-6-astra', display_name: 'GPT-6-Astra', visibility: 'list', supported_reasoning_levels: [{ effort: 'low' }, { effort: 'ultra' }] },
    { slug: 'hidden', display_name: 'Hidden', visibility: 'hide', supported_reasoning_levels: [] },
  ] });
  it('lists installed runtimes, connection state, models and efforts', async () => {
    const run: CommandRunner = vi.fn(async (command: string, args: string[]) => {
      const key = `${command} ${args.join(' ')}`;
      if (key === 'claude auth status --json') return { code: 0, stdout: '{"loggedIn":true}' };
      if (key === 'codex debug models') return { code: 0, stdout: codexModels };
      if (key === 'codex login status') return { code: 1, stdout: 'Not logged in' };
      // OpenCode 2 lists models on a private server, never the shared background service.
      if (key === 'opencode models --standalone') return { code: 0, stdout: 'opencode/big-pickle\nopenai/gpt-4.1\nz.ai/glm-4.6\n  \n' };
      return null;
    });
    const options = await createRuntimeCatalog({ run, ttlMs: 60_000 }).options();
    expect(options).toEqual([
      { harness: 'claude', name: 'Claude Code', installed: true, connected: true, models: [
        { id: 'opus', label: 'opus', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
        { id: 'fable', label: 'fable', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
        { id: 'sonnet', label: 'sonnet', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
        { id: 'haiku', label: 'haiku', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] }] },
      { harness: 'codex', name: 'Codex', installed: true, connected: false, models: [
        { id: 'default', label: 'Default', efforts: ['minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'] },
        { id: 'gpt-6-astra', label: 'GPT-6-Astra', efforts: ['low', 'ultra'] }] },
      { harness: 'opencode', name: 'OpenCode', installed: true, connected: true, models: [
        { id: 'opencode/big-pickle', label: 'opencode/big-pickle', efforts: ['minimal', 'low', 'medium', 'high', 'max'] },
        { id: 'openai/gpt-4.1', label: 'openai/gpt-4.1', efforts: ['minimal', 'low', 'medium', 'high', 'max'] },
        { id: 'z.ai/glm-4.6', label: 'z.ai/glm-4.6', efforts: ['minimal', 'low', 'medium', 'high', 'max'] }] },
    ]);
    await createRuntimeCatalog({ run, ttlMs: 60_000 }).options();
  });

  it('keeps the runtime list on disk, so a restarted server offers the models at once', async () => {
    const { mkdtemp, rm } = await import('node:fs/promises');
    const cacheDir = await mkdtemp(join(tmpdir(), 'aur-catalog-cache-'));
    try {
      const listed: CommandRunner = vi.fn(async (command: string, args: string[]) => command === 'opencode' ? { code: 0, stdout: 'opencode/big-pickle\n' } : command === 'codex' && args[0] === 'debug' ? { code: 0, stdout: '{"models":[]}' } : { code: 0, stdout: '{"loggedIn":true}' });
      await createRuntimeCatalog({ run: listed, cacheDir }).options();
      const slow: CommandRunner = vi.fn(() => new Promise<null>(() => undefined));
      const [, , opencode] = await createRuntimeCatalog({ run: slow, cacheDir }).options();
      expect(opencode!.models.map((model) => model.id)).toEqual(['opencode/big-pickle']);
    } finally { await rm(cacheDir, { recursive: true, force: true }); }
  });

  it('keeps the last definite answer when a runtime cannot be read, and never saves the unreadable answer', async () => {
    const { mkdtemp, readFile, rm } = await import('node:fs/promises');
    const cacheDir = await mkdtemp(join(tmpdir(), 'aur-catalog-uncertain-'));
    try {
      let healthy = true;
      const run: CommandRunner = vi.fn(async (command: string, args: string[]) => {
        // A timed-out CLI closes without an exit code; Claude's config can be unreadable mid-write.
        if (command === 'claude') return { code: 0, stdout: healthy ? '{"loggedIn":true}' : '' };
        if (command === 'opencode') return healthy ? { code: 0, stdout: 'opencode/big-pickle\n' } : { code: null, stdout: '' };
        return args[0] === 'debug' ? { code: 0, stdout: '{"models":[]}' } : healthy ? { code: 0, stdout: '' } : { code: null, stdout: '' };
      });
      // A 1 ms TTL makes every call refresh in the background; the next call sees that refresh.
      const catalog = createRuntimeCatalog({ run, ttlMs: 1, cacheDir });
      expect((await catalog.options()).map(option => option.connected)).toEqual([true, true, true]);
      const saved = await readFile(join(cacheDir, 'runtimes.json'), 'utf8');
      healthy = false;
      await new Promise(resolve => setTimeout(resolve, 5));
      await catalog.options();
      // Claude's unreadable answer is retried once after 500 ms before the refresh settles.
      await new Promise(resolve => setTimeout(resolve, 700));
      const after = await catalog.options();
      expect(after.map(option => [option.harness, option.installed, option.connected, option.models.length])).toEqual([['claude', true, true, 4], ['codex', true, true, 1], ['opencode', true, true, 1]]);
      expect(await readFile(join(cacheDir, 'runtimes.json'), 'utf8')).toBe(saved);
    } finally { await rm(cacheDir, { recursive: true, force: true }); }
  });

  it('caches results and degrades when CLIs are missing or unreadable', async () => {
    const run: CommandRunner = vi.fn(async (command: string, args: string[]) => command === 'codex' && args[0] === 'debug' ? { code: 0, stdout: 'garbage' } : null);
    const catalog = createRuntimeCatalog({ run, ttlMs: 60_000 });
    const first = await catalog.options();
    expect(first.map((option) => [option.harness, option.installed, option.models.length])).toEqual([['claude', false, 4], ['codex', true, 1], ['opencode', false, 0]]);
    const calls = (run as ReturnType<typeof vi.fn>).mock.calls.length;
    await catalog.options();
    expect((run as ReturnType<typeof vi.fn>).mock.calls.length).toBe(calls);
    catalog.invalidate();
    await catalog.options();
    expect((run as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(calls);
  });
});

describe('GitHub read-only repository access', () => {
  const repo = { name: 'aur-org', description: 'Org config', private: true, default_branch: 'main', updated_at: '2026-10-26T00:00:00Z', html_url: 'https://github.com/Aurora/aur-org', language: 'TypeScript', archived: false, extra: 'ignored' };
  function gh(responses: Record<string, { code: number; stdout: string; stderr?: string } | null>) {
    return vi.fn(async (_command: string, args: string[]) => responses[args.join(' ')] ?? { code: 1, stdout: '' }) as unknown as CommandRunner & ReturnType<typeof vi.fn>;
  }

  it('lists only repositories the person reaches and reads one by owner/name', async () => {
    const run = gh({
      'api --paginate --slurp /user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member': { code: 0, stdout: JSON.stringify([[{ ...repo, name: 'own', full_name: 'someone/own' }]]) },
      'api /repos/Aurora/aur-org': { code: 0, stdout: JSON.stringify(repo) },
      'api /repos/Aurora/aur-org/readme -H Accept: application/vnd.github.raw': { code: 0, stdout: '# Aurora org' },
      'api /repos/Aurora/aur-org/branches?per_page=50': { code: 0, stdout: JSON.stringify([{ name: 'main', protected: true }, { name: 'dev', protected: false }]) },
      'api /repos/Aurora/aur-org/pulls?state=open&per_page=20': { code: 0, stdout: JSON.stringify([{ number: 281, title: 'Port', user: { login: 'ada' }, html_url: 'u', draft: false, head: { ref: 'feat' }, updated_at: '2026-10-26T00:00:00Z' }]) },
    });
    const github = createGitHub({ run });
    expect((await github.repositories()).map((entry) => entry.fullName)).toEqual(['someone/own']);
    expect(run.mock.calls.some(([, args]) => args.includes('/orgs/Aurora/repos?per_page=100&sort=updated'))).toBe(false);
    expect(await github.repository('Aurora/aur-org')).toMatchObject({
      repository: { name: 'aur-org' }, readme: '# Aurora org',
      branches: [{ name: 'main', protected: true }, { name: 'dev', protected: false }],
      pullRequests: [{ number: 281, title: 'Port', author: 'ada', url: 'u', draft: false, branch: 'feat', updatedAt: '2026-10-26T00:00:00Z' }],
    });
    for (const call of run.mock.calls) expect(call[1]).not.toContain('-X');
  });

  it('rejects unsafe names, names what the person cannot access, asks to connect GitHub, and tolerates a missing README', async () => {
    const github = createGitHub({ run: gh({
      'api /repos/Aurora/empty': { code: 0, stdout: JSON.stringify({ ...repo, name: 'empty' }) },
      'api /repos/Aurora/empty/readme -H Accept: application/vnd.github.raw': { code: 1, stdout: '' },
      'api /repos/Aurora/empty/branches?per_page=50': { code: 0, stdout: '[]' },
      'api /repos/Aurora/empty/pulls?state=open&per_page=20': { code: 0, stdout: '[]' },
      'api /repos/Aurora/secret': { code: 1, stdout: '', stderr: 'gh: Not Found (HTTP 404)' },
      'api /repos/Aurora/locked': { code: 1, stdout: '', stderr: 'gh: Resource not accessible by integration (HTTP 403)' },
    }) });
    expect((await github.repository('Aurora/empty')).readme).toBeNull();
    await expect(github.repository('../etc')).rejects.toThrow(GitHubError);
    await expect(github.repository('empty')).rejects.toMatchObject({ statusCode: 400 });
    await expect(github.repository('Aurora/secret')).rejects.toMatchObject({ statusCode: 403, message: "You don't have access to Aurora/secret on GitHub." });
    await expect(github.repository('Aurora/locked')).rejects.toMatchObject({ statusCode: 403 });
    await expect(github.repository('Aurora/missing')).rejects.toMatchObject({ statusCode: 503, message: 'GitHub could not be reached. Try again later.' });
    const offline = createGitHub({ run: vi.fn(async () => null) as unknown as CommandRunner });
    await expect(offline.repositories()).rejects.toMatchObject({ statusCode: 503, message: 'GitHub CLI is not installed' });
    const unauthenticated = createGitHub({ run: gh({ 'api --paginate --slurp /user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member': { code: 4, stdout: '', stderr: 'To get started with GitHub CLI, please run:  gh auth login' } }) });
    await expect(unauthenticated.repositories()).rejects.toMatchObject({ statusCode: 503, message: 'Connect GitHub in Connectors to see repositories.' });
    const garbled = createGitHub({ run: gh({ 'api --paginate --slurp /user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member': { code: 0, stdout: 'nope' } }) });
    await expect(garbled.repositories()).rejects.toThrow('Unreadable GitHub response');
  });
});

describe('edge cases of runtime services', () => {
  it('uses default process wiring and reports a missing CLI', async () => {
    expect(await createCommandRunner()('aur-definitely-missing-cli', [])).toBeNull();
    expect(typeof codexLogin().status).toBe('function');
    expect(typeof githubLogin().status).toBe('function');
  });

  it('handles accounts without names, empty GitHub logins and unreadable credentials', async () => {
    const codex = codexLogin({ env: {}, spawn: fakeSpawn((_command, _args, process) => finish(process, 'Logged in\n', 0)).spawn });
    expect(await codex.status()).toMatchObject({ connected: true, account: null });
    const github = githubLogin({ env: {}, spawn: fakeSpawn((_command, _args, process) => finish(process, '\n', 0)).spawn });
    expect(await github.status()).toMatchObject({ installed: true, connected: false, account: null });
    const home = await mkdtemp(join(tmpdir(), 'aur-opencode-dir-'));
    try {
      const { mkdir } = await import('node:fs/promises');
      await mkdir(join(home, '.local/share/opencode/auth.json'), { recursive: true });
      await expect(createOpenCodeCredentials(home).list()).rejects.toThrow();
      await writeFile(join(home, 'ok'), '');
    } finally { await rm(home, { recursive: true, force: true }); }
    const arrayHome = await mkdtemp(join(tmpdir(), 'aur-opencode-arr-'));
    try {
      const { mkdir } = await import('node:fs/promises');
      await mkdir(join(arrayHome, '.local/share/opencode'), { recursive: true });
      await writeFile(join(arrayHome, '.local/share/opencode/auth.json'), JSON.stringify({ openai: null, other: { type: 1 } }));
      expect(await createOpenCodeCredentials(arrayHome).list()).toEqual([{ provider: 'openai', type: 'unknown' }, { provider: 'other', type: 'unknown' }]);
      await writeFile(join(arrayHome, '.local/share/opencode/auth.json'), '[]');
      await expect(createOpenCodeCredentials(arrayHome).list()).rejects.toThrow('Unreadable OpenCode credentials');
    } finally { await rm(arrayHome, { recursive: true, force: true }); }
  });

  it('tolerates partial catalogs and incomplete GitHub records', async () => {
    const run: CommandRunner = vi.fn(async (command: string, args: string[]) => {
      if (command === 'claude') return { code: 0, stdout: 'not json' };
      if (args[0] === 'debug') return { code: 0, stdout: JSON.stringify({ models: [{ slug: 'plain', visibility: 'list' }, { visibility: 'list' }, null] }) };
      if (command === 'opencode') return { code: 0, stdout: 'not a model line\n' };
      return { code: 0, stdout: '' };
    });
    const [claude, codex, opencode] = await createRuntimeCatalog({ run }).options();
    expect(claude).toMatchObject({ installed: true, connected: false });
    expect(codex!.models).toEqual([{ id: 'default', label: 'Default', efforts: ['minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'] }, { id: 'plain', label: 'plain', efforts: [] }]);
    expect(opencode!.models).toEqual([]);
    const sparse = { name: 'bare', private: false, default_branch: 'main', updated_at: 't', html_url: 'u' };
    const github = createGitHub({ run: vi.fn(async (_command: string, args: string[]) => {
      const key = args.join(' ');
      if (key.includes('/pulls')) return { code: 0, stdout: JSON.stringify([{ number: 1, title: 'x', user: null, html_url: 'u', head: null, updated_at: 't' }]) };
      if (key.includes('/branches')) return { code: 0, stdout: '[]' };
      if (key.includes('/readme')) return null;
      return { code: 0, stdout: JSON.stringify(key.includes('--slurp') ? [[sparse]] : sparse) };
    }) as unknown as CommandRunner });
    expect((await github.repositories())[0]).toMatchObject({ description: null, language: null, archived: false });
    expect(await github.repository('someone/bare')).toMatchObject({ readme: null, pullRequests: [{ author: null, branch: null, draft: false }] });
  });
});

describe('OpenCode 2 model catalog with the person\'s keys', () => {
  it('passes the injected provider configuration to the model listing only', async () => {
    const run = vi.fn<CommandRunner>(async (command) => command === 'opencode' ? { code: 0, stdout: 'opencode-go/glm-5\n' } : null);
    const [, , opencode] = await createRuntimeCatalog({ run, openCodeConfig: async () => '{"provider":{"opencode-go":{"options":{"apiKey":"sk-synthetic"}}}}' }).options();
    expect(opencode!.models.map((model) => model.id)).toEqual(['opencode-go/glm-5']);
    expect(run).toHaveBeenCalledWith('opencode', ['models', '--standalone'], { env: { OPENCODE_CONFIG_CONTENT: '{"provider":{"opencode-go":{"options":{"apiKey":"sk-synthetic"}}}}' } });
    // A configuration that cannot be read still lists the free models.
    const free = vi.fn<CommandRunner>(async (command) => command === 'opencode' ? { code: 0, stdout: 'opencode/big-pickle\n' } : null);
    await createRuntimeCatalog({ run: free, openCodeConfig: async () => { throw new Error('unreadable'); } }).options();
    expect(free).toHaveBeenCalledWith('opencode', ['models', '--standalone'], undefined);
  });

  it('adds per-call variables to one command only', async () => {
    const seen: (Record<string, string | undefined>)[] = [];
    const spawn = vi.fn((_command: string, _args: string[], options: { env: Record<string, string | undefined> }) => {
      seen.push(options.env);
      const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: Object.assign(new EventEmitter(), { write: () => true, end: () => undefined }), kill: () => true });
      setTimeout(() => child.emit('close', 0), 0);
      return child;
    });
    const run = createCommandRunner({ env: { HOME: '/home/a', PATH: '/bin' }, spawn: spawn as never });
    await run('opencode', ['models'], { env: { OPENCODE_CONFIG_CONTENT: '{}' } });
    await run('opencode', ['models']);
    expect(seen[0]).toMatchObject({ HOME: '/home/a', OPENCODE_CONFIG_CONTENT: '{}' });
    expect(seen[1]!.OPENCODE_CONFIG_CONTENT).toBeUndefined();
  });
});
