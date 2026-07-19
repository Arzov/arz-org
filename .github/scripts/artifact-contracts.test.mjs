import assert from 'node:assert/strict';
import { access, readdir, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseDocument } from '../../.opencode/node_modules/yaml/dist/index.js';

const root = fileURLToPath(new URL('../../', import.meta.url));

async function exists(path) {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function text(path) {
  return readFile(join(root, path), 'utf8');
}

async function filesBelow(path, { ignore = new Set() } = {}) {
  const absolute = join(root, path);
  if (!(await exists(absolute))) return [];
  const output = [];
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (ignore.has(entry.name)) continue;
      const child = join(directory, entry.name);
      if (entry.isDirectory()) await visit(child);
      else if (entry.isFile()) output.push(relative(root, child));
    }
  }
  await visit(absolute);
  return output.sort();
}

function frontmatter(source) {
  const match = /^---\n([\s\S]*?)\n---/.exec(source);
  assert.ok(match, 'Agent must have YAML frontmatter.');
  return match[1];
}

test('root OpenCode configuration discovers only approved stable paths and protects sensitive artifacts', async () => {
  const configSource = await text('opencode.json');
  const config = JSON.parse(configSource);
  assert.equal(config.default_agent, 'org-ceo');
  assert.notEqual(config.share, true);
  assert.doesNotMatch(configSource, /projects\/arzov\/\.opencode\/skills/);
  assert.doesNotMatch(configSource, /skill-candidates/);
  for (const boundary of ['.env', 'credentials', 'service-account', 'keystore', 'release']) {
    assert.match(configSource.toLowerCase(), new RegExp(boundary.replace('.', '\\.')));
  }
});

test('agent discovery yields exactly three leaders and two non-delegating leaves', async () => {
  const directory = join(root, '.opencode/agents');
  const names = (await readdir(directory)).filter((name) => name.endsWith('.md')).sort();
  assert.deepEqual(names, ['grw-cgo.md', 'grw-social-acquisition.md', 'org-ceo.md', 'tch-cto.md', 'tch-developer.md']);
  const leaderTargets = {
    'org-ceo': ['tch-cto', 'grw-cgo'],
    'tch-cto': ['tch-developer'],
    'grw-cgo': ['grw-social-acquisition'],
  };
  for (const [leader, targets] of Object.entries(leaderTargets)) {
    const metadata = frontmatter(await readFile(join(directory, `${leader}.md`), 'utf8'));
    assert.match(metadata, /^\s*task:\s*$/m);
    for (const target of targets) assert.match(metadata, new RegExp(`^\\s*${target}:\\s*allow\\s*$`, 'm'));
  }
  for (const leaf of ['grw-social-acquisition', 'tch-developer']) {
    assert.match(frontmatter(await readFile(join(directory, `${leaf}.md`), 'utf8')), /^\s*task:\s*deny\s*$/m);
  }
});

test('leaf agents explicitly deny delegation, Git-history mutation, publication, and submodule changes', async () => {
  for (const name of ['tch-developer', 'grw-social-acquisition']) {
    const source = (await text(`.opencode/agents/${name}.md`)).toLowerCase();
    assert.match(frontmatter(source), /^\s*task:\s*deny\s*$/m);
    for (const boundary of ['stage', 'commit', 'amend', 'push', 'tag', 'merge', 'submodule']) {
      assert.match(source, new RegExp(boundary), `${name} must mention the '${boundary}' restriction.`);
    }
    assert.match(source, /pull request|\bpr\b/, `${name} must prohibit PR creation.`);
  }
  const growthLeaf = (await text('.opencode/agents/grw-social-acquisition.md')).toLowerCase();
  assert.match(growthLeaf, /publication|publish/);
  assert.match(growthLeaf, /spend|buy media/);
  assert.match(growthLeaf, /outreach/);
});

test('taxonomy and all eight Issue Forms enforce scope identity and one-level central work without a Project dependency', async () => {
  const taxonomy = JSON.parse(await text('.github/issue-taxonomy.json'));
  const expectedTypes = ['initiative', 'feature', 'task', 'bug', 'chore', 'campaign', 'decision', 'skill-candidate'];
  assert.deepEqual(Object.keys(taxonomy.workTypes), expectedTypes);
  assert.equal(taxonomy.hierarchy.maximumChildDepth, 1);
  assert.equal(taxonomy.hierarchy.githubProjectRequired, false);
  assert.deepEqual(Object.keys(taxonomy.scopeCodes.registered), ['org', 'arz', 'stg']);
  assert.deepEqual(taxonomy.labels.filter(({ name }) => name.startsWith('scope:')).map(({ name }) => name), ['scope:org', 'scope:arz', 'scope:stg']);
  assert.equal(taxonomy.labels.some(({ name }) => name.startsWith('project:')), false);
  const forms = (await readdir(join(root, '.github/ISSUE_TEMPLATE'))).filter((name) => name.endsWith('.yml') && name !== 'config.yml').sort();
  assert.deepEqual(forms, expectedTypes.map((name) => `${name}.yml`).sort());
  for (const form of forms) {
    const source = await text(`.github/ISSUE_TEMPLATE/${form}`);
    assert.match(source, /^name:/m);
    assert.match(source, /^description:/m);
    assert.match(source, /^body:/m);
    assert.doesNotMatch(source, /^projects:/m);
    assert.match(source, /^\s+id:\s*scope_code$/m);
    assert.match(source, /ORG.*company scope/i);
    assert.match(source, /ARZ.*STG.*project scopes/i);
    assert.match(source, /ORG.*TCH.*GRW.*department/i);
    assert.doesNotMatch(source, /Shared Sheet|Shared Drive/i);
  }
  const config = await text('.github/ISSUE_TEMPLATE/config.yml');
  assert.match(config, /^blank_issues_enabled:\s*false$/m);
  assert.match(config, /^contact_links:\s*\[\]$/m);
});

test('all Issue Forms collect the common planning, evidence, branch, Target Date, and human terminal contract', async () => {
  const forms = ['initiative', 'feature', 'task', 'bug', 'chore', 'campaign', 'decision', 'skill-candidate'];
  const requiredIds = [
    'owner',
    'scope_code',
    'department',
    'dependencies',
    'acceptance',
    'validation',
    'evidence',
    'branch_decision',
    'target_date',
    'human_gates',
    'terminal_contract',
  ];
  for (const form of forms) {
    const source = await text(`.github/ISSUE_TEMPLATE/${form}.yml`);
    const ids = new Set([...source.matchAll(/^\s+-?\s*id:\s*([a-z0-9_]+)\s*$/gm)].map((match) => match[1]));
    for (const id of requiredIds) assert.ok(ids.has(id), `${form} must collect '${id}'.`);
    assert.match(source, /Target Date/);
    assert.match(source, /Project DATE field/);
    assert.match(source, /Issue timeline/);
    assert.match(source, /not a start date, SLA, deployment date, or automatic state transition/);
    assert.match(source, /human approval/i);
    assert.match(source, /state:done/);
    assert.match(source, /state:cancelled/);
    assert.match(source, /not planned/i);
    assert.match(source, /state:todo/);
    for (const reassessment of ['scope', 'dependencies', 'validation', 'branch', 'Target Date']) {
      assert.match(source, new RegExp(reassessment, 'i'), `${form} must mention ${reassessment} reassessment.`);
    }
  }
});

test('Issue Forms retain type-specific planning and closure distinctions', async () => {
  const initiative = await text('.github/ISSUE_TEMPLATE/initiative.yml');
  assert.match(initiative, /parent-only/i);
  assert.match(initiative, /not executable/i);
  assert.match(initiative, /No branch/);

  for (const form of ['feature', 'task', 'bug', 'chore', 'skill-candidate']) {
    assert.match(await text(`.github/ISSUE_TEMPLATE/${form}.yml`), /versioned repository artifact/);
  }
  for (const form of ['feature', 'task', 'bug', 'chore']) {
    const source = await text(`.github/ISSUE_TEMPLATE/${form}.yml`);
    assert.match(source, /human-approved final merge/i);
    assert.match(source, /approved closing reference/i);
    assert.match(source, /authorized repair close/i);
  }

  const campaign = await text('.github/ISSUE_TEMPLATE/campaign.yml');
  assert.match(campaign, /Issue body, comments, or attachments/);
  assert.match(campaign, /Do not create one Issue per post/);
  assert.match(campaign, /planning-only/i);
  assert.match(campaign, /publication, spend, outreach, or measurement/i);
  assert.match(campaign, /Publication or measurement acceptance remains open/i);

  const decision = await text('.github/ISSUE_TEMPLATE/decision.yml');
  assert.match(decision, /No branch/);
  assert.match(decision, /explicit human acceptance/i);

  const skillCandidate = await text('.github/ISSUE_TEMPLATE/skill-candidate.yml');
  assert.match(skillCandidate, /acceptance does not promote/i);
  assert.match(skillCandidate, /promotion/i);
});

test('all Issue Forms parse as YAML with the expected top-level schema', async () => {
  for (const form of ['initiative', 'feature', 'task', 'bug', 'chore', 'campaign', 'decision', 'skill-candidate']) {
    const document = parseDocument(await text(`.github/ISSUE_TEMPLATE/${form}.yml`), { prettyErrors: true });
    assert.deepEqual(document.errors, [], `${form} must be valid YAML.`);
    const value = document.toJS();
    assert.equal(typeof value.name, 'string');
    assert.equal(typeof value.description, 'string');
    assert.equal(typeof value.title, 'string');
    assert.ok(Array.isArray(value.labels));
    assert.ok(Array.isArray(value.body));
    const fields = new Map(value.body.filter((item) => item.id).map((item) => [item.id, item]));
    for (const id of ['owner', 'scope_code', 'department', 'dependencies', 'acceptance', 'validation', 'evidence', 'target_date', 'human_gates']) {
      assert.equal(fields.get(id)?.validations?.required, true, `${form}.${id} must be required.`);
    }
    for (const id of ['branch_decision', 'terminal_contract']) {
      const field = fields.get(id);
      const requiredByValidation = field?.validations?.required === true;
      const requiredByOptions = field?.attributes?.options?.every((option) => option.required === true) === true;
      assert.ok(requiredByValidation || requiredByOptions, `${form}.${id} must be required.`);
    }
    assert.equal(fields.size, value.body.filter((item) => item.id).length, `${form} field IDs must be unique.`);
  }
});

test('target portfolio identity is Scope while external migration remains pending human evidence', async () => {
  const taxonomy = JSON.parse(await text('.github/issue-taxonomy.json'));
  assert.deepEqual(taxonomy.portfolio.identityField, { name: 'Scope', type: 'SINGLE_SELECT', options: ['ORG', 'ARZ', 'STG'] });
  assert.deepEqual(taxonomy.portfolio.soleView, {
    name: 'Portfolio',
    layout: 'table',
    visibleColumns: ['Title', 'Assignees', 'Status', 'Scope', 'Department', 'Priority', 'Target Date'],
  });
  assert.deepEqual(taxonomy.portfolio.externalMigration, { status: 'pending-human-evidence', cliRenameSupported: false });
});

test('repository identity migration targets the sole ORG governance exception and remains human-gated', async () => {
  const target = 'Arzov/arz-org';
  const source = ['Arzov', 'arz-workspace'].join('/');
  const taxonomy = JSON.parse(await text('.github/issue-taxonomy.json'));
  const gitflow = JSON.parse(await text('.github/gitflow/contract.json'));
  assert.equal(taxonomy.repository, target);
  assert.equal(gitflow.centralIssueRepository, target);
  assert.equal(gitflow.closing.centralReferencePattern, `${target}#{central-issue-number}`);

  const activeRoots = [
    '.github',
    '.opencode/agents',
    '.opencode/skills',
    '.opencode/knowledge',
    '.opencode/specs/org-llm-wiki',
    '.opencode/specs/org-repository-identity-migration',
    '.opencode/specs/org-responsibility-boundaries',
  ];
  for (const activeRoot of activeRoots) {
    for (const path of await filesBelow(activeRoot, { ignore: new Set(['node_modules']) })) {
      if (!/\.(?:json|md|mjs|js|ya?ml)$/.test(path)) continue;
      assert.doesNotMatch(await text(path), new RegExp(source.replace('/', '\\/')), `${path} retains the pre-rename identity.`);
    }
  }
  for (const path of (await filesBelow('docs')).filter((value) => value.endsWith('.md'))) {
    if (path.endsWith('repository-identity-migration.md') || path.endsWith('github-project-preview.md')) continue;
    assert.doesNotMatch(await text(path), new RegExp(source.replace('/', '\\/')), `${path} retains the pre-rename identity.`);
  }
  for (const path of ['README.md', 'projects/arzov/README.md', 'projects/streeling/README.md']) {
    assert.doesNotMatch(await text(path), new RegExp(source.replace('/', '\\/')), `${path} retains the pre-rename identity.`);
  }

  const projectGuideActive = (await text('docs/operations/github-project-preview.md')).split('## Historical Evidence —')[0];
  assert.doesNotMatch(projectGuideActive, new RegExp(source.replace('/', '\\/')));
  const runbook = await text('docs/operations/repository-identity-migration.md');
  assert.match(runbook, new RegExp(`gh repo rename -R ${source.replace('/', '\\/')} arz-org`));
  assert.match(runbook, /git remote set-url origin https:\/\/github\.com\/Arzov\/arz-org\.git/);
  assert.match(runbook, /sole repository-naming exception/);
  assert.match(runbook, /External GitHub state remains/);
});

test('all specification artifacts use applicable .opencode/specs roots while ARZ and STG remain peer projects', async () => {
  for (const slug of ['org-responsibility-boundaries', 'org-llm-wiki', 'org-repository-identity-migration']) {
    for (const artifact of ['spec.md', 'plan.md', 'tasks.md']) {
      assert.equal(await exists(join(root, `.opencode/specs/${slug}/${artifact}`)), true);
    }
  }
  const supersededCompanyCode = String.fromCharCode(99, 109, 112);
  assert.equal(await exists(join(root, `.opencode/specs/${supersededCompanyCode}-responsibility-boundaries`)), false);
  assert.equal(await exists(join(root, `.opencode/specs/${supersededCompanyCode}-llm-wiki`)), false);
  for (const slug of ['arz-agentic-ops', 'arz-global-work-project', 'arz-work-management']) {
    for (const artifact of ['spec.md', 'plan.md', 'tasks.md']) {
      assert.equal(await exists(join(root, `.opencode/specs/history/${slug}/${artifact}`)), true);
    }
  }

  assert.equal(await exists(join(root, 'projects/arzov/specs')), false);
  assert.equal(await exists(join(root, 'projects/streeling/specs')), false);
  for (const project of ['arzov', 'streeling']) {
    const artifacts = (await filesBelow(`projects/${project}/.opencode/specs`))
      .filter((path) => /\/(?:spec|plan|tasks)\.md$/.test(path));
    const scope = project === 'arzov' ? 'arz' : 'stg';
    for (const path of artifacts) {
      assert.match(path, new RegExp(`^projects/${project}/\\.opencode/specs/(?:history/|${scope}-)`));
    }
  }

  const ceo = await text('.opencode/agents/org-ceo.md');
  assert.match(ceo, /projects\/\*\/\.opencode\/specs\/\*\*/);
  assert.doesNotMatch(ceo, /projects\/\*\/specs\/\*\*/);
  for (const path of [
    '.opencode/skills/sdd/SKILL.md',
    '.opencode/skills/org-ceo-playbook/SKILL.md',
    '.opencode/skills/tch-cto-playbook/SKILL.md',
    '.opencode/skills/commit/SKILL.md',
    '.opencode/skills/work-management/references/work-management.md',
    '.opencode/skills/github-operations/SKILL.md',
    'README.md',
    'docs/AGENTS.md',
  ]) {
    assert.match(await text(path), /projects\/\{project\}\/\.opencode\/specs\//, `${path} must use the canonical project spec root.`);
  }
  const featureForm = await text('.github/ISSUE_TEMPLATE/feature.yml');
  assert.match(featureForm, /projects\/\{project\}\/\.opencode\/specs\/\{scope-code\}-\{feature\}\/spec\.md/);
  assert.match(featureForm, /Legacy.*projects\/\{project\}\/specs\/.*invalid/i);

  const arz = await text('projects/arzov/README.md');
  const stg = await text('projects/streeling/README.md');
  for (const [code, project, source] of [['ARZ', 'arzov', arz], ['STG', 'streeling', stg]]) {
    assert.match(source, new RegExp(`${code}.*ordinary project|ordinary project.*${code}`, 'i'));
    assert.match(source, new RegExp(`projects/${project}/\\.opencode/specs/`));
  }
});

test('quarantined candidates are absent from discovery and never contain SKILL.md', async () => {
  const candidates = await filesBelow('projects/arzov/.opencode/skill-candidates');
  assert.ok(candidates.length > 0, 'The candidate quarantine documentation must exist.');
  assert.equal(candidates.some((path) => path.endsWith('/SKILL.md')), false);
  const config = await text('opencode.json');
  assert.doesNotMatch(config, /skill-candidates/);
});

test('all participating repositories use only the canonical reusable release workflow caller', async () => {
  for (const repository of ['stg-app', 'stg-api', 'stg-infra']) {
    const base = `projects/streeling/${repository}`;
    const caller = await text(`${base}/.github/workflows/rp.main.yml`);
    assert.match(caller, /uses:\s*Arzov\/arz-org\/\.github\/workflows\/release-process\.reusable\.yml@/);
    assert.match(caller, /ARZOV_OPS_READ_TOKEN/);
    assert.doesNotMatch(caller, /\.\/\.github\/actions\/rp\//);
    for (const action of ['validate-branch-naming', 'cleanup-merged-branch', 'sync-main-to-dev']) {
      assert.equal(await exists(join(root, `${base}/.github/actions/rp/${action}/action.yml`)), false, `${repository} still contains ${action}.`);
    }
  }
});

test('canonical workflows have explicit security boundaries and no deploy coupling', async () => {
  const reusable = await text('.github/workflows/release-process.reusable.yml');
  assert.match(reusable, /ARZOV_OPS_READ_TOKEN:[\s\S]*required:\s*true/);
  assert.match(reusable, /start-release\|start-hotfix[\s\S]*workflow_dispatch/);
  assert.match(reusable, /^concurrency:/m);
  assert.match(reusable, /^permissions:\s*\n\s*contents:\s*read/m);
  assert.doesNotMatch(reusable, /deploy/i);
  assert.doesNotMatch(reusable, /pull-requests:\s*write[\s\S]*validate-pull-request:/);
  const releaseScript = await text('.github/scripts/release-process.mjs');
  assert.doesNotMatch(releaseScript, /\/merges(?:['"`?])/);
  assert.doesNotMatch(releaseScript, /auto[_-]?merge/i);
});

test('root operations use no generic Project API or workflow dependency', async () => {
  const rootWorkflowFiles = await filesBelow('.github/workflows');
  assert.deepEqual(rootWorkflowFiles, ['.github/workflows/quality.yml', '.github/workflows/release-process.reusable.yml']);
  const operationsFiles = [
    ...await filesBelow('.github/ISSUE_TEMPLATE'),
    ...await filesBelow('.github/workflows'),
    '.github/issue-taxonomy.json',
  ];
  for (const path of operationsFiles) {
    const source = await text(path);
    assert.doesNotMatch(source, /^projects:\s*$/m);
    assert.doesNotMatch(source, /projectV2|createProjectV2|updateProjectV2/);
  }
});
