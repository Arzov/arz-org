import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';

describe('agent definitions and change proposals', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Agent-Password-2026!';
  const headers = () => ({ origin, cookie });
  const propose = (payload: object) => app.inject({ method: 'POST', url: '/api/agents/proposals', headers: headers(), payload });
  const ceoEdit = { baseKey: 'ceo', key: 'ceo', name: 'CEO', description: 'Plans and delegates.', reportsTo: null, skills: ['arzov/arz-str-ceo-playbook'], instructions: '# CEO\n\nPlan first.', rationale: 'Shorter brief' };

  async function login(email: string, secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'arz-agents-test-'));
    app = await createApp({ databasePath: join(directory, 'app.sqlite'), configRoot: process.cwd(), baseUrl: origin, authSecret: 'synthetic-agents-key-not-real-credentials-only', bootstrapEmail: 'admin@arzov.local', bootstrapPasswordFile: join(directory, 'initial') });
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login('admin@arzov.local', initial);
    await app.inject({ method: 'POST', url: '/api/account/password', headers: headers(), payload: { currentPassword: initial, newPassword: password } });
    cookie = await login('admin@arzov.local', password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('reads an agent with its description and instruction body', async () => {
    const response = await app.inject({ url: '/api/agents/worker', headers: headers() });
    expect(response.statusCode).toBe(200);
    expect(response.json().agent).toMatchObject({ key: 'worker', reportsTo: 'ceo', description: expect.stringMatching(/executor/) });
    expect(response.json().instructions).toMatch(/^# Worker/);
    expect((await app.inject({ url: '/api/agents/missing', headers: headers() })).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/agents/worker', headers: { origin } })).statusCode).toBe(401);
  });

  it('turns an edit into an ORG-scoped task in review that an administrator closes directly', async () => {
    const created = await propose(ceoEdit);
    expect(created.statusCode).toBe(201);
    const task = created.json().task;
    expect(task).toMatchObject({ identifier: 'ORG-1', title: 'Agent change: update CEO', status: 'in_review', type: 'chore', department: 'str', projectKey: 'org' });
    expect(task.description).toContain('| Description | Plans and delegates. |');
    expect(task.description).toContain('Fields changed: description, skills');
    expect(task.description).toContain('## Why\nShorter brief');
    expect(task.description).toContain('```markdown\n# CEO\n\nPlan first.\n```');
    const approved = await app.inject({ method: 'PATCH', url: `/api/tasks/${task.id}`, headers: headers(), payload: { version: 1, status: 'done', confirmation: 'accept', resolution: 'Approved; apply in arz-org.' } });
    expect(approved.json().task.status).toBe('done');
  });

  it('proposes a new agent and lets collaborators propose but never approve', async () => {
    const created = await propose({ key: 'designer', name: 'Designer', description: 'Reviews UI with Impeccable.', reportsTo: 'ceo', skills: ['arzov/arz-dsn-impeccable'], instructions: 'Use ```fences``` carefully.' });
    expect(created.json().task.title).toBe('Agent change: add Designer');
    expect(created.json().task.description).toContain('~~~~markdown');
    expect(created.json().task.description).toContain('Register the agent in `config/instance.yaml`');
    const invitation = await app.inject({ method: 'POST', url: '/api/invitations', headers: headers(), payload: { email: 'member@example.com', name: 'Member' } });
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation.json().invitationToken, password } });
    cookie = await login('member@example.com', password);
    const proposal = (await propose({ ...ceoEdit, description: 'Collaborator idea' })).json().task;
    expect(proposal.status).toBe('in_review');
    const approve = await app.inject({ method: 'PATCH', url: `/api/tasks/${proposal.id}`, headers: headers(), payload: { version: 1, status: 'done', confirmation: 'accept', resolution: 'Self-approved' } });
    expect(approve.statusCode).toBe(403);
  });

  it.each([
    [{ ...ceoEdit, key: 'chief' }, 400],
    [{ ...ceoEdit, baseKey: 'missing' }, 404],
    [{ ...ceoEdit, baseKey: undefined, key: 'worker' }, 409],
    [{ ...ceoEdit, reportsTo: 'ceo' }, 400],
    [{ ...ceoEdit, reportsTo: 'ghost' }, 400],
    [{ ...ceoEdit, skills: ['arzov/arz-str-unknown'] }, 400],
    [{ ...ceoEdit, name: '' }, 400],
    [{ ...ceoEdit, skills: ['arzov/arz-str-sdd', 'arzov/arz-str-sdd'] }, 400],
    [{ ...ceoEdit, instructions: 'x'.repeat(4501) }, 400],
  ])('rejects invalid proposals (%#)', async (payload, status) => {
    expect((await propose(payload)).statusCode).toBe(status);
  });
});
