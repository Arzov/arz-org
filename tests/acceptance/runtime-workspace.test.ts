import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { importDefinitions } from '../../apps/api/src/import.ts';
import { importForOperator } from '../../apps/api/src/operator-import.ts';
import { createRunWorkspaces, type RunSkill } from '../../apps/api/src/workspace.ts';
import { assertAgentGraph, assertFileTree, BUILTIN_SKILLS, DefinitionError, skillDescription, validateSkillFiles } from '../../packages/definitions/src/index.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { connectionFor } from '../app-fixture.ts';
import { adminActor, initialize } from '../persistence-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

let directory: string;
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'aur-workspace-')); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

const agent = (key: string, reportsTo: string | null, skills: string[] = []) => ({ key, name: key.toUpperCase(), description: `${key} work`, reportsTo, skills, instructions: `# ${key}\n\nRules.` });

describe('per-run agent workspaces', () => {
  it('never reuses a workspace left behind by failed finalization', async () => {
    const workspaces = createRunWorkspaces(join(directory, 'runs'));
    const input = { runId: 'blocked-session', organization: 'Acme', primaryKey: 'lead', agents: [agent('lead', null)], skills: [] };
    const first = await workspaces.prepare(input);
    await expect(workspaces.prepare(input)).rejects.toThrow(/recovery|previous/i);
    await first.release();
    const clean = await workspaces.prepare(input);
    await clean.release();
  });
  it.each(['personal'])('rejects generated namespace collisions with the valid skill name %s before writing', async (name) => {
    const runId = `collision-${name}`;
    const skills: RunSkill[] = [
      { name, description: 'Valid name with conflicting references', personal: false, files: { 'SKILL.md': '# Namespace guide', 'shared/SKILL.md': 'Organization reference' } },
      { name: 'shared', description: 'Another skill', personal: name === 'personal', files: { 'SKILL.md': 'Different content' } },
    ];
    await expect(createRunWorkspaces(join(directory, 'runs')).prepare({ runId, organization: 'Acme', primaryKey: 'lead', agents: [agent('lead', null)], skills })).rejects.toThrow(/conflict|collision/i);
    expect(existsSync(join(directory, 'runs', runId))).toBe(false);
  });

  it('keeps nonconflicting namespace-like skill names valid and rejects malformed stored file trees', async () => {
    const workspaces = createRunWorkspaces(join(directory, 'runs'));
    const run = await workspaces.prepare({ runId: 'valid-names', organization: 'Acme', primaryKey: 'lead', agents: [agent('lead', null)], skills: ['personal', 'team'].map(name => ({ name, description: 'Valid', personal: false, files: { 'SKILL.md': name } })) });
    await run.release();
    await expect(workspaces.prepare({ runId: 'malformed', organization: 'Acme', primaryKey: 'lead', agents: [agent('lead', null)], skills: [{ name: 'bad-tree', description: 'Legacy invalid tree', personal: true, files: { 'SKILL.md': '# Guide', references: 'File', 'references/a.md': 'Child' } }] })).rejects.toThrow(/conflict|ancestor/i);
    expect(existsSync(join(directory, 'runs/malformed'))).toBe(false);
    await expect(workspaces.prepare({ runId: 'missing', organization: 'Acme', primaryKey: 'missing', agents: [agent('lead', null)], skills: [] })).rejects.toThrow(/primary/i);
  });

  it('isolates personal forks and preserves imported organization paths and active system rules', async () => {
    const run = await createRunWorkspaces(join(directory, 'runs')).prepare({
      runId: 'isolated', organization: 'Acme', primaryKey: 'lead',
      agents: [agent('lead', null, ['shared']), agent('helper', 'lead', ['shared'])],
      skills: [
        { name: 'shared', description: 'Approved organization guide', files: { 'SKILL.md': '# Approved', 'references/a.md': 'Approved reference' }, personal: false },
        { name: 'shared', description: 'Unpublished private fork', files: { 'SKILL.md': '# Private fork', 'references/a.md': 'Private reference' }, personal: true },
      ],
    });
    try {
      expect(await readFile(join(run.cwd, 'skills/shared/SKILL.md'), 'utf8')).toBe('# Approved');
      expect(await readFile(join(run.cwd, 'skills/personal/shared/SKILL.md'), 'utf8')).toBe('# Private fork');
      expect(await readFile(join(run.cwd, 'skills/shared/references/a.md'), 'utf8')).toBe('Approved reference');
      expect(run.systemPrompt).toContain('skills/personal/shared/SKILL.md');
      expect(run.subagents[0]!.prompt).toContain('Approved organization guide');
      expect(run.subagents[0]!.prompt).not.toContain('Unpublished private fork');
      for (const builtin of BUILTIN_SKILLS) for (const prompt of [run.systemPrompt, run.subagents[0]!.prompt]) expect(prompt).toContain(builtin.files['SKILL.md']);
    } finally { await run.release(); }
  });

  it('rejects unsupported nested runtime agents before materializing a run', async () => {
    const workspaces = createRunWorkspaces(join(directory, 'runs'));
    await expect(workspaces.prepare({ runId: 'nested', organization: 'Acme', primaryKey: 'lead', agents: [agent('lead', null), agent('helper', 'lead'), agent('nested', 'helper')], skills: [] })).rejects.toThrow(/direct|depth|primary/i);
    expect(existsSync(join(directory, 'runs/nested'))).toBe(false);
  });

  it('writes the skills a run may use, the primary instructions and a Codex role per subagent, then removes them', async () => {
    const workspaces = createRunWorkspaces(join(directory, 'runs'));
    const run = await workspaces.prepare({
      runId: 'run-1', organization: 'Acme', primaryKey: 'lead',
      agents: [agent('lead', null, ['shared']), agent('helper', 'lead', ['shared']), agent('other', null)],
      skills: [
        { name: 'shared', description: 'Shared guide', files: { 'SKILL.md': 'Shared', 'references/a.md': 'A' }, personal: false },
        { name: 'mine', description: 'My notes', files: { 'SKILL.md': 'Mine' }, personal: true },
      ],
    });
    expect(run.cwd).toBe(join(directory, 'runs', 'run-1'));
    // A private temp folder for the runtime, removed with the workspace.
    expect(existsSync(join(run.cwd, 'tmp'))).toBe(true);
    expect(await readFile(join(run.cwd, 'skills/shared/references/a.md'), 'utf8')).toBe('A');
    expect(await readFile(join(run.cwd, 'skills/org-tasks/SKILL.md'), 'utf8')).toContain('# Tasks in Zorg');
    expect(await readFile(join(run.cwd, 'AGENTS.md'), 'utf8')).toBe('# lead\n\nRules.');
    expect(run.systemPrompt).toMatch(/You are LEAD, a primary agent of Acme in Zorg/);
    expect(run.systemPrompt).toContain('`org-tasks` (skills/org-tasks/SKILL.md)');
    expect(run.systemPrompt).toContain('Your skills:\n- `shared` (skills/shared/SKILL.md): Shared guide');
    expect(run.systemPrompt).toContain("The person's own skills (use when they apply):\n- `mine`");
    expect(run.systemPrompt).toContain('`zorg` MCP tools');
    // Tasks are never created on their own: not for greetings, questions or exploration.
    expect(run.systemPrompt).toContain('Create or edit a task only when the person asks you to create, edit or work on one');
    expect(run.systemPrompt).toContain('Greetings, questions and conversation never create a task');
    expect(run.systemPrompt).toContain('A request to test or run a repository locally is work intent');
    expect(run.systemPrompt).toContain('If no guided job exists');
    expect(run.systemPrompt).toContain('the server Linux environment is not the person\'s computer');
    expect(run.systemPrompt).toContain('no Task or Project is required');
    expect(run.systemPrompt).toContain('worktree_create');
    expect(run.systemPrompt).toContain('Never invent or switch branches for local testing');
    expect(run.systemPrompt).toContain('offer_local_review');
    expect(run.systemPrompt).toContain('review card appears in this chat');
    expect(run.systemPrompt).toContain('read_local_snapshot_file');
    expect(run.systemPrompt).toContain('frozen workspace snapshot');
    expect(await readFile(join(run.cwd, 'skills/org-tasks/SKILL.md'), 'utf8')).toContain('## Explicit local repository execution');
    expect(await readFile(join(run.cwd, 'skills/org-tasks/SKILL.md'), 'utf8')).toContain('never invent or switch a branch');
    expect(await readFile(join(run.cwd, 'skills/org-tasks/SKILL.md'), 'utf8')).toContain('no Task or Project is required');
    expect(await readFile(join(run.cwd, 'skills/org-tasks/SKILL.md'), 'utf8')).toContain('## When to create a task');
    expect(run.subagents).toEqual([{ key: 'helper', description: 'HELPER: helper work', prompt: expect.stringMatching(/a subagent of Acme/) }]);
    expect(run.subagents[0]!.prompt).not.toContain('The person');
    expect(run.subagents[0]!.prompt).not.toContain('Tasks live in Zorg');
    const role = await readFile(join(run.cwd, '.codex/agents/helper.toml'), 'utf8');
    expect(role).toMatch(/^name = "helper"\ndescription = "HELPER: helper work"\ndeveloper_instructions = ".*"\n$/s);
    await run.release();
    expect(existsSync(run.cwd)).toBe(false);
    await workspaces.prepare({ runId: 'run-2', organization: 'Acme', primaryKey: 'other', agents: [agent('other', null)], skills: [] });
    await workspaces.clear();
    expect(existsSync(join(directory, 'runs'))).toBe(false);
  });
});

describe('definition rules', () => {
  it('validates skill files, agent graphs and reads skill descriptions', () => {
    expect(validateSkillFiles({ 'SKILL.md': 'x', 'b.md': 'y' })).toBe(validateSkillFiles({ 'b.md': 'y', 'SKILL.md': 'x' }));
    const tooMany = Object.fromEntries([['SKILL.md', 'x'], ...Array.from({ length: 100 }, (_, index) => [`f${index}.md`, 'x'])]);
    expect(() => validateSkillFiles(tooMany)).toThrow('at most 100 files');
    expect(() => validateSkillFiles(Object.fromEntries([['SKILL.md', 'x'], ...Array.from({ length: 11 }, (_, index) => [`f${index}.md`, 'x'.repeat(99_000)])]))).toThrow('too large');
    expect(() => validateSkillFiles({ 'SKILL.md': ' ' })).toThrow(DefinitionError);
    expect(() => validateSkillFiles({ 'SKILL.md': 'x', '.hidden': 'x' })).toThrow('Invalid file path');
    expect(() => validateSkillFiles({ 'SKILL.md': 'x', references: 'File', 'references/a.md': 'Child' })).toThrow(/conflict|ancestor/i);
    expect(() => assertFileTree(['SKILL.md', 'skill.md'])).toThrow(/conflict/i);
    expect(() => assertAgentGraph([])).toThrow('at least one agent');
    expect(() => assertAgentGraph([{ key: 'lead', reportsTo: null }, { key: 'helper', reportsTo: 'lead' }, { key: 'nested', reportsTo: 'helper' }])).toThrow(/direct|depth|primary/i);
    expect(() => assertAgentGraph([{ key: 'a', reportsTo: 'b' }, { key: 'b', reportsTo: 'c' }, { key: 'c', reportsTo: 'b' }, { key: 'd', reportsTo: null }])).toThrow('cycle');
    expect(skillDescription('---\ndescription: Use it\n---\nBody')).toBe('Use it');
    expect(skillDescription('No header')).toBeUndefined();
    expect(skillDescription('---\nname: x\n---\n')).toBeUndefined();
    expect(BUILTIN_SKILLS.map((skill) => skill.id)).toEqual(['builtin:org-definitions', 'builtin:org-delegation', 'builtin:org-gcloud', 'builtin:org-google-drive', 'builtin:org-local-runner', 'builtin:org-tasks']);
  });
});

describe('importing a definitions folder', () => {
  it('loads projects, repositories, skills and agents, records the import as a closed ORG task and versions repeats', async () => {
    const connection = await connectionFor(join(directory, 'app.db'));
    const store = await openPersistence(connection);
    try {
      await initialize(store, { organization: { key: 'AUR', name: 'Aurora' } } as never, 'admin@example.com', 'hash', join(directory, 'initial'), 'pw');
      const actor = await adminActor(store, 'admin@example.com');
      const first = await importDefinitions(store, { root: DEFINITIONS, organizationId: actor.organizationId, actorId: actor.id, now: new Date() });
      expect(first).toMatchObject({ projects: 2, agents: 2, skills: 18, task: { identifier: 'ORG-1', status: 'done' } });
      const definitions = store.definitions.in(actor.organizationId);
      expect((await definitions.agents()).map((entry) => [entry.key, entry.version])).toEqual([['ceo', 2], ['worker', 1]]);
      expect((await definitions.agents())[0]!.instructions).toMatch(/^# CEO[\s\S]*# Soul|SOUL/);
      await importDefinitions(store, { root: DEFINITIONS, organizationId: actor.organizationId, actorId: actor.id, now: new Date() });
      expect((await definitions.agents()).map((entry) => entry.version)).toEqual([3, 2]);
      expect((await definitions.projects()).find((project) => project.key === 'STL')!.repositories).toHaveLength(3);
    } finally { await connection.close(); }
  });

  it('runs as an operator command against the data directory', async () => {
    const connection = await connectionFor(join(directory, 'app.db'));
    const store = await openPersistence(connection);
    await initialize(store, { organization: { key: 'AUR', name: 'Aurora' } } as never, 'admin@example.com', 'hash', join(directory, 'initial'), 'pw');
    await connection.close();
    // The operator core uses an isolated connection; the executable still validates its argument boundary in a subprocess.
    const cli = async (...args: string[]) => importForOperator(args, await connectionFor(join(directory, 'app.db')));
    expect(await cli(DEFINITIONS, 'AUR', 'ADMIN@example.com')).toMatch(/^Imported 2 projects, 2 agents and 18 skills into Aurora \(recorded as ORG-1\)\./);
    await expect(cli(DEFINITIONS, 'other', 'admin@example.com')).rejects.toThrow(/not an admin of that organization/);
    expect(() => execFileSync(process.execPath, ['--import', 'tsx', 'apps/api/src/import-cli.ts'], { env: { ...process.env, ZORG_DATA_DIR: directory }, encoding: 'utf8', stdio: 'pipe' })).toThrow(/Usage: import-cli/);
  });
});
