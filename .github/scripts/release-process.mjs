#!/usr/bin/env node

import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEFAULT_CONTRACT_PATH = fileURLToPath(new URL('../gitflow/contract.json', import.meta.url));
const DEFAULT_API_BASE = 'https://api.github.com';

export class PolicyError extends Error {
  constructor(message, code = 'POLICY_REJECTED') {
    super(message);
    this.name = 'PolicyError';
    this.code = code;
  }
}

function requireValue(condition, message, code) {
  if (!condition) throw new PolicyError(message, code);
}

export async function loadContract(path = DEFAULT_CONTRACT_PATH) {
  const contract = JSON.parse(await readFile(path, 'utf8'));
  validateContract(contract);
  return contract;
}

export function validateContract(contract) {
  requireValue(contract?.schemaVersion === 1, 'Unsupported GitFlow contract version.', 'INVALID_CONTRACT');
  requireValue(contract.centralIssueRepository === 'Arzov/arz-workspace', 'Central Issue repository must be Arzov/arz-workspace.', 'INVALID_CONTRACT');
  requireValue(JSON.stringify(contract.permanentBranches) === JSON.stringify(['main', 'dev']), 'Permanent branches must be exactly main and dev.', 'INVALID_CONTRACT');
  requireValue(contract.scopeCodePattern === '^[a-z][a-z0-9]{2}$', 'Scope-code pattern does not match the frozen contract.', 'INVALID_CONTRACT');
  requireValue(JSON.stringify(contract.scopeCodes) === JSON.stringify(['cmp', 'arz', 'stg']), 'Registered scopes must be exactly cmp, arz, and stg.', 'INVALID_CONTRACT');
  requireValue(contract.issuePolicy?.scopeLabelPrefix === 'scope:' && !('projectLabelPrefix' in contract.issuePolicy), 'Issue identity must use the scope label prefix.', 'INVALID_CONTRACT');
  requireValue(contract.visibleId === '{SCOPE_CODE_UPPER}-{central-issue-number}' && contract.branchIssueToken === '{scope-code-lower}-{central-issue-number}', 'Scope ID derivation does not match the frozen contract.', 'INVALID_CONTRACT');
  requireValue(JSON.stringify(contract.tagEnvironmentMap.map(({ environment }) => environment)) === JSON.stringify(['DEV', 'PRD', 'PRD']), 'Tag environments must map only to DEV and PRD.', 'INVALID_CONTRACT');
  const expectedMatrix = {
    feat: ['dev'],
    fix: ['dev'],
    chore: ['dev'],
    backport: ['dev'],
    rel: ['main'],
    hfx: ['main'],
  };
  const expectedBranchTypes = {
    feat: { kind: 'work', target: 'dev', pattern: '^feat/([a-z][a-z0-9]{2})-([1-9][0-9]*)-([a-z0-9]+(?:-[a-z0-9]+)*)$' },
    fix: { kind: 'work', target: 'dev', pattern: '^fix/([a-z][a-z0-9]{2})-([1-9][0-9]*)-([a-z0-9]+(?:-[a-z0-9]+)*)$' },
    chore: { kind: 'work', target: 'dev', pattern: '^chore/([a-z][a-z0-9]{2})-([1-9][0-9]*)-([a-z0-9]+(?:-[a-z0-9]+)*)$' },
    rel: { kind: 'versioned', startFrom: 'dev', target: 'main', pattern: '^rel/([a-z][a-z0-9]{2})-([1-9][0-9]*)-v((?:0|[1-9][0-9]*)\\.(?:0|[1-9][0-9]*)\\.(?:0|[1-9][0-9]*))-([a-z0-9]+(?:-[a-z0-9]+)*)$' },
    hfx: { kind: 'versioned', startFrom: 'main', target: 'main', pattern: '^hfx/([a-z][a-z0-9]{2})-([1-9][0-9]*)-v((?:0|[1-9][0-9]*)\\.(?:0|[1-9][0-9]*)\\.(?:0|[1-9][0-9]*))-([a-z0-9]+(?:-[a-z0-9]+)*)$' },
    backport: { kind: 'backport', target: 'dev', pattern: '^backport/([a-z][a-z0-9]{2})-([1-9][0-9]*)-v((?:0|[1-9][0-9]*)\\.(?:0|[1-9][0-9]*)\\.(?:0|[1-9][0-9]*))-([a-z0-9]+(?:-[a-z0-9]+)*)-([0-9a-f]{7})$' },
  };
  requireValue(JSON.stringify(contract.sourceTargetMatrix) === JSON.stringify(expectedMatrix), 'Source/target matrix does not match the frozen contract.', 'INVALID_CONTRACT');
  requireValue(JSON.stringify(contract.branchTypes) === JSON.stringify(expectedBranchTypes), 'Branch grammar does not match the frozen contract.', 'INVALID_CONTRACT');
  requireValue(contract.startOperations?.['start-release']?.source === 'dev', 'Release starts must use dev.', 'INVALID_CONTRACT');
  requireValue(contract.startOperations?.['start-hotfix']?.source === 'main', 'Hotfix starts must use main.', 'INVALID_CONTRACT');
  requireValue(contract.reconciliation?.automaticMerge === false, 'Automatic merge must remain disabled.', 'INVALID_CONTRACT');
  return contract;
}

export function parseRepository(repository) {
  requireValue(typeof repository === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository), 'Repository must use owner/name syntax.', 'INVALID_REPOSITORY');
  const [owner, name] = repository.split('/');
  return { owner, name, fullName: repository };
}

export function parseBranch(branch, contract) {
  requireValue(typeof branch === 'string' && branch.length <= 255, 'Branch name is missing or too long.', 'INVALID_BRANCH');
  requireValue(!contract.permanentBranches.includes(branch), `Permanent branch '${branch}' is not an ephemeral source branch.`, 'PERMANENT_BRANCH');

  for (const [prefix, definition] of Object.entries(contract.branchTypes)) {
    const match = new RegExp(definition.pattern).exec(branch);
    if (!match) continue;
    const [, scopeCode, issueText, firstExtra, secondExtra, thirdExtra] = match;
    requireValue(contract.scopeCodes.includes(scopeCode), `Scope code '${scopeCode}' is not registered.`, 'INVALID_SCOPE_CODE');
    const issueNumber = Number(issueText);
    const parsed = {
      branch,
      prefix,
      kind: definition.kind,
      target: definition.target,
      scopeCode,
      issueNumber,
      issueToken: `${scopeCode}-${issueNumber}`,
      visibleId: `${scopeCode.toUpperCase()}-${issueNumber}`,
    };
    if (definition.kind === 'work') parsed.shortname = firstExtra;
    if (definition.kind === 'versioned') {
      parsed.version = firstExtra;
      parsed.shortname = secondExtra;
    }
    if (definition.kind === 'backport') {
      parsed.version = firstExtra;
      parsed.shortname = secondExtra;
      parsed.sourceSha7 = thirdExtra;
    }
    return parsed;
  }
  throw new PolicyError(`Branch '${branch}' does not match the canonical grammar.`, 'INVALID_BRANCH');
}

export function validateSourceTarget(sourceBranch, targetBranch, contract) {
  requireValue(contract.permanentBranches.includes(targetBranch), `Unsupported target branch '${targetBranch}'.`, 'INVALID_TARGET');
  const parsed = parseBranch(sourceBranch, contract);
  requireValue(contract.sourceTargetMatrix[parsed.prefix]?.includes(targetBranch), `Invalid branch pair '${sourceBranch}' -> '${targetBranch}'.`, 'INVALID_TARGET_PAIR');
  return parsed;
}

export function validateVersion(version, contract) {
  requireValue(typeof version === 'string' && new RegExp(contract.versionPattern).test(version), `Invalid semantic version '${version ?? ''}'.`, 'INVALID_VERSION');
  return version;
}

export function deriveEnvironment(tag, contract) {
  requireValue(typeof tag === 'string', 'Tag is required.', 'INVALID_TAG');
  for (const mapping of contract.tagEnvironmentMap) {
    if (new RegExp(mapping.pattern).test(tag)) return mapping.environment;
  }
  throw new PolicyError(`Tag '${tag}' has no approved environment intent.`, 'INVALID_TAG');
}

export function stripHtmlComments(text = '') {
  return String(text).replace(/<!--[\s\S]*?-->/g, ' ');
}

export function centralIssueReferences(body) {
  const visibleBody = stripHtmlComments(body);
  return [...visibleBody.matchAll(/\bArzov\/arz-workspace#([1-9][0-9]*)\b/g)].map((match) => Number(match[1]));
}

export function closingReferences(body) {
  const visibleBody = stripHtmlComments(body);
  const pattern = /\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+(?:(Arzov\/arz-workspace)#|#)([1-9][0-9]*)\b/gi;
  return [...visibleBody.matchAll(pattern)].map((match) => ({ keyword: match[1].toLowerCase(), repository: match[2] ?? null, issueNumber: Number(match[3]) }));
}

export function validatePrBody(body, labels, expectedIssueNumber, contract) {
  const references = centralIssueReferences(body);
  requireValue(references.includes(expectedIssueNumber), `PR body must reference ${contract.centralIssueRepository}#${expectedIssueNumber}.`, 'MISSING_CENTRAL_REFERENCE');
  const labelNames = labels.map((label) => typeof label === 'string' ? label : label?.name).filter(Boolean);
  const isFinal = labelNames.includes(contract.closing.finalLabel);
  const closings = closingReferences(body);
  if (closings.length > 0) {
    requireValue(isFinal, `Closing keywords require the '${contract.closing.finalLabel}' label.`, 'FINAL_LABEL_REQUIRED');
    requireValue(closings.every((closing) => closing.repository === contract.centralIssueRepository && closing.issueNumber === expectedIssueNumber), 'Closing keywords may target only the matching central child Issue.', 'INVALID_CLOSING_REFERENCE');
  }
  return { isFinal, references, closings };
}

export function validatePullRequestEvent(event, repository, contract) {
  parseRepository(repository);
  const pullRequest = event?.pull_request;
  requireValue(pullRequest && typeof pullRequest === 'object', 'A pull_request event payload is required.', 'INVALID_EVENT');
  const sourceBranch = pullRequest.head?.ref;
  const targetBranch = pullRequest.base?.ref;
  const parsed = validateSourceTarget(sourceBranch, targetBranch, contract);
  const body = validatePrBody(pullRequest.body ?? '', pullRequest.labels ?? [], parsed.issueNumber, contract);
  return { pullRequest, parsed, body };
}

export function validateCleanupEvent(event, repository, contract) {
  const repo = parseRepository(repository);
  const pullRequest = event?.pull_request;
  requireValue(event?.action === 'closed' && pullRequest, 'Cleanup requires a closed pull_request event.', 'INVALID_EVENT');
  requireValue(pullRequest.merged === true && Boolean(pullRequest.merged_at), 'Cleanup refuses an unmerged pull request.', 'UNMERGED_PULL_REQUEST');
  requireValue(pullRequest.head?.repo?.full_name === repo.fullName, 'Cleanup refuses fork branches.', 'FORK_REFUSED');
  const sourceBranch = pullRequest.head?.ref;
  requireValue(!contract.permanentBranches.includes(sourceBranch), `Cleanup refuses permanent branch '${sourceBranch}'.`, 'PERMANENT_BRANCH');
  const parsed = validateSourceTarget(sourceBranch, pullRequest.base?.ref, contract);
  requireValue(contract.cleanup.allowlistedPrefixes.includes(parsed.prefix), `Cleanup prefix '${parsed.prefix}' is not allowlisted.`, 'CLEANUP_REFUSED');
  validatePrBody(pullRequest.body ?? '', pullRequest.labels ?? [], parsed.issueNumber, contract);
  return { pullRequest, parsed };
}

export function validateStartInput(operation, input, contract) {
  const start = contract.startOperations[operation];
  requireValue(start, `Unsupported start operation '${operation}'.`, 'INVALID_OPERATION');
  requireValue(new RegExp(contract.scopeCodePattern).test(input.scopeCode ?? '') && contract.scopeCodes.includes(input.scopeCode), 'Scope code must be one of cmp, arz, or stg.', 'INVALID_SCOPE_CODE');
  requireValue(Number.isSafeInteger(input.issueNumber) && input.issueNumber > 0, 'Central Issue number must be a positive integer.', 'INVALID_ISSUE_NUMBER');
  validateVersion(input.version, contract);
  requireValue(new RegExp(contract.shortnamePattern).test(input.shortname ?? ''), 'Shortname must be lowercase kebab-case.', 'INVALID_SHORTNAME');
  const branch = `${start.prefix}/${input.scopeCode}-${input.issueNumber}-v${input.version}-${input.shortname}`;
  const parsed = parseBranch(branch, contract);
  requireValue(parsed.prefix === start.prefix, 'Start operation generated the wrong branch type.', 'INVALID_OPERATION');
  return { ...parsed, source: start.source };
}

export function buildBackportBranch(sourceBranch, sourceSha, contract) {
  const parsed = parseBranch(sourceBranch, contract);
  requireValue(parsed.prefix === 'rel' || parsed.prefix === 'hfx', 'Reconciliation source must be a release or hotfix branch.', 'INVALID_RECONCILIATION_SOURCE');
  requireValue(new RegExp(contract.sourceShaPattern).test(sourceSha ?? ''), 'Reconciliation requires a full lowercase source SHA.', 'INVALID_SOURCE_SHA');
  return `backport/${parsed.scopeCode}-${parsed.issueNumber}-v${parsed.version}-${parsed.shortname}-${sourceSha.slice(0, 7)}`;
}

export function redactSecrets(value, secrets = []) {
  let output = String(value ?? '');
  output = output.replace(/Bearer\s+[A-Za-z0-9._~+\/-]+/gi, 'Bearer [REDACTED]');
  for (const secret of secrets.filter(Boolean)) output = output.split(secret).join('[REDACTED]');
  return output;
}

export function createGitHubClient({ token, fetchImpl = globalThis.fetch, apiBase = DEFAULT_API_BASE } = {}) {
  requireValue(typeof fetchImpl === 'function', 'A fetch implementation is required.', 'INVALID_CLIENT');
  requireValue(typeof token === 'string' && token.length > 0, 'A GitHub token is required.', 'TOKEN_REQUIRED');
  const normalizedBase = apiBase.replace(/\/$/, '');
  return {
    async request(method, path, { body, allowStatuses = [] } = {}) {
      requireValue(typeof path === 'string' && path.startsWith('/') && !path.startsWith('//'), 'GitHub API path must be relative.', 'INVALID_API_PATH');
      let response;
      try {
        response = await fetchImpl(`${normalizedBase}${path}`, {
          method,
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${token}`,
            'X-GitHub-Api-Version': '2022-11-28',
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
      } catch (error) {
        throw new PolicyError(`GitHub API request failed: ${redactSecrets(error?.message, [token])}`, 'API_FAILURE');
      }
      const text = await response.text();
      let data = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          if (response.ok || allowStatuses.includes(response.status)) throw new PolicyError(`GitHub API returned invalid JSON for ${method} ${path}.`, 'API_FAILURE');
        }
      }
      if (!response.ok && !allowStatuses.includes(response.status)) {
        throw new PolicyError(`GitHub API ${method} ${path} failed with HTTP ${response.status}.`, 'API_FAILURE');
      }
      return { status: response.status, data, headers: response.headers };
    },
  };
}

function labelNames(issue) {
  return (issue?.labels ?? []).map((label) => typeof label === 'string' ? label : label?.name).filter(Boolean);
}

export async function validateCentralIssue(client, issueNumber, scopeCode, contract, { allowClosed = false } = {}) {
  requireValue(Number.isSafeInteger(issueNumber) && issueNumber > 0, 'Central Issue number is invalid.', 'INVALID_ISSUE_NUMBER');
  const base = `/repos/${contract.centralIssueRepository}/issues`;
  const childResponse = await client.request('GET', `${base}/${issueNumber}`);
  const child = childResponse.data;
  requireValue(child && !child.pull_request, `Central reference #${issueNumber} is not an Issue.`, 'INVALID_CENTRAL_ISSUE');
  if (contract.issuePolicy.requireOpenChild && !allowClosed) requireValue(child.state === 'open', `Central child #${issueNumber} must be open.`, 'CLOSED_CENTRAL_ISSUE');
  const childLabels = labelNames(child);
  requireValue(childLabels.includes(contract.issuePolicy.childLabel), `Central Issue #${issueNumber} is not labeled as a direct child.`, 'INVALID_HIERARCHY');
  requireValue(childLabels.includes(`${contract.issuePolicy.scopeLabelPrefix}${scopeCode}`), `Central Issue #${issueNumber} does not match scope '${scopeCode}'.`, 'SCOPE_MISMATCH');
  const typeLabels = childLabels.filter((label) => contract.issuePolicy.executableTypeLabels.includes(label));
  requireValue(typeLabels.length === 1, `Central Issue #${issueNumber} must have exactly one executable type.`, 'INVALID_ISSUE_TYPE');

  const parentResponse = await client.request('GET', `${base}/${issueNumber}/parent`, { allowStatuses: [404] });
  requireValue(parentResponse.status === 200 && parentResponse.data, `Central Issue #${issueNumber} must have one initiative parent.`, 'INVALID_HIERARCHY');
  const parent = parentResponse.data;
  const parentLabels = labelNames(parent);
  requireValue(parentLabels.includes(contract.issuePolicy.parentLabel) && parentLabels.includes(contract.issuePolicy.parentTypeLabel), 'The direct parent must be an initiative parent.', 'INVALID_HIERARCHY');
  const grandparentResponse = await client.request('GET', `${base}/${parent.number}/parent`, { allowStatuses: [404] });
  requireValue(grandparentResponse.status === 404, 'Only one direct child level is allowed.', 'INVALID_HIERARCHY');
  return { child, parent };
}

function encodedRef(branch) {
  return encodeURIComponent(`heads/${branch}`);
}

async function readRef(client, repository, branch) {
  return client.request('GET', `/repos/${repository}/git/ref/${encodedRef(branch)}`, { allowStatuses: [404] });
}

async function createRefRaceSafe(client, repository, branch, sha) {
  const existing = await readRef(client, repository, branch);
  if (existing.status === 200) {
    requireValue(existing.data?.object?.sha === sha, `Existing ref '${branch}' does not point to the approved source SHA.`, 'REF_CONFLICT');
    return { created: false, ref: existing.data };
  }
  try {
    const created = await client.request('POST', `/repos/${repository}/git/refs`, { body: { ref: `refs/heads/${branch}`, sha } });
    return { created: true, ref: created.data };
  } catch (error) {
    if (error.code !== 'API_FAILURE') throw error;
    const raced = await readRef(client, repository, branch);
    if (raced.status === 200 && raced.data?.object?.sha === sha) return { created: false, ref: raced.data };
    throw error;
  }
}

export async function startRef({ operation, input, repository, issueClient, repoClient, contract }) {
  parseRepository(repository);
  const parsed = validateStartInput(operation, input, contract);
  await validateCentralIssue(issueClient, parsed.issueNumber, parsed.scopeCode, contract);
  const source = await readRef(repoClient, repository, parsed.source);
  requireValue(source.status === 200 && source.data?.object?.sha, `Start source '${parsed.source}' does not exist.`, 'MISSING_SOURCE_REF');
  const result = await createRefRaceSafe(repoClient, repository, parsed.branch, source.data.object.sha);
  return { operation, branch: parsed.branch, source: parsed.source, created: result.created };
}

export async function cleanupMergedBranch({ event, repository, issueClient, repoClient, contract }) {
  const { pullRequest, parsed } = validateCleanupEvent(event, repository, contract);
  await validateCentralIssue(issueClient, parsed.issueNumber, parsed.scopeCode, contract, { allowClosed: true });
  const branchPath = encodeURIComponent(parsed.branch);
  const branchResponse = await repoClient.request('GET', `/repos/${repository}/branches/${branchPath}`, { allowStatuses: [404] });
  if (branchResponse.status === 404) return { branch: parsed.branch, deleted: false, reason: 'missing' };
  requireValue(branchResponse.data?.protected !== true, `Cleanup refuses protected branch '${parsed.branch}'.`, 'PROTECTED_REF');
  requireValue(branchResponse.data?.commit?.sha === pullRequest.head?.sha, `Cleanup refuses changed branch '${parsed.branch}'.`, 'REF_CHANGED');
  const deletion = await repoClient.request('DELETE', `/repos/${repository}/git/refs/${encodedRef(parsed.branch)}`, { allowStatuses: [404] });
  return { branch: parsed.branch, deleted: deletion.status !== 404, reason: deletion.status === 404 ? 'missing' : 'deleted' };
}

async function listBackportPullRequests(repoClient, repository, owner, branch) {
  const query = new URLSearchParams({ state: 'all', base: 'dev', head: `${owner}:${branch}`, per_page: '100' });
  const response = await repoClient.request('GET', `/repos/${repository}/pulls?${query}`);
  requireValue(Array.isArray(response.data), 'Pull request search returned an invalid payload.', 'API_FAILURE');
  requireValue(response.data.length <= 1, `More than one backport PR exists for '${branch}'.`, 'DUPLICATE_RECONCILIATION');
  return response.data;
}

export async function findReconciliationSource(repoClient, repository, sourceSha, contract) {
  requireValue(new RegExp(contract.sourceShaPattern).test(sourceSha ?? ''), 'Reconciliation requires a full lowercase source SHA.', 'INVALID_SOURCE_SHA');
  const response = await repoClient.request('GET', `/repos/${repository}/commits/${sourceSha}/pulls`);
  requireValue(Array.isArray(response.data), 'Associated pull request lookup returned an invalid payload.', 'API_FAILURE');
  const candidates = response.data.filter((pullRequest) => {
    if (!pullRequest.merged_at || pullRequest.base?.ref !== 'main') return false;
    try {
      const parsed = validateSourceTarget(pullRequest.head?.ref, 'main', contract);
      return parsed.prefix === 'rel' || parsed.prefix === 'hfx';
    } catch {
      return false;
    }
  });
  requireValue(candidates.length === 1, `Source SHA '${sourceSha}' must map to exactly one merged release or hotfix PR.`, 'AMBIGUOUS_RECONCILIATION');
  return candidates[0];
}

export async function reconcileMainToDev({ sourceSha, repository, issueClient, repoClient, contract }) {
  const repo = parseRepository(repository);
  const sourcePullRequest = await findReconciliationSource(repoClient, repository, sourceSha, contract);
  const parsed = validateSourceTarget(sourcePullRequest.head.ref, 'main', contract);
  validatePrBody(sourcePullRequest.body ?? '', sourcePullRequest.labels ?? [], parsed.issueNumber, contract);
  await validateCentralIssue(issueClient, parsed.issueNumber, parsed.scopeCode, contract, { allowClosed: true });
  const branch = buildBackportBranch(parsed.branch, sourceSha, contract);
  const initialPulls = await listBackportPullRequests(repoClient, repository, repo.owner, branch);
  if (initialPulls.length === 1) return { branch, pullRequestNumber: initialPulls[0].number, createdRef: false, createdPullRequest: false };

  const refResult = await createRefRaceSafe(repoClient, repository, branch, sourceSha);
  const racedPulls = await listBackportPullRequests(repoClient, repository, repo.owner, branch);
  if (racedPulls.length === 1) return { branch, pullRequestNumber: racedPulls[0].number, createdRef: refResult.created, createdPullRequest: false };

  const title = `chore(backport): reconcile ${parsed.visibleId} v${parsed.version} (${sourceSha.slice(0, 7)})`;
  const body = [
    `Backport of main source SHA \`${sourceSha}\` into \`dev\`.`,
    '',
    `Central Issue: ${contract.centralIssueRepository}#${parsed.issueNumber}`,
    '',
    'This PR was opened idempotently and must be reviewed and merged manually.',
  ].join('\n');
  try {
    const created = await repoClient.request('POST', `/repos/${repository}/pulls`, { body: { title, body, head: branch, base: 'dev', draft: false } });
    return { branch, pullRequestNumber: created.data?.number, createdRef: refResult.created, createdPullRequest: true };
  } catch (error) {
    if (error.code !== 'API_FAILURE') throw error;
    const afterRace = await listBackportPullRequests(repoClient, repository, repo.owner, branch);
    if (afterRace.length === 1) return { branch, pullRequestNumber: afterRace[0].number, createdRef: refResult.created, createdPullRequest: false };
    throw error;
  }
}

function parseCliArgs(args) {
  const [command, ...rest] = args;
  const options = {};
  for (let index = 0; index < rest.length; index += 1) {
    const key = rest[index];
    requireValue(key.startsWith('--') && index + 1 < rest.length, `Invalid CLI argument '${key}'.`, 'INVALID_ARGUMENT');
    options[key.slice(2)] = rest[index + 1];
    index += 1;
  }
  return { command, options };
}

export async function runCommand({ args, env = process.env, fetchImpl = globalThis.fetch, write = (line) => process.stdout.write(`${line}\n`) }) {
  const { command, options } = parseCliArgs(args);
  const contract = await loadContract(options.contract);
  const repository = options.repo ?? env.GITHUB_REPOSITORY;
  parseRepository(repository);
  const issueClient = createGitHubClient({ token: env.CENTRAL_ISSUE_TOKEN, fetchImpl });
  const repoClient = command === 'validate-pr' ? null : createGitHubClient({ token: env.GITHUB_TOKEN, fetchImpl });
  let result;
  if (command === 'validate-pr' || command === 'cleanup') {
    requireValue(options.event, '--event is required.', 'INVALID_ARGUMENT');
    const event = JSON.parse(await readFile(options.event, 'utf8'));
    if (command === 'validate-pr') {
      const validated = validatePullRequestEvent(event, repository, contract);
      await validateCentralIssue(issueClient, validated.parsed.issueNumber, validated.parsed.scopeCode, contract);
      result = { valid: true, branch: validated.parsed.branch, visibleId: validated.parsed.visibleId };
    } else {
      result = await cleanupMergedBranch({ event, repository, issueClient, repoClient, contract });
    }
  } else if (command === 'start-release' || command === 'start-hotfix') {
    result = await startRef({
      operation: command,
      input: { scopeCode: options.scope, issueNumber: Number(options.issue), version: options.version, shortname: options.shortname },
      repository,
      issueClient,
      repoClient,
      contract,
    });
  } else if (command === 'reconcile') {
    result = await reconcileMainToDev({ sourceSha: options.sha ?? env.GITHUB_SHA, repository, issueClient, repoClient, contract });
  } else {
    throw new PolicyError(`Unsupported command '${command ?? ''}'.`, 'INVALID_OPERATION');
  }
  write(JSON.stringify(result));
  return result;
}

/* node:coverage disable */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCommand({ args: process.argv.slice(2) }).catch((error) => {
    process.stderr.write(`release-process: ${redactSecrets(error.message, [process.env.CENTRAL_ISSUE_TOKEN, process.env.GITHUB_TOKEN])}\n`);
    process.exitCode = 1;
  });
}
/* node:coverage enable */
