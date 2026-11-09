import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import type { SpawnProcess } from '../../packages/runner/src/claude.ts';
import { createGcloudAuth, GcloudError } from '../../packages/runner/src/gcloud-auth.ts';

function child() {
  return Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
}
type Child = ReturnType<typeof child>;
function fakeSpawn(script: (args: string[], process: Child) => void) {
  const spawned: { args: string[]; process: Child; env: Record<string, string> }[] = [];
  const spawn = vi.fn((_command: string, args: string[], options: { env: Record<string, string> }) => {
    const process = child();
    spawned.push({ args, process, env: options.env });
    queueMicrotask(() => script(args, process));
    return process;
  }) as unknown as SpawnProcess;
  return { spawn, spawned };
}
const finish = (process: Child, stdout = '', code = 0, stderr = '') => { process.stderr.end(stderr); process.stdout.end(stdout); process.emit('close', code); };
// What gcloud 542 prints for `auth login --no-launch-browser`, observed on a real install.
const loginOutput = 'Go to the following link in your browser, and complete the sign-in prompts:\n\n    https://accounts.google.com/o/oauth2/auth?response_type=code&client_id=32555940559.apps.googleusercontent.com&state=abc&access_type=offline\n\nOnce finished, enter the verification code provided in your browser: ';

/** A pretend gcloud: who is signed in, the default project, and whether Google still honours the sign-in. */
function world(initial: { account?: string; project?: string; reauth?: boolean } = {}) {
  const state = { account: initial.account ?? '', project: initial.project ?? '', reauth: initial.reauth ?? false, revoked: 0 };
  const fake = fakeSpawn((args, process) => {
    const [a, b, c] = args;
    if (a === 'auth' && b === 'list') return finish(process, state.account ? `${state.account}\n` : '');
    if (a === 'auth' && b === 'print-access-token') return state.reauth ? finish(process, '', 1, 'ERROR: There was a problem refreshing your current auth tokens: Reauthentication failed. Please run: gcloud auth login') : finish(process, 'token\n');
    if (a === 'config' && b === 'get-value') return finish(process, state.project ? `${state.project}\n` : '');
    if (a === 'config' && b === 'set') { state.project = args[3]!; return finish(process); }
    if (a === 'auth' && b === 'revoke') { state.account = ''; state.revoked++; return finish(process); }
    if (a === 'auth' && b === 'application-default') { state.revoked++; return finish(process); }
    if (a === 'projects' && b === 'list') return finish(process, JSON.stringify([{ projectId: 'acme-prod', name: 'Acme Prod' }, { projectId: 'sandbox-1234', name: 'sandbox-1234' }, { name: 'broken' }]));
    if (a === 'auth' && b === 'login') { process.stdout.write(loginOutput); process.stdin.on('data', (chunk: Buffer) => { if (String(chunk).trim() === '4/0AGOODCODE123') { state.account = 'ada@company.example'; finish(process, 'You are now logged in\n'); } else finish(process, '', 1, 'invalid_grant'); }); return; }
    void c;
  });
  return { ...fake, state };
}

describe('Google Cloud CLI sign-in', () => {
  it('reports a missing CLI, a signed-out person, and who is signed in with their project', async () => {
    const missing = createGcloudAuth({ env: {}, spawn: fakeSpawn((_args, process) => process.emit('error', Object.assign(new Error('x'), { code: 'ENOENT' }))).spawn });
    expect(await missing.status()).toMatchObject({ installed: false, connected: false });
    const out = world();
    expect(await createGcloudAuth({ env: {}, spawn: out.spawn }).status()).toEqual({ installed: true, connected: false, account: null, project: null, loginPending: false, needsReconnect: false });
    const signed = world({ account: 'ada@company.example', project: 'acme-prod' });
    expect(await createGcloudAuth({ env: {}, spawn: signed.spawn }).status()).toEqual({ installed: true, connected: true, account: 'ada@company.example', project: 'acme-prod', loginPending: false, needsReconnect: false });
  });

  it('starts gcloud\'s own sign-in without a browser, takes the pasted code, and refuses a bad one', async () => {
    const w = world();
    const auth = createGcloudAuth({ env: { HOME: '/home/ada' }, spawn: w.spawn });
    const { url } = await auth.startLogin();
    expect(url).toMatch(/^https:\/\/accounts\.google\.com\/o\/oauth2\/auth\?/);
    const login = w.spawned.find(entry => entry.args[1] === 'login')!;
    expect(login.args).toEqual(['auth', 'login', '--no-launch-browser', '--update-adc', '--quiet']);
    // The sign-in itself may ask for the code even though agent runs never get questions.
    expect(login.env.CLOUDSDK_CORE_DISABLE_PROMPTS).toBe('false');
    expect((await auth.startLogin()).url).toBe(url);
    expect(w.spawned.filter(entry => entry.args[1] === 'login')).toHaveLength(1);
    await expect(auth.submitCode('short')).rejects.toMatchObject({ statusCode: 400 });
    await expect(auth.submitCode('4/0A with spaces in it')).rejects.toMatchObject({ statusCode: 400 });
    expect(await auth.submitCode('4/0AGOODCODE123')).toMatchObject({ connected: true, account: 'ada@company.example', loginPending: false });
    await expect(auth.submitCode('4/0AGOODCODE123')).rejects.toMatchObject({ statusCode: 409 });

    const wrong = world();
    const second = createGcloudAuth({ env: {}, spawn: wrong.spawn });
    await second.startLogin();
    await expect(second.submitCode('4/0AWRONGCODE999')).rejects.toThrow(/Google Cloud login failed/);
    // A login that never prints a link fails to start.
    const silent = createGcloudAuth({ env: {}, spawn: fakeSpawn((_args, process) => finish(process, '', 1, 'error')).spawn });
    await expect(silent.startLogin()).rejects.toBeInstanceOf(GcloudError);
  });

  it('asks to reconnect when Google ends the sign-in, checking the network at most once a minute', async () => {
    const w = world({ account: 'ada@company.example', reauth: true });
    let clock = 0;
    const auth = createGcloudAuth({ env: {}, spawn: w.spawn, now: () => clock });
    expect(await auth.status()).toMatchObject({ connected: false, needsReconnect: true, account: 'ada@company.example' });
    await auth.status();
    expect(w.spawned.filter(entry => entry.args[1] === 'print-access-token')).toHaveLength(1);
    w.state.reauth = false; clock = 61_000;
    expect(await auth.status()).toMatchObject({ connected: true, needsReconnect: false });
    expect(w.spawned.filter(entry => entry.args[1] === 'print-access-token')).toHaveLength(2);
  });

  it('lists the person\'s projects, sets the default one, and disconnects with a revocation', async () => {
    const w = world({ account: 'ada@company.example' });
    const auth = createGcloudAuth({ env: {}, spawn: w.spawn });
    expect(await auth.projects()).toEqual([{ id: 'acme-prod', name: 'Acme Prod' }, { id: 'sandbox-1234', name: 'sandbox-1234' }]);
    expect(await auth.setProject('acme-prod')).toMatchObject({ project: 'acme-prod' });
    expect(w.spawned.find(entry => entry.args[1] === 'set')!.args).toEqual(['config', 'set', 'project', 'acme-prod', '--quiet']);
    for (const bad of ['', 'A', 'x; rm -rf /', 'UPPER-case', '../etc']) await expect(auth.setProject(bad)).rejects.toMatchObject({ statusCode: 400 });
    expect(await auth.logout()).toMatchObject({ connected: false, account: null });
    expect(w.state.revoked).toBe(2);
  });
});
