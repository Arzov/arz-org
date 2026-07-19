import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  fetchAllLabels,
  loadTaxonomy,
  planLabelSync,
  runLabelSync,
  syncLabels,
  validateTaxonomy,
  writeStdout,
} from './sync-labels.mjs';

const taxonomy = await loadTaxonomy();

function clone(value) {
  return structuredClone(value);
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

test('taxonomy is canonical, scope-complete, one-level, and independent from GitHub Projects', () => {
  assert.equal(validateTaxonomy(taxonomy), taxonomy);
  assert.equal(taxonomy.repository, 'Arzov/arz-workspace');
  assert.equal(taxonomy.hierarchy.maximumChildDepth, 1);
  assert.equal(taxonomy.hierarchy.githubProjectRequired, false);
  assert.deepEqual(Object.keys(taxonomy.workTypes), ['initiative', 'feature', 'task', 'bug', 'chore', 'campaign', 'decision', 'skill-candidate']);
  assert.deepEqual(Object.keys(taxonomy.scopeCodes.registered), ['org', 'arz', 'stg']);
  assert.equal(taxonomy.scopeCodes.visibleIdDerivation, "uppercase(scope-code) + '-' + central-issue-number");
  assert.equal(taxonomy.scopeCodes.branchTokenDerivation, "lowercase(scope-code) + '-' + central-issue-number");
  assert.deepEqual(
    taxonomy.labels.filter((label) => label.name.startsWith('scope:')).map((label) => label.name),
    ['scope:org', 'scope:arz', 'scope:stg'],
  );
  assert.equal(taxonomy.labels.some((label) => label.name.startsWith('project:')), false);
  assert.equal(new Set(taxonomy.labels.map((label) => label.name)).size, taxonomy.labels.length);
  assert.deepEqual(taxonomy.states, [
    { name: 'state:todo', order: 0, terminal: false },
    { name: 'state:ready', order: 1, terminal: false },
    { name: 'state:in-progress', order: 2, terminal: false },
    { name: 'state:blocked', order: 3, terminal: false },
    { name: 'state:review', order: 4, terminal: false },
    { name: 'state:done', order: 5, terminal: true },
    { name: 'state:cancelled', order: 6, terminal: true },
  ]);
  assert.equal(taxonomy.lifecycle.initialState, 'state:todo');
  assert.deepEqual(taxonomy.lifecycle.allowedTransitions['state:todo'], ['state:ready', 'state:blocked', 'state:cancelled']);
  assert.deepEqual(taxonomy.lifecycle.projectStatus, {
    fieldName: 'Status',
    canonicalRecord: 'issue',
    values: {
      'state:todo': 'Todo',
      'state:ready': 'Ready',
      'state:in-progress': 'In Progress',
      'state:review': 'Review',
      'state:done': 'Done',
      'state:blocked': 'Blocked',
      'state:cancelled': 'Cancelled',
    },
  });
  assert.ok(taxonomy.labels.some((label) => label.name === 'state:cancelled'));
  assert.equal(taxonomy.lifecycle.automaticTransitions, false);
  assert.deepEqual(taxonomy.lifecycle.allowedTransitions['state:done'], []);
  assert.deepEqual(taxonomy.lifecycle.allowedTransitions['state:cancelled'], []);
  assert.deepEqual(taxonomy.lifecycle.terminalStates['state:done'], {
    issueStatus: 'closed',
    stateReason: 'completed',
    humanGate: 'verified-acceptance-or-human-approved-final-merge',
  });
  assert.deepEqual(taxonomy.lifecycle.terminalStates['state:cancelled'], {
    issueStatus: 'closed',
    stateReason: 'not_planned',
    humanGate: 'explicit-human-approval',
    rationaleRequired: true,
  });
  assert.deepEqual(taxonomy.lifecycle.reopen, {
    humanApprovalRequired: true,
    issueStatus: 'open',
    targetState: 'state:todo',
    reassess: ['scope', 'dependencies', 'validation', 'branch', 'targetDate'],
  });
  assert.deepEqual(taxonomy.planning.readyGate.required, [
    'accountableOwner',
    'scope',
    'department',
    'acceptanceOrOutcome',
    'dependencies',
    'validationAndEvidence',
    'humanGates',
    'branchDecision',
    'targetDate',
  ]);
  assert.equal(taxonomy.planning.targetDate.fieldName, 'Target Date');
  assert.equal(taxonomy.planning.targetDate.fieldType, 'DATE');
  assert.equal(taxonomy.planning.targetDate.projectDependencyForExecution, false);
  assert.equal(taxonomy.planning.targetDate.humanApprovalRequired, true);
  assert.equal(taxonomy.planning.targetDate.issueTimelineRecordRequired, true);
  assert.equal(taxonomy.planning.targetDate.automaticTransition, false);
  assert.equal(taxonomy.closure.automaticClosure, false);
  assert.equal(taxonomy.closure.leavesMayCloseOrReopen, false);
  assert.deepEqual(taxonomy.planning.branchDecision.noBranchStorage, ['issue']);
  assert.deepEqual(taxonomy.portfolio, {
    title: 'Arzov Work',
    canonicalRecord: 'issue',
    metadataOnly: true,
    identityField: { name: 'Scope', type: 'SINGLE_SELECT', options: ['ORG', 'ARZ', 'STG'] },
    soleView: {
      name: 'Portfolio',
      layout: 'table',
      visibleColumns: ['Title', 'Assignees', 'Status', 'Scope', 'Department', 'Priority', 'Target Date'],
    },
    externalMigration: { status: 'pending-human-evidence', cliRenameSupported: false },
  });
});

test('taxonomy validation rejects schema, repository, labels, colors, descriptions, type drift, hierarchy, scope, and ID drift', () => {
  const cases = [
    { ...taxonomy, schemaVersion: 2 },
    { ...taxonomy, repository: 'Arzov/stg-app' },
    { ...taxonomy, labels: [] },
    { ...taxonomy, labels: [{ name: 'Bad Label', color: 'FFFFFF', description: 'x' }] },
    { ...taxonomy, labels: [{ name: 'type:task', color: 'fff', description: 'x' }] },
    { ...taxonomy, labels: [{ name: 'type:task', color: 'FFFFFF', description: '' }] },
    { ...taxonomy, labels: [{ name: 'type:task', color: 'FFFFFF', description: 'x'.repeat(101) }] },
    { ...taxonomy, labels: [taxonomy.labels[0], taxonomy.labels[0]] },
    { ...taxonomy, workTypes: { ...taxonomy.workTypes, task: { ...taxonomy.workTypes.task, label: 'type:other' } } },
    { ...taxonomy, hierarchy: { ...taxonomy.hierarchy, maximumChildDepth: 2 } },
    { ...taxonomy, hierarchy: { ...taxonomy.hierarchy, githubProjectRequired: true } },
    { ...taxonomy, scopeCodes: { ...taxonomy.scopeCodes, visibleIdDerivation: 'custom' } },
    { ...taxonomy, scopeCodes: { ...taxonomy.scopeCodes, registered: { arz: 'Arzov', stg: 'Streeling' } } },
    { ...taxonomy, labels: [...taxonomy.labels, { name: 'project:stg', color: 'FFFFFF', description: 'Legacy identity' }] },
    { ...taxonomy, labels: taxonomy.labels.filter((label) => label.name !== 'scope:org') },
  ];
  for (const candidate of cases) assert.throws(() => validateTaxonomy(candidate));
});

test('taxonomy validation fails closed on lifecycle, terminal, planning, closure, and reopen drift', () => {
  const mutations = [
    (candidate) => { candidate.states.pop(); },
    (candidate) => { candidate.states[1].order = 7; },
    (candidate) => { candidate.states[5].terminal = false; },
    (candidate) => { candidate.labels = candidate.labels.filter((label) => label.name !== 'state:cancelled'); },
    (candidate) => { candidate.lifecycle.initialState = 'state:ready'; },
    (candidate) => { candidate.lifecycle.allowedTransitions['state:ready'].push('state:done'); },
    (candidate) => { candidate.lifecycle.allowedTransitions['state:done'].push('state:todo'); },
    (candidate) => { delete candidate.lifecycle.allowedTransitions['state:blocked']; },
    (candidate) => { candidate.lifecycle.automaticTransitions = true; },
    (candidate) => { candidate.lifecycle.terminalStates['state:done'].issueStatus = 'open'; },
    (candidate) => { candidate.lifecycle.terminalStates['state:done'].humanGate = 'automatic'; },
    (candidate) => { candidate.lifecycle.terminalStates['state:cancelled'].stateReason = 'completed'; },
    (candidate) => { candidate.lifecycle.terminalStates['state:cancelled'].rationaleRequired = false; },
    (candidate) => { candidate.lifecycle.reopen.humanApprovalRequired = false; },
    (candidate) => { candidate.lifecycle.reopen.issueStatus = 'closed'; },
    (candidate) => { candidate.lifecycle.reopen.targetState = 'state:ready'; },
    (candidate) => { candidate.lifecycle.reopen.reassess.pop(); },
    (candidate) => { candidate.planning.readyGate.required.pop(); },
    (candidate) => { candidate.planning.branchDecision.noBranchStorage.push('shared-drive'); },
    (candidate) => { candidate.planning.projectRole = 'canonical-work-record'; },
    (candidate) => { candidate.planning.targetDate.fieldType = 'TEXT'; },
    (candidate) => { candidate.planning.targetDate.meaning = 'Start date'; },
    (candidate) => { candidate.planning.targetDate.issueTimelineRecordRequired = false; },
    (candidate) => { candidate.planning.targetDate.synchronizeToProject = false; },
    (candidate) => { candidate.planning.targetDate.projectDependencyForExecution = true; },
    (candidate) => { candidate.planning.targetDate.automaticTransition = true; },
    (candidate) => { candidate.planning.branchDecision.branchOnlyForVersionedArtifact = false; },
    (candidate) => { candidate.closure.nonCode.humanAcceptanceRequired = false; },
    (candidate) => { candidate.closure.code.humanApprovedFinalMergeRequired = false; },
    (candidate) => { candidate.closure.code.approvedClosingReferenceRequired = false; },
    (candidate) => { candidate.closure.code.authorizedRepairClose.separateAuthorizationRequired = false; },
    (candidate) => { candidate.closure.code.authorizedRepairClose.mergeVerificationRequired = false; },
    (candidate) => { candidate.closure.cancelled.closeStateReason = 'completed'; },
    (candidate) => { candidate.closure.automaticClosure = true; },
    (candidate) => { candidate.closure.leavesMayCloseOrReopen = true; },
    (candidate) => { candidate.portfolio.identityField.name = 'Project'; },
    (candidate) => { candidate.portfolio.identityField.options.pop(); },
    (candidate) => { candidate.portfolio.soleView.visibleColumns[3] = 'Project'; },
    (candidate) => { candidate.portfolio.externalMigration.status = 'complete'; },
  ];
  for (const mutate of mutations) {
    const candidate = clone(taxonomy);
    mutate(candidate);
    assert.throws(() => validateTaxonomy(candidate));
  }
});

test('label planning reports deterministic create, update, and no-op operations without deleting extras', () => {
  const canonical = [
    { name: 'type:task', color: 'ABCDEF', description: 'Task' },
    { name: 'state:ready', color: '123456', description: 'Ready' },
    { name: 'work:child', color: '654321', description: 'Child' },
  ];
  const existing = [
    { name: 'type:task', color: 'abcdef', description: 'Task' },
    { name: 'State:Ready', color: '000000', description: 'Old' },
    { name: 'unmanaged', color: 'FFFFFF', description: 'Preserved' },
  ];
  assert.deepEqual(planLabelSync(canonical, existing), {
    create: [{ name: 'work:child', color: '654321', description: 'Child' }],
    update: [{ currentName: 'State:Ready', desired: { name: 'state:ready', color: '123456', description: 'Ready' } }],
    unchanged: ['type:task'],
  });
  assert.throws(() => planLabelSync(null, []), /must be arrays/);
  assert.throws(() => planLabelSync(canonical, [existing[0], { ...existing[0], name: 'Type:Task' }]), /duplicate label/i);
  assert.throws(() => planLabelSync(canonical, [{ name: 'project:stg', color: 'FFFFFF', description: 'Legacy' }]), /legacy project identity/i);
});

test('label planning compares color and description independently and normalizes null descriptions', () => {
  const canonical = [
    { name: 'state:ready', color: '123456', description: 'Ready' },
    { name: 'state:review', color: 'ABCDEF', description: 'Review' },
    { name: 'state:done', color: '654321', description: '' },
  ];
  const existing = [
    { name: 'state:ready', color: '000000', description: 'Ready' },
    { name: 'state:review', color: 'abcdef', description: 'Old' },
    { name: 'state:done', color: '654321', description: null },
  ];
  const plan = planLabelSync(canonical, existing);
  assert.equal(plan.update.length, 2);
  assert.deepEqual(plan.unchanged, ['state:done']);
});

test('dry-run uses injected existing labels and performs no fetch or mutation', async () => {
  let fetched = false;
  const result = await syncLabels({
    taxonomy,
    existingLabels: taxonomy.labels,
    dryRun: true,
    fetchImpl: async () => { fetched = true; throw new Error('must not fetch'); },
  });
  assert.equal(result.dryRun, true);
  assert.equal(result.create.length, 0);
  assert.equal(result.update.length, 0);
  assert.equal(result.unchanged.length, taxonomy.labels.length);
  assert.equal(fetched, false);
});

test('sync refuses every repository except the central workspace before API access', async () => {
  await assert.rejects(() => syncLabels({ repository: 'Arzov/stg-app', taxonomy, existingLabels: [], dryRun: true }), (error) => error.code === 'REPOSITORY_REFUSED');
});

test('label fetching paginates with a hard stop on the first short page', async () => {
  const calls = [];
  const client = {
    async request(method, path) {
      calls.push({ method, path });
      const page = Number(new URL(`https://example.test${path}`).searchParams.get('page'));
      return { status: 200, data: page === 1 ? Array.from({ length: 100 }, (_, index) => ({ name: `label-${index}` })) : [{ name: 'last' }] };
    },
  };
  const labels = await fetchAllLabels(client);
  assert.equal(labels.length, 101);
  assert.equal(calls.length, 2);
  assert.match(calls[0].path, /per_page=100/);
  await assert.rejects(() => fetchAllLabels({ request: async () => ({ status: 200, data: {} }) }), (error) => error.code === 'API_FAILURE');
});

test('label fetching fails closed at the pagination safety limit', async () => {
  let calls = 0;
  const client = { request: async () => { calls += 1; return { status: 200, data: Array.from({ length: 100 }, (_, index) => ({ name: `${calls}-${index}` })) }; } };
  await assert.rejects(() => fetchAllLabels(client), /safety limit/);
  assert.equal(calls, 100);
});

test('apply mode creates and updates only changed canonical labels', async () => {
  const existing = taxonomy.labels.slice(2).map((label, index) => index === 0 ? { ...label, color: '000000', description: 'Old' } : label);
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (init.method === 'POST') return jsonResponse({ id: 1 }, 201);
    if (init.method === 'PATCH') return jsonResponse({ id: 2 });
    throw new Error(`Unexpected ${init.method}`);
  };
  const result = await syncLabels({ taxonomy, token: 'write-token', fetchImpl, dryRun: false, existingLabels: existing });
  assert.equal(result.create.length, 2);
  assert.equal(result.update.length, 1);
  assert.equal(calls.filter((call) => call.init.method === 'POST').length, 2);
  assert.equal(calls.filter((call) => call.init.method === 'PATCH').length, 1);
  assert.equal(calls.every((call) => call.init.headers.Authorization === 'Bearer write-token'), true);
});

test('apply no-op performs reads only and API failures are redacted', async () => {
  let calls = 0;
  const noOp = await syncLabels({ taxonomy, token: 'token', dryRun: false, existingLabels: taxonomy.labels, fetchImpl: async () => { calls += 1; return jsonResponse({}); } });
  assert.equal(noOp.unchanged.length, taxonomy.labels.length);
  assert.equal(calls, 0);

  const fetchImpl = async () => jsonResponse({ message: 'write-token denied' }, 500);
  await assert.rejects(
    () => syncLabels({ taxonomy, token: 'write-token', fetchImpl, dryRun: false, existingLabels: [] }),
    (error) => error.code === 'API_FAILURE' && !error.message.includes('write-token'),
  );
});

test('online dry-run fetches current labels but makes no write request', async () => {
  const methods = [];
  const result = await syncLabels({
    taxonomy,
    token: 'read-token',
    dryRun: true,
    fetchImpl: async (_url, init) => {
      methods.push(init.method);
      return jsonResponse(taxonomy.labels);
    },
  });
  assert.deepEqual(methods, ['GET']);
  assert.equal(result.unchanged.length, taxonomy.labels.length);
});

test('CLI defaults to an offline dry-run when an existing-label file is supplied', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'arz-label-test-'));
  const existingPath = join(directory, 'labels.json');
  await writeFile(existingPath, '[]\n', 'utf8');
  const output = [];
  try {
    const result = await runLabelSync({
      args: ['--repo', 'Arzov/arz-workspace', '--existing-labels', existingPath],
      env: {},
      fetchImpl: async () => { throw new Error('must remain offline'); },
      write: (line) => output.push(line),
    });
    assert.equal(result.dryRun, true);
    assert.equal(result.create.length, taxonomy.labels.length);
    assert.equal(output.join('').includes('GITHUB_TOKEN'), false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('CLI apply parsing requires token-backed API operations and rejects dangling arguments', async () => {
  await assert.rejects(() => runLabelSync({ args: ['--repo'], env: {} }), (error) => error.code === 'INVALID_ARGUMENT');
  await assert.rejects(() => runLabelSync({ args: ['--apply', '--repo', 'Arzov/arz-workspace'], env: {} }), (error) => error.code === 'TOKEN_REQUIRED');
});

test('CLI apply fetches and creates labels using the environment repository default', async () => {
  const methods = [];
  const output = [];
  const result = await runLabelSync({
    args: ['--apply'],
    env: { GITHUB_REPOSITORY: 'Arzov/arz-workspace', GITHUB_TOKEN: 'write-token' },
    fetchImpl: async (_url, init) => {
      methods.push(init.method);
      if (init.method === 'GET') return jsonResponse([]);
      return jsonResponse({ id: methods.length }, 201);
    },
    write: (line) => output.push(line),
  });
  assert.equal(result.create.length, taxonomy.labels.length);
  assert.equal(methods[0], 'GET');
  assert.equal(methods.filter((method) => method === 'POST').length, taxonomy.labels.length);
  assert.equal(output.join('').includes('write-token'), false);
});

test('default sync options fail closed on a missing taxonomy', async () => {
  await assert.rejects(() => syncLabels(), /Unsupported taxonomy version/);
});

test('stdout writer emits one newline without transformation', () => {
  const original = process.stdout.write;
  let output = '';
  process.stdout.write = (value) => { output += value; return true; };
  try {
    writeStdout('safe-output');
  } finally {
    process.stdout.write = original;
  }
  assert.equal(output, 'safe-output\n');
});
