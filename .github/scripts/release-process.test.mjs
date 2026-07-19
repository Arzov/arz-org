import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  PolicyError,
  buildBackportBranch,
  centralIssueReferences,
  cleanupMergedBranch,
  closingReferences,
  createGitHubClient,
  deriveEnvironment,
  findReconciliationSource,
  loadContract,
  parseBranch,
  parseRepository,
  reconcileMainToDev,
  redactSecrets,
  runCommand,
  startRef,
  stripHtmlComments,
  validateCentralIssue,
  validateCleanupEvent,
  validateContract,
  validatePrBody,
  validatePullRequestEvent,
  validateSourceTarget,
  validateStartInput,
  validateVersion,
} from './release-process.mjs';

const contract = await loadContract();
const fullSha = '0123456789abcdef0123456789abcdef01234567';

function childIssue({ number = 42, scope = 'stg', state = 'open', labels = null, pullRequest = false } = {}) {
  return {
    number,
    state,
    labels: labels ?? [{ name: 'work:child' }, { name: `scope:${scope}` }, { name: 'type:task' }],
    ...(pullRequest ? { pull_request: {} } : {}),
  };
}

function parentIssue({ number = 10, labels = null } = {}) {
  return { number, labels: labels ?? [{ name: 'work:parent' }, { name: 'type:initiative' }] };
}

function prEvent({
  source = 'feat/stg-42-add-login',
  target = 'dev',
  body = 'Central Issue: Arzov/arz-workspace#42',
  labels = [],
  merged = false,
  action = 'opened',
  repository = 'Arzov/stg-app',
  sha = fullSha,
} = {}) {
  return {
    action,
    pull_request: {
      number: 9,
      body,
      labels: labels.map((name) => ({ name })),
      merged,
      merged_at: merged ? '2026-07-18T12:00:00Z' : null,
      head: { ref: source, sha, repo: { full_name: repository } },
      base: { ref: target },
    },
  };
}

function fakeClient(handler) {
  const calls = [];
  return {
    calls,
    async request(method, path, options = {}) {
      calls.push({ method, path, options });
      return handler(method, path, options, calls.length - 1);
    },
  };
}

function validIssueClient({ child = childIssue(), parent = parentIssue(), grandparentStatus = 404 } = {}) {
  return fakeClient((_method, path) => {
    if (path.endsWith(`/${child.number}`)) return { status: 200, data: child };
    if (path.endsWith(`/${child.number}/parent`)) return { status: 200, data: parent };
    if (path.endsWith(`/${parent.number}/parent`)) return { status: grandparentStatus, data: grandparentStatus === 404 ? null : parentIssue({ number: 1 }) };
    throw new Error(`Unexpected path ${path}`);
  });
}

function jsonResponse(body, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

test('contract declares the frozen grammar, matrix, starts, reconciliation, and environment intent', () => {
  assert.equal(validateContract(contract), contract);
  assert.deepEqual(Object.keys(contract.branchTypes), ['feat', 'fix', 'chore', 'rel', 'hfx', 'backport']);
  assert.equal(contract.reconciliation.maximumPullRequestsPerSourceSha, 1);
  assert.equal(contract.reconciliation.automaticMerge, false);
  assert.deepEqual(contract.permanentBranches, ['main', 'dev']);
  assert.equal(contract.issuePolicy.maximumChildDepth, 1);
  assert.deepEqual(contract.scopeCodes, ['cmp', 'arz', 'stg']);
  assert.equal(contract.scopeCodePattern, '^[a-z][a-z0-9]{2}$');
  assert.equal(contract.issuePolicy.scopeLabelPrefix, 'scope:');
  assert.equal('projectLabelPrefix' in contract.issuePolicy, false);
  assert.equal(contract.visibleId, '{SCOPE_CODE_UPPER}-{central-issue-number}');
  assert.equal(contract.branchIssueToken, '{scope-code-lower}-{central-issue-number}');
  assert.deepEqual(contract.tagEnvironmentMap.map(({ environment }) => environment), ['DEV', 'PRD', 'PRD']);
});

test('contract validation fails closed on altered frozen values', () => {
  const invalidCases = [
    [{ ...contract, schemaVersion: 2 }, 'INVALID_CONTRACT'],
    [{ ...contract, centralIssueRepository: 'Arzov/other' }, 'INVALID_CONTRACT'],
    [{ ...contract, permanentBranches: ['master', 'develop'] }, 'INVALID_CONTRACT'],
    [{ ...contract, sourceTargetMatrix: { ...contract.sourceTargetMatrix, feat: ['main'] } }, 'INVALID_CONTRACT'],
    [{ ...contract, branchTypes: { ...contract.branchTypes, extra: { target: 'dev', pattern: '^extra$' } } }, 'INVALID_CONTRACT'],
    [{ ...contract, branchTypes: { ...contract.branchTypes, feat: { ...contract.branchTypes.feat, pattern: 3 } } }, 'INVALID_CONTRACT'],
    [{ ...contract, branchTypes: { ...contract.branchTypes, feat: { ...contract.branchTypes.feat, pattern: '[' } } }, 'INVALID_CONTRACT'],
    [{ ...contract, branchTypes: { ...contract.branchTypes, feat: { ...contract.branchTypes.feat, target: 'main' } } }, 'INVALID_CONTRACT'],
    [{ ...contract, branchTypes: { ...contract.branchTypes, feat: undefined } }, 'INVALID_CONTRACT'],
    [{ ...contract, startOperations: { ...contract.startOperations, 'start-release': { source: 'main' } } }, 'INVALID_CONTRACT'],
    [{ ...contract, startOperations: { ...contract.startOperations, 'start-hotfix': { source: 'dev' } } }, 'INVALID_CONTRACT'],
    [{ ...contract, reconciliation: { ...contract.reconciliation, automaticMerge: true } }, 'INVALID_CONTRACT'],
    [{ ...contract, scopeCodes: ['arz', 'stg'] }, 'INVALID_CONTRACT'],
    [{ ...contract, issuePolicy: { ...contract.issuePolicy, scopeLabelPrefix: 'project:' } }, 'INVALID_CONTRACT'],
    [{ ...contract, tagEnvironmentMap: contract.tagEnvironmentMap.map((mapping, index) => index === 1 ? { ...mapping, environment: 'pre-prd' } : mapping) }, 'INVALID_CONTRACT'],
  ];
  for (const [candidate, code] of invalidCases) {
    assert.throws(() => validateContract(candidate), (error) => error.code === code);
  }
});

test('repository validation accepts owner/name and rejects unsafe forms', () => {
  assert.deepEqual(parseRepository('Arzov/stg-app'), { owner: 'Arzov', name: 'stg-app', fullName: 'Arzov/stg-app' });
  for (const value of ['', 'stg-app', 'a/b/c', '../a/b', 'a//b', null]) {
    assert.throws(() => parseRepository(value), /owner\/name/);
  }
});

test('all canonical CMP, ARZ, and STG branch forms parse complete scope IDs, versions, shortnames, and SHA keys', () => {
  const examples = [
    ['feat/cmp-42-agent-policy', { prefix: 'feat', target: 'dev', shortname: 'agent-policy' }],
    ['fix/arz-7-stop-race', { prefix: 'fix', target: 'dev', shortname: 'stop-race' }],
    ['chore/stg-8-update-docs', { prefix: 'chore', target: 'dev', shortname: 'update-docs' }],
    ['rel/stg-42-v1.2.3-mobile-release', { prefix: 'rel', target: 'main', version: '1.2.3', shortname: 'mobile-release' }],
    ['hfx/stg-42-v1.2.4-login-crash', { prefix: 'hfx', target: 'main', version: '1.2.4', shortname: 'login-crash' }],
    ['backport/stg-42-v1.2.4-login-crash-0123456', { prefix: 'backport', target: 'dev', version: '1.2.4', sourceSha7: '0123456' }],
  ];
  for (const [branch, expected] of examples) {
    const parsed = parseBranch(branch, contract);
    assert.equal(parsed.branch, branch);
    const expectedScope = branch.includes('/cmp-') ? 'cmp' : branch.includes('/arz-') ? 'arz' : 'stg';
    assert.equal(parsed.scopeCode, expectedScope);
    assert.equal(parsed.issueNumber, branch.includes('-7-') ? 7 : branch.includes('-8-') ? 8 : 42);
    assert.equal(parsed.visibleId, `${parsed.scopeCode.toUpperCase()}-${parsed.issueNumber}`);
    assert.deepEqual(parsed, { ...parsed, ...expected });
  }
});

test('branch parsing rejects partial prefixes, aliases, malformed IDs, versions, SHA keys, and permanent refs', () => {
  const invalid = [
    '',
    'feature/stg-42-add-login',
    'feat-stg-42-add-login',
    'feat/STG-42-add-login',
    'feat/st-42-add-login',
    'feat/stg-0-add-login',
    'feat/stg-042-add-login',
    'feat/stg-42-Add-Login',
    'feat/stg-42-add_login',
    'feat/stg-42-add-login/extra',
    'feat/abc-42-unregistered-scope',
    'rel/stg-42-v01.2.3-release',
    'rel/stg-42-v1.2-release',
    'backport/stg-42-v1.2.3-release-XYZ1234',
    'backport/stg-42-v1.2.3-release-01234567',
    'main',
    'dev',
    'x'.repeat(256),
  ];
  for (const branch of invalid) assert.throws(() => parseBranch(branch, contract), PolicyError);
});

test('source/target matrix permits only work/backport to dev and release/hotfix to main', () => {
  assert.equal(validateSourceTarget('feat/stg-42-add-login', 'dev', contract).prefix, 'feat');
  assert.equal(validateSourceTarget('rel/stg-42-v1.2.3-release', 'main', contract).prefix, 'rel');
  assert.throws(() => validateSourceTarget('feat/stg-42-add-login', 'main', contract), (error) => error.code === 'INVALID_TARGET_PAIR');
  assert.throws(() => validateSourceTarget('rel/stg-42-v1.2.3-release', 'dev', contract), (error) => error.code === 'INVALID_TARGET_PAIR');
  assert.throws(() => validateSourceTarget('feat/stg-42-add-login', 'preview', contract), (error) => error.code === 'INVALID_TARGET');
});

test('versions and tags use exact semantic and environment mappings', () => {
  assert.equal(validateVersion('0.0.0', contract), '0.0.0');
  assert.equal(validateVersion('12.34.56', contract), '12.34.56');
  assert.equal(deriveEnvironment('v1.2.3-dev.1', contract), 'DEV');
  assert.equal(deriveEnvironment('v1.2.3-rc.2', contract), 'PRD');
  assert.equal(deriveEnvironment('v1.2.3', contract), 'PRD');
  for (const version of [null, '01.2.3', '1.2', 'v1.2.3']) assert.throws(() => validateVersion(version, contract), /Invalid semantic version/);
  for (const tag of [null, '1.2.3', 'v1.2.3-beta.1', 'v1.2.3-dev.0', 'v01.2.3']) assert.throws(() => deriveEnvironment(tag, contract), PolicyError);
});

test('central references ignore template comments and closing references are explicit', () => {
  const body = '<!-- Closes Arzov/arz-workspace#1 -->\nCentral Issue: Arzov/arz-workspace#42\nFixes: Arzov/arz-workspace#42';
  assert.equal(stripHtmlComments(body).includes('#1'), false);
  assert.deepEqual(centralIssueReferences(body), [42, 42]);
  assert.deepEqual(closingReferences(body), [{ keyword: 'fixes', repository: 'Arzov/arz-workspace', issueNumber: 42 }]);
  assert.deepEqual(closingReferences('Resolved #42'), [{ keyword: 'resolved', repository: null, issueNumber: 42 }]);
});

test('PR body requires the matching central child and gates every closing keyword on work:final', () => {
  assert.deepEqual(validatePrBody('Arzov/arz-workspace#42', [], 42, contract), { isFinal: false, references: [42], closings: [] });
  assert.equal(validatePrBody('Closes Arzov/arz-workspace#42', ['work:final'], 42, contract).isFinal, true);
  assert.equal(validatePrBody('Fix: Arzov/arz-workspace#42', [{ name: 'work:final' }], 42, contract).closings.length, 1);
  assert.throws(() => validatePrBody('No reference', [], 42, contract), (error) => error.code === 'MISSING_CENTRAL_REFERENCE');
  assert.throws(() => validatePrBody('Closes Arzov/arz-workspace#42', [], 42, contract), (error) => error.code === 'FINAL_LABEL_REQUIRED');
  assert.throws(() => validatePrBody('Arzov/arz-workspace#42\nCloses #42', ['work:final'], 42, contract), (error) => error.code === 'INVALID_CLOSING_REFERENCE');
  assert.throws(() => validatePrBody('Arzov/arz-workspace#42\nCloses Arzov/arz-workspace#43', ['work:final'], 42, contract), (error) => error.code === 'INVALID_CLOSING_REFERENCE');
});

test('pull request event validation combines grammar, matrix, ID reference, and final-close rules', () => {
  const result = validatePullRequestEvent(prEvent(), 'Arzov/stg-app', contract);
  assert.equal(result.parsed.visibleId, 'STG-42');
  const noLabels = prEvent();
  noLabels.pull_request.labels = null;
  assert.equal(validatePullRequestEvent(noLabels, 'Arzov/stg-app', contract).body.isFinal, false);
  const noBody = prEvent();
  noBody.pull_request.body = null;
  assert.throws(() => validatePullRequestEvent(noBody, 'Arzov/stg-app', contract), (error) => error.code === 'MISSING_CENTRAL_REFERENCE');
  assert.throws(() => validatePullRequestEvent({}, 'Arzov/stg-app', contract), (error) => error.code === 'INVALID_EVENT');
  assert.throws(() => validatePullRequestEvent(prEvent({ target: 'main' }), 'Arzov/stg-app', contract), (error) => error.code === 'INVALID_TARGET_PAIR');
  assert.throws(() => validatePullRequestEvent(prEvent({ body: 'Arzov/arz-workspace#99' }), 'Arzov/stg-app', contract), (error) => error.code === 'MISSING_CENTRAL_REFERENCE');
});

test('cleanup policy accepts only merged same-repo allowlisted branch pairs', () => {
  const valid = prEvent({ merged: true, action: 'closed' });
  assert.equal(validateCleanupEvent(valid, 'Arzov/stg-app', contract).parsed.prefix, 'feat');
  const noLabels = prEvent({ merged: true, action: 'closed' });
  noLabels.pull_request.labels = null;
  assert.equal(validateCleanupEvent(noLabels, 'Arzov/stg-app', contract).parsed.prefix, 'feat');
  const noBody = prEvent({ merged: true, action: 'closed' });
  noBody.pull_request.body = null;
  assert.throws(() => validateCleanupEvent(noBody, 'Arzov/stg-app', contract), (error) => error.code === 'MISSING_CENTRAL_REFERENCE');
  assert.throws(() => validateCleanupEvent(prEvent(), 'Arzov/stg-app', contract), (error) => error.code === 'INVALID_EVENT');
  assert.throws(() => validateCleanupEvent(prEvent({ action: 'closed' }), 'Arzov/stg-app', contract), (error) => error.code === 'UNMERGED_PULL_REQUEST');
  const fork = prEvent({ merged: true, action: 'closed', repository: 'someone/fork' });
  assert.throws(() => validateCleanupEvent(fork, 'Arzov/stg-app', contract), (error) => error.code === 'FORK_REFUSED');
  const permanent = prEvent({ source: 'main', target: 'dev', merged: true, action: 'closed' });
  assert.throws(() => validateCleanupEvent(permanent, 'Arzov/stg-app', contract), (error) => error.code === 'PERMANENT_BRANCH');
  const wrongPair = prEvent({ source: 'rel/stg-42-v1.2.3-release', target: 'dev', merged: true, action: 'closed' });
  assert.throws(() => validateCleanupEvent(wrongPair, 'Arzov/stg-app', contract), (error) => error.code === 'INVALID_TARGET_PAIR');
  const changedContract = { ...contract, cleanup: { ...contract.cleanup, allowlistedPrefixes: ['fix'] } };
  assert.throws(() => validateCleanupEvent(valid, 'Arzov/stg-app', changedContract), (error) => error.code === 'CLEANUP_REFUSED');
});

test('start validation creates only canonical release/hotfix names from frozen bases', () => {
  const input = { scopeCode: 'stg', issueNumber: 42, version: '1.2.3', shortname: 'summer-release' };
  assert.deepEqual(validateStartInput('start-release', input, contract), {
    branch: 'rel/stg-42-v1.2.3-summer-release', prefix: 'rel', kind: 'versioned', target: 'main', scopeCode: 'stg', issueNumber: 42,
    issueToken: 'stg-42', visibleId: 'STG-42', version: '1.2.3', shortname: 'summer-release', source: 'dev',
  });
  assert.equal(validateStartInput('start-hotfix', input, contract).source, 'main');
  const invalidInputs = [
    ['unknown', input],
    ['start-release', { ...input, scopeCode: 'STG' }],
    ['start-release', { ...input, scopeCode: 'abc' }],
    ['start-release', { ...input, scopeCode: undefined }],
    ['start-release', { ...input, issueNumber: 0 }],
    ['start-release', { ...input, issueNumber: 1.5 }],
    ['start-release', { ...input, version: '1.2' }],
    ['start-release', { ...input, shortname: 'Bad Name' }],
    ['start-release', { ...input, shortname: undefined }],
  ];
  for (const [operation, candidate] of invalidInputs) assert.throws(() => validateStartInput(operation, candidate, contract), PolicyError);
});

test('backport branch is deterministic from source SHA and release metadata', () => {
  assert.equal(buildBackportBranch('rel/stg-42-v1.2.3-summer-release', fullSha, contract), 'backport/stg-42-v1.2.3-summer-release-0123456');
  assert.equal(buildBackportBranch('hfx/stg-42-v1.2.4-crash', fullSha, contract), 'backport/stg-42-v1.2.4-crash-0123456');
  assert.throws(() => buildBackportBranch('feat/stg-42-work', fullSha, contract), (error) => error.code === 'INVALID_RECONCILIATION_SOURCE');
  assert.throws(() => buildBackportBranch('rel/stg-42-v1.2.3-release', '0123456', contract), (error) => error.code === 'INVALID_SOURCE_SHA');
  assert.throws(() => buildBackportBranch('rel/stg-42-v1.2.3-release', null, contract), (error) => error.code === 'INVALID_SOURCE_SHA');
});

test('secret redaction removes explicit tokens and bearer values', () => {
  assert.equal(redactSecrets('failed Bearer abc.def and secret-value', ['secret-value']), 'failed Bearer [REDACTED] and [REDACTED]');
  assert.equal(redactSecrets(null), '');
});

test('GitHub client injects auth, parses responses, permits expected statuses, and never leaks tokens', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/missing')) return jsonResponse({ message: 'no' }, 404);
    return jsonResponse({ ok: true });
  };
  const client = createGitHubClient({ token: 'top-secret', fetchImpl, apiBase: 'https://example.test/' });
  assert.deepEqual((await client.request('POST', '/ok', { body: { value: 1 } })).data, { ok: true });
  assert.equal(calls[0].init.headers.Authorization, 'Bearer top-secret');
  assert.equal(calls[0].init.body, '{"value":1}');
  assert.equal((await client.request('GET', '/missing', { allowStatuses: [404] })).status, 404);
  await assert.rejects(() => client.request('GET', '/missing'), (error) => error.code === 'API_FAILURE' && !error.message.includes('top-secret'));
  assert.throws(() => createGitHubClient({ token: '', fetchImpl }), (error) => error.code === 'TOKEN_REQUIRED');
  assert.throws(() => createGitHubClient({ token: 'x', fetchImpl: null }), (error) => error.code === 'INVALID_CLIENT');
  await assert.rejects(() => client.request('GET', 'https://evil.test'), (error) => error.code === 'INVALID_API_PATH');
});

test('GitHub client fails closed on network and malformed JSON without exposing credentials', async () => {
  const networkClient = createGitHubClient({ token: 'secret-token', fetchImpl: async () => { throw new Error('secret-token network'); } });
  await assert.rejects(() => networkClient.request('GET', '/x'), (error) => error.code === 'API_FAILURE' && error.message.includes('[REDACTED]'));
  const malformedClient = createGitHubClient({ token: 'secret', fetchImpl: async () => new Response('not-json', { status: 200 }) });
  await assert.rejects(() => malformedClient.request('GET', '/x'), (error) => error.code === 'API_FAILURE');
  const malformedAllowed = createGitHubClient({ token: 'secret', fetchImpl: async () => new Response('not-json', { status: 404 }) });
  await assert.rejects(() => malformedAllowed.request('GET', '/x', { allowStatuses: [404] }), (error) => error.code === 'API_FAILURE');
});

test('central Issue validation enforces open executable child, matching scope, initiative parent, and depth one', async () => {
  const client = validIssueClient();
  const result = await validateCentralIssue(client, 42, 'stg', contract);
  assert.equal(result.child.number, 42);
  assert.equal(result.parent.number, 10);
  assert.equal(client.calls.length, 3);

  const invalidChildren = [
    [childIssue({ pullRequest: true }), 'INVALID_CENTRAL_ISSUE'],
    [childIssue({ state: 'closed' }), 'CLOSED_CENTRAL_ISSUE'],
    [childIssue({ labels: ['scope:stg', 'type:task'] }), 'INVALID_HIERARCHY'],
    [childIssue({ labels: ['work:child', 'scope:arz', 'type:task'] }), 'SCOPE_MISMATCH'],
    [childIssue({ labels: ['work:child', 'project:stg', 'type:task'] }), 'SCOPE_MISMATCH'],
    [childIssue({ labels: ['work:child', 'scope:stg'] }), 'INVALID_ISSUE_TYPE'],
    [childIssue({ labels: ['work:child', 'scope:stg', 'type:task', 'type:bug'] }), 'INVALID_ISSUE_TYPE'],
    [{ ...childIssue(), labels: undefined }, 'INVALID_HIERARCHY'],
    [childIssue({ labels: [null, 'work:child', 'scope:stg', 'type:task'] }), null],
  ];
  for (const [child, code] of invalidChildren) {
    if (code) await assert.rejects(() => validateCentralIssue(validIssueClient({ child }), 42, 'stg', contract), (error) => error.code === code);
    else assert.equal((await validateCentralIssue(validIssueClient({ child }), 42, 'stg', contract)).child.number, 42);
  }
  assert.equal(
    (await validateCentralIssue(validIssueClient({ child: childIssue({ state: 'closed' }) }), 42, 'stg', contract, { allowClosed: true })).child.state,
    'closed',
  );
  await assert.rejects(() => validateCentralIssue(validIssueClient(), 0, 'stg', contract), (error) => error.code === 'INVALID_ISSUE_NUMBER');
});

test('central Issue validation rejects missing/wrong parents and grandchildren', async () => {
  const noParent = fakeClient((_method, path) => path.endsWith('/42') ? { status: 200, data: childIssue() } : { status: 404, data: null });
  await assert.rejects(() => validateCentralIssue(noParent, 42, 'stg', contract), (error) => error.code === 'INVALID_HIERARCHY');
  const wrongParent = validIssueClient({ parent: parentIssue({ labels: ['work:child', 'type:task'] }) });
  await assert.rejects(() => validateCentralIssue(wrongParent, 42, 'stg', contract), (error) => error.code === 'INVALID_HIERARCHY');
  await assert.rejects(() => validateCentralIssue(validIssueClient({ grandparentStatus: 200 }), 42, 'stg', contract), (error) => error.code === 'INVALID_HIERARCHY');
});

test('explicit start creates one ref from dev and never creates a PR or merge', async () => {
  const issueClient = validIssueClient();
  const repoClient = fakeClient((method, path, options) => {
    if (method === 'GET' && path.endsWith('heads%2Fdev')) return { status: 200, data: { object: { sha: fullSha } } };
    if (method === 'GET') return { status: 404, data: null };
    if (method === 'POST' && path.endsWith('/git/refs')) {
      assert.deepEqual(options.body, { ref: 'refs/heads/rel/stg-42-v1.2.3-release', sha: fullSha });
      return { status: 201, data: { object: { sha: fullSha } } };
    }
    throw new Error(`Unexpected ${method} ${path}`);
  });
  const result = await startRef({
    operation: 'start-release',
    input: { scopeCode: 'stg', issueNumber: 42, version: '1.2.3', shortname: 'release' },
    repository: 'Arzov/stg-app', issueClient, repoClient, contract,
  });
  assert.deepEqual(result, { operation: 'start-release', branch: 'rel/stg-42-v1.2.3-release', source: 'dev', created: true });
  assert.equal(repoClient.calls.filter((call) => call.method === 'POST').length, 1);
  assert.equal(repoClient.calls.some((call) => call.path.includes('/pulls') || call.path.includes('/merges')), false);
});

test('start is idempotent, rejects ref conflicts/missing bases, and handles a create race', async () => {
  const input = { scopeCode: 'stg', issueNumber: 42, version: '1.2.3', shortname: 'release' };
  await assert.rejects(
    () => startRef({ operation: 'start-release', input, repository: 'Arzov/stg-app', issueClient: validIssueClient({ child: childIssue({ state: 'closed' }) }), repoClient: fakeClient(() => ({ status: 404 })), contract }),
    (error) => error.code === 'CLOSED_CENTRAL_ISSUE',
  );
  const existingClient = fakeClient((_method, path) => ({ status: 200, data: { object: { sha: fullSha }, path } }));
  assert.equal((await startRef({ operation: 'start-release', input, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: existingClient, contract })).created, false);

  const conflictClient = fakeClient((_method, path) => path.endsWith('heads%2Fdev') ? { status: 200, data: { object: { sha: fullSha } } } : { status: 200, data: { object: { sha: 'f'.repeat(40) } } });
  await assert.rejects(() => startRef({ operation: 'start-release', input, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: conflictClient, contract }), (error) => error.code === 'REF_CONFLICT');

  const missingClient = fakeClient(() => ({ status: 404, data: null }));
  await assert.rejects(() => startRef({ operation: 'start-hotfix', input, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: missingClient, contract }), (error) => error.code === 'MISSING_SOURCE_REF');

  let targetReads = 0;
  const raceClient = fakeClient((method, path) => {
    if (path.endsWith('heads%2Fdev')) return { status: 200, data: { object: { sha: fullSha } } };
    if (method === 'GET') {
      targetReads += 1;
      return targetReads === 1 ? { status: 404, data: null } : { status: 200, data: { object: { sha: fullSha } } };
    }
    throw new PolicyError('race', 'API_FAILURE');
  });
  assert.equal((await startRef({ operation: 'start-release', input, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: raceClient, contract })).created, false);

  for (const failure of [new PolicyError('failed', 'API_FAILURE'), new PolicyError('policy', 'CUSTOM')]) {
    const failedCreate = fakeClient((method, path) => {
      if (path.endsWith('heads%2Fdev')) return { status: 200, data: { object: { sha: fullSha } } };
      if (method === 'GET') return { status: 404, data: null };
      throw failure;
    });
    await assert.rejects(
      () => startRef({ operation: 'start-release', input, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: failedCreate, contract }),
      (error) => error === failure,
    );
  }
});

test('cleanup deletes only the unchanged unprotected merged source ref', async () => {
  const event = prEvent({ merged: true, action: 'closed' });
  const repoClient = fakeClient((method, path) => {
    if (method === 'GET') return { status: 200, data: { protected: false, commit: { sha: fullSha } } };
    assert.equal(method, 'DELETE');
    assert.match(path, /heads%2Ffeat%2Fstg-42-add-login$/);
    return { status: 204, data: null };
  });
  const result = await cleanupMergedBranch({ event, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient, contract });
  assert.deepEqual(result, { branch: 'feat/stg-42-add-login', deleted: true, reason: 'deleted' });
});

test('cleanup treats already-missing refs idempotently and refuses protected or changed refs', async () => {
  const event = prEvent({ merged: true, action: 'closed' });
  const missing = fakeClient(() => ({ status: 404, data: null }));
  assert.deepEqual(await cleanupMergedBranch({ event, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: missing, contract }), { branch: 'feat/stg-42-add-login', deleted: false, reason: 'missing' });
  assert.equal((await cleanupMergedBranch({ event, repository: 'Arzov/stg-app', issueClient: validIssueClient({ child: childIssue({ state: 'closed' }) }), repoClient: missing, contract })).reason, 'missing');
  const protectedClient = fakeClient(() => ({ status: 200, data: { protected: true, commit: { sha: fullSha } } }));
  await assert.rejects(() => cleanupMergedBranch({ event, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: protectedClient, contract }), (error) => error.code === 'PROTECTED_REF');
  const changed = fakeClient(() => ({ status: 200, data: { protected: false, commit: { sha: 'f'.repeat(40) } } }));
  await assert.rejects(() => cleanupMergedBranch({ event, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: changed, contract }), (error) => error.code === 'REF_CHANGED');
  const deleteMissing = fakeClient((method) => method === 'GET' ? { status: 200, data: { protected: false, commit: { sha: fullSha } } } : { status: 404, data: null });
  assert.equal((await cleanupMergedBranch({ event, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: deleteMissing, contract })).deleted, false);
});

test('reconciliation source lookup selects exactly one merged release/hotfix into main', async () => {
  const releasePr = prEvent({ source: 'rel/stg-42-v1.2.3-release', target: 'main', merged: true, action: 'closed' }).pull_request;
  const ignored = prEvent({ source: 'feat/stg-42-work', target: 'dev', merged: true, action: 'closed' }).pull_request;
  const malformed = { ...releasePr, head: { ...releasePr.head, ref: 'release/partial' } };
  const client = fakeClient(() => ({ status: 200, data: [ignored, malformed, releasePr, { ...releasePr, merged_at: null }] }));
  assert.equal((await findReconciliationSource(client, 'Arzov/stg-app', fullSha, contract)).head.ref, releasePr.head.ref);
  const hotfixPr = prEvent({ source: 'hfx/stg-42-v1.2.4-crash', target: 'main', merged: true, action: 'closed' }).pull_request;
  assert.equal((await findReconciliationSource(fakeClient(() => ({ status: 200, data: [hotfixPr] })), 'Arzov/stg-app', fullSha, contract)).head.ref, hotfixPr.head.ref);
  await assert.rejects(() => findReconciliationSource(client, 'Arzov/stg-app', 'bad', contract), (error) => error.code === 'INVALID_SOURCE_SHA');
  await assert.rejects(() => findReconciliationSource(client, 'Arzov/stg-app', null, contract), (error) => error.code === 'INVALID_SOURCE_SHA');
  await assert.rejects(() => findReconciliationSource(fakeClient(() => ({ status: 200, data: {} })), 'Arzov/stg-app', fullSha, contract), (error) => error.code === 'API_FAILURE');
  await assert.rejects(() => findReconciliationSource(fakeClient(() => ({ status: 200, data: [] })), 'Arzov/stg-app', fullSha, contract), (error) => error.code === 'AMBIGUOUS_RECONCILIATION');
  await assert.rejects(() => findReconciliationSource(fakeClient(() => ({ status: 200, data: [releasePr, { ...releasePr, number: 10 }] })), 'Arzov/stg-app', fullSha, contract), (error) => error.code === 'AMBIGUOUS_RECONCILIATION');
});

function reconciliationClient({ existingPulls = [], refStatus = 404, refSha = fullSha, createPull = { number: 77 }, racePull = null } = {}) {
  let pullSearches = 0;
  return fakeClient((method, path, options) => {
    if (method === 'GET' && path.includes(`/commits/${fullSha}/pulls`)) {
      return { status: 200, data: [prEvent({ source: 'rel/stg-42-v1.2.3-release', target: 'main', merged: true, action: 'closed' }).pull_request] };
    }
    if (method === 'GET' && path.includes('/pulls?')) {
      pullSearches += 1;
      return { status: 200, data: pullSearches === 1 ? existingPulls : racePull ? [racePull] : existingPulls };
    }
    if (method === 'GET' && path.includes('/git/ref/')) return { status: refStatus, data: refStatus === 200 ? { object: { sha: refSha } } : null };
    if (method === 'POST' && path.endsWith('/git/refs')) {
      assert.equal(options.body.sha, fullSha);
      return { status: 201, data: { object: { sha: fullSha } } };
    }
    if (method === 'POST' && path.endsWith('/pulls')) {
      assert.equal(options.body.base, 'dev');
      assert.equal(options.body.head, 'backport/stg-42-v1.2.3-release-0123456');
      assert.equal(options.body.body.includes(fullSha), true);
      return { status: 201, data: createPull };
    }
    throw new Error(`Unexpected ${method} ${path}`);
  });
}

test('reconciliation creates one deterministic ref and one manual backport PR', async () => {
  const repoClient = reconciliationClient();
  const result = await reconcileMainToDev({ sourceSha: fullSha, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient, contract });
  assert.deepEqual(result, { branch: 'backport/stg-42-v1.2.3-release-0123456', pullRequestNumber: 77, createdRef: true, createdPullRequest: true });
  assert.equal(repoClient.calls.some((call) => call.path.includes('/merges')), false);
});

test('reconciliation fails when source PR omits its central body even if labels are absent', async () => {
  const source = prEvent({ source: 'rel/stg-42-v1.2.3-release', target: 'main', merged: true, action: 'closed' }).pull_request;
  source.body = null;
  source.labels = null;
  const repoClient = fakeClient(() => ({ status: 200, data: [source] }));
  await assert.rejects(
    () => reconcileMainToDev({ sourceSha: fullSha, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient, contract }),
    (error) => error.code === 'MISSING_CENTRAL_REFERENCE',
  );
});

test('reconciliation is source-SHA idempotent before and after ref creation', async () => {
  const existing = reconciliationClient({ existingPulls: [{ number: 51 }] });
  assert.deepEqual(await reconcileMainToDev({ sourceSha: fullSha, repository: 'Arzov/stg-app', issueClient: validIssueClient({ child: childIssue({ state: 'closed' }) }), repoClient: existing, contract }), {
    branch: 'backport/stg-42-v1.2.3-release-0123456', pullRequestNumber: 51, createdRef: false, createdPullRequest: false,
  });
  assert.equal(existing.calls.some((call) => call.method === 'POST'), false);

  const raced = reconciliationClient({ racePull: { number: 52 } });
  assert.deepEqual(await reconcileMainToDev({ sourceSha: fullSha, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: raced, contract }), {
    branch: 'backport/stg-42-v1.2.3-release-0123456', pullRequestNumber: 52, createdRef: true, createdPullRequest: false,
  });
});

test('reconciliation reuses an exact ref, rejects conflicts, duplicate PRs, and API failures', async () => {
  const exact = reconciliationClient({ refStatus: 200 });
  assert.equal((await reconcileMainToDev({ sourceSha: fullSha, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: exact, contract })).createdRef, false);
  const conflict = reconciliationClient({ refStatus: 200, refSha: 'f'.repeat(40) });
  await assert.rejects(() => reconcileMainToDev({ sourceSha: fullSha, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: conflict, contract }), (error) => error.code === 'REF_CONFLICT');
  const duplicates = reconciliationClient({ existingPulls: [{ number: 1 }, { number: 2 }] });
  await assert.rejects(() => reconcileMainToDev({ sourceSha: fullSha, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: duplicates, contract }), (error) => error.code === 'DUPLICATE_RECONCILIATION');
  const badList = reconciliationClient();
  const original = badList.request;
  badList.request = async (method, path, options) => path.includes('/pulls?') ? { status: 200, data: {} } : original(method, path, options);
  await assert.rejects(() => reconcileMainToDev({ sourceSha: fullSha, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: badList, contract }), (error) => error.code === 'API_FAILURE');
});

test('reconciliation handles a pull-request creation race without opening a duplicate', async () => {
  let searchCount = 0;
  const base = reconciliationClient();
  const client = fakeClient(async (method, path, options) => {
    if (method === 'GET' && path.includes('/pulls?')) {
      searchCount += 1;
      return { status: 200, data: searchCount < 3 ? [] : [{ number: 88 }] };
    }
    if (method === 'POST' && path.endsWith('/pulls')) throw new PolicyError('race', 'API_FAILURE');
    return base.request(method, path, options);
  });
  const result = await reconcileMainToDev({ sourceSha: fullSha, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: client, contract });
  assert.equal(result.pullRequestNumber, 88);
  assert.equal(result.createdPullRequest, false);
});

test('reconciliation propagates non-race and unresolved API creation failures', async () => {
  for (const failure of [new PolicyError('api', 'API_FAILURE'), new PolicyError('policy', 'CUSTOM')]) {
    let searches = 0;
    const base = reconciliationClient();
    const client = fakeClient(async (method, path, options) => {
      if (method === 'GET' && path.includes('/pulls?')) {
        searches += 1;
        return { status: 200, data: [] };
      }
      if (method === 'POST' && path.endsWith('/pulls')) throw failure;
      return base.request(method, path, options);
    });
    await assert.rejects(
      () => reconcileMainToDev({ sourceSha: fullSha, repository: 'Arzov/stg-app', issueClient: validIssueClient(), repoClient: client, contract }),
      (error) => error === failure,
    );
    assert.equal(searches, failure.code === 'API_FAILURE' ? 3 : 2);
  }
});

test('CLI validate-pr uses an injected fetch and produces token-free JSON', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'arz-release-test-'));
  const eventPath = join(directory, 'event.json');
  await writeFile(eventPath, JSON.stringify(prEvent()), 'utf8');
  const outputs = [];
  const fetchImpl = async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith('/issues/42')) return jsonResponse(childIssue());
    if (path.endsWith('/issues/42/parent')) return jsonResponse(parentIssue());
    if (path.endsWith('/issues/10/parent')) return jsonResponse({}, 404);
    throw new Error(`Unexpected ${path}`);
  };
  try {
    const result = await runCommand({
      args: ['validate-pr', '--event', eventPath, '--repo', 'Arzov/stg-app'],
      env: { CENTRAL_ISSUE_TOKEN: 'read-only-secret' },
      fetchImpl,
      write: (line) => outputs.push(line),
    });
    assert.deepEqual(result, { valid: true, branch: 'feat/stg-42-add-login', visibleId: 'STG-42' });
    assert.equal(outputs.join('').includes('read-only-secret'), false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('CLI routes cleanup, start, and reconciliation through mocked APIs without merge calls', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'arz-release-routes-'));
  const eventPath = join(directory, 'event.json');
  await writeFile(eventPath, JSON.stringify(prEvent({ merged: true, action: 'closed' })), 'utf8');
  const commonIssueResponse = (pathname) => {
    if (pathname.endsWith('/issues/42')) return jsonResponse(childIssue());
    if (pathname.endsWith('/issues/42/parent')) return jsonResponse(parentIssue());
    if (pathname.endsWith('/issues/10/parent')) return jsonResponse({}, 404);
    return null;
  };
  try {
    const cleanupMethods = [];
    const cleanupFetch = async (url, init) => {
      const pathname = new URL(url).pathname;
      cleanupMethods.push(`${init.method} ${pathname}`);
      const issue = commonIssueResponse(pathname);
      if (issue) return issue;
      if (pathname.includes('/branches/')) return jsonResponse({ protected: false, commit: { sha: fullSha } });
      if (init.method === 'DELETE') return jsonResponse(null, 204);
      throw new Error(`Unexpected cleanup ${init.method} ${pathname}`);
    };
    const cleanup = await runCommand({
      args: ['cleanup', '--event', eventPath, '--repo', 'Arzov/stg-app'],
      env: { CENTRAL_ISSUE_TOKEN: 'read-token', GITHUB_TOKEN: 'repo-token' },
      fetchImpl: cleanupFetch,
      write: () => {},
    });
    assert.equal(cleanup.deleted, true);

    const startMethods = [];
    const startFetch = async (url, init) => {
      const pathname = new URL(url).pathname;
      startMethods.push(`${init.method} ${pathname}`);
      const issue = commonIssueResponse(pathname);
      if (issue) return issue;
      if (pathname.endsWith('/git/ref/heads%2Fdev')) return jsonResponse({ object: { sha: fullSha } });
      if (init.method === 'GET' && pathname.includes('/git/ref/')) return jsonResponse({}, 404);
      if (init.method === 'POST' && pathname.endsWith('/git/refs')) return jsonResponse({ object: { sha: fullSha } }, 201);
      throw new Error(`Unexpected start ${init.method} ${pathname}`);
    };
    const started = await runCommand({
      args: ['start-release', '--repo', 'Arzov/stg-app', '--scope', 'stg', '--issue', '42', '--version', '1.2.3', '--shortname', 'release'],
      env: { CENTRAL_ISSUE_TOKEN: 'read-token', GITHUB_TOKEN: 'repo-token' },
      fetchImpl: startFetch,
      write: () => {},
    });
    assert.equal(started.branch, 'rel/stg-42-v1.2.3-release');

    let pullSearches = 0;
    const reconcileMethods = [];
    const reconcileFetch = async (url, init) => {
      const parsedUrl = new URL(url);
      const { pathname } = parsedUrl;
      reconcileMethods.push(`${init.method} ${pathname}`);
      const issue = commonIssueResponse(pathname);
      if (issue) return issue;
      if (pathname.includes(`/commits/${fullSha}/pulls`)) {
        return jsonResponse([prEvent({ source: 'rel/stg-42-v1.2.3-release', target: 'main', merged: true, action: 'closed' }).pull_request]);
      }
      if (init.method === 'GET' && pathname.endsWith('/pulls') && parsedUrl.search) {
        pullSearches += 1;
        return jsonResponse([]);
      }
      if (init.method === 'GET' && pathname.includes('/git/ref/')) return jsonResponse({}, 404);
      if (init.method === 'POST' && pathname.endsWith('/git/refs')) return jsonResponse({ object: { sha: fullSha } }, 201);
      if (init.method === 'POST' && pathname.endsWith('/pulls')) return jsonResponse({ number: 91 }, 201);
      throw new Error(`Unexpected reconcile ${init.method} ${pathname}`);
    };
    const reconciled = await runCommand({
      args: ['reconcile', '--repo', 'Arzov/stg-app', '--sha', fullSha],
      env: { CENTRAL_ISSUE_TOKEN: 'read-token', GITHUB_TOKEN: 'repo-token' },
      fetchImpl: reconcileFetch,
      write: () => {},
    });
    assert.equal(reconciled.pullRequestNumber, 91);
    assert.equal(pullSearches, 2);
    assert.equal([...cleanupMethods, ...startMethods, ...reconcileMethods].some((entry) => entry.includes('/merges')), false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('CLI rejects unsupported commands and malformed arguments before mutation', async () => {
  await assert.rejects(() => runCommand({ args: ['unknown'], env: { GITHUB_REPOSITORY: 'Arzov/stg-app', CENTRAL_ISSUE_TOKEN: 'x', GITHUB_TOKEN: 'y' } }), (error) => error.code === 'INVALID_OPERATION');
  await assert.rejects(() => runCommand({ args: [], env: { GITHUB_REPOSITORY: 'Arzov/stg-app', CENTRAL_ISSUE_TOKEN: 'x', GITHUB_TOKEN: 'y' } }), (error) => error.code === 'INVALID_OPERATION');
  await assert.rejects(() => runCommand({ args: ['validate-pr', '--event'], env: { GITHUB_REPOSITORY: 'Arzov/stg-app' } }), (error) => error.code === 'INVALID_ARGUMENT');
});
