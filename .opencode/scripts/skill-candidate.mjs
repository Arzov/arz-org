#!/usr/bin/env node

import { randomUUID } from "node:crypto";
import { access, lstat, mkdir, readFile, realpath, rename, unlink, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

export const MIN_INDEPENDENT_WORK_ITEMS = 3;
export const CLASSIFICATIONS = Object.freeze([
  "policy",
  "playbook",
  "reference",
  "script/CI",
  "temporary instruction",
  "contextual skill",
]);

const CLASSIFICATION_DESTINATIONS = Object.freeze({
  policy: "Update the canonical company policy instead of creating a skill.",
  playbook: "Update the owning role playbook instead of creating a skill.",
  reference: "Add or update canonical reference material instead of creating a skill.",
  "script/CI": "Implement tested automation instead of encoding executable behavior in a skill.",
  "temporary instruction": "Keep the instruction in its bounded work item and do not persist it as a skill.",
});

const SECRET_FIELD_NAMES = new Set([
  "apikey",
  "accesstoken",
  "authtoken",
  "clientsecret",
  "credential",
  "credentials",
  "password",
  "passwd",
  "privatekey",
  "refreshtoken",
  "secret",
  "token",
]);

const SECRET_VALUE_PATTERNS = Object.freeze([
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:gh[pousr]|github_pat)_[A-Za-z0-9_]{16,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\b(?:api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|password|passwd|refresh[_-]?token|secret)\s*[:=]\s*[^\s,;]+/i,
]);

const USAGE = `Usage: node .opencode/scripts/skill-candidate.mjs --input <evidence.json> [--workspace <path>] [--dry-run]

Structured evidence must identify at least three independent work items and sources with one repeated pattern and one classification. Secret material is rejected.`;

export class CandidateValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "CandidateValidationError";
    this.code = "INVALID_SKILL_CANDIDATE_EVIDENCE";
  }
}

function fail(message) {
  throw new CandidateValidationError(message);
}

function record(value, field) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    fail(`${field} must be an object.`);
  }
  return value;
}

function text(value, field) {
  if (typeof value !== "string" || value.trim() === "") {
    fail(`${field} must be a non-empty string.`);
  }
  return value.trim();
}

function textArray(value, field) {
  if (!Array.isArray(value) || value.length === 0) {
    fail(`${field} must be a non-empty string array.`);
  }
  return value.map((item, index) => text(item, `${field}[${index}]`));
}

function assertNoSecretMaterial(value, seen = new Set()) {
  if (typeof value === "string") {
    if (SECRET_VALUE_PATTERNS.some((pattern) => pattern.test(value))) {
      fail("Structured evidence must not contain secret material.");
    }
    return;
  }
  if (value === null || typeof value !== "object") return;
  if (seen.has(value)) fail("Structured evidence must be acyclic.");
  seen.add(value);
  for (const [key, nestedValue] of Object.entries(value)) {
    const normalizedKey = key.toLowerCase().replaceAll(/[^a-z0-9]/g, "");
    if (SECRET_FIELD_NAMES.has(normalizedKey)) {
      fail("Structured evidence must not contain secret material.");
    }
    assertNoSecretMaterial(nestedValue, seen);
  }
  seen.delete(value);
}

function slug(value, field, expression) {
  const result = text(value, field);
  if (!expression.test(result)) {
    fail(`${field} has an invalid format.`);
  }
  return result;
}

function normalizePattern(value) {
  return value.trim().toLowerCase().replaceAll(/\s+/g, " ");
}

function normalizeIdentity(value) {
  return value.trim().toLowerCase();
}

export function classifyEvidence(evidence) {
  if (!Array.isArray(evidence) || evidence.length < MIN_INDEPENDENT_WORK_ITEMS) {
    fail(`evidence must contain at least ${MIN_INDEPENDENT_WORK_ITEMS} entries.`);
  }

  const normalized = evidence.map((raw, index) => {
    const item = record(raw, `evidence[${index}]`);
    const classification = text(item.classification, `evidence[${index}].classification`);
    if (!CLASSIFICATIONS.includes(classification)) {
      fail(`evidence[${index}].classification is not supported.`);
    }
    return {
      workItem: text(item.workItem, `evidence[${index}].workItem`),
      repository: text(item.repository, `evidence[${index}].repository`),
      pattern: text(item.pattern, `evidence[${index}].pattern`),
      source: text(item.source, `evidence[${index}].source`),
      classification,
    };
  });

  const workItems = new Set(normalized.map((item) => normalizeIdentity(item.workItem)));
  if (workItems.size < MIN_INDEPENDENT_WORK_ITEMS) {
    fail(`evidence must reference at least ${MIN_INDEPENDENT_WORK_ITEMS} independent work items.`);
  }

  const sources = new Set(normalized.map((item) => normalizeIdentity(item.source)));
  if (sources.size < MIN_INDEPENDENT_WORK_ITEMS) {
    fail(`evidence must reference at least ${MIN_INDEPENDENT_WORK_ITEMS} independent evidence sources.`);
  }

  const patterns = new Set(normalized.map((item) => normalizePattern(item.pattern)));
  if (patterns.size !== 1) {
    fail("evidence entries must describe one repeated pattern.");
  }

  const classifications = new Set(normalized.map((item) => item.classification));
  if (classifications.size !== 1) {
    fail("evidence entries must agree on one classification.");
  }

  return { classification: normalized[0].classification, evidence: normalized };
}

function validateIdentity(input) {
  const project = slug(input.project, "project", /^[a-z][a-z0-9-]*$/);
  const projectCode = slug(input.projectCode, "projectCode", /^[a-z]{3}$/);
  const capability = slug(input.capability, "capability", /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);
  if (capability.startsWith(`${projectCode}-`)) {
    fail("capability must not repeat the project-code prefix.");
  }
  return { project, projectCode, capability, name: `${projectCode}-${capability}` };
}

function validateProposal(input) {
  const validation = record(input.validation, "validation");
  const permissions = record(input.permissions, "permissions");
  return {
    owner: text(input.owner, "owner"),
    scope: text(input.scope, "scope"),
    triggers: textArray(input.triggers, "triggers"),
    nonTriggers: textArray(input.nonTriggers, "nonTriggers"),
    examples: textArray(input.examples, "examples"),
    validation: {
      commands: textArray(validation.commands, "validation.commands"),
      expected: textArray(validation.expected, "validation.expected"),
    },
    permissions: {
      read: textArray(permissions.read, "permissions.read"),
      write: textArray(permissions.write, "permissions.write"),
      bash: textArray(permissions.bash, "permissions.bash"),
      forbidden: textArray(permissions.forbidden, "permissions.forbidden"),
    },
  };
}

export function candidateRelativePath(identity) {
  const source = record(identity, "identity");
  const project = slug(source.project, "identity.project", /^[a-z][a-z0-9-]*$/);
  const name = slug(
    source.name,
    "identity.name",
    /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/,
  );
  return join(
    "projects",
    project,
    ".opencode",
    "skill-candidates",
    name,
  );
}

export function buildCandidate(input, options = {}) {
  const source = record(input, "input");
  assertNoSecretMaterial(source);
  const identity = validateIdentity(source);
  const classified = classifyEvidence(source.evidence);
  const candidatePath = candidateRelativePath(identity);

  if (classified.classification !== "contextual skill") {
    return {
      classification: classified.classification,
      eligible: false,
      disposition: CLASSIFICATION_DESTINATIONS[classified.classification],
      candidatePath: null,
      files: [],
    };
  }

  const proposal = validateProposal(source);
  const generatedAt = text(
    (options.now ?? (() => new Date().toISOString()))(),
    "generatedAt",
  );
  if (Number.isNaN(Date.parse(generatedAt))) fail("generatedAt must be an ISO-8601 timestamp.");
  return {
    classification: classified.classification,
    eligible: true,
    disposition: "Human review is required before promotion into the stable project skill path.",
    candidatePath,
    files: ["candidate.json", "PROPOSAL.md"],
    metadata: {
      schemaVersion: 2,
      status: "quarantined",
      discoverable: false,
      generatedAt,
      project: identity.project,
      projectCode: identity.projectCode,
      capability: identity.capability,
      name: identity.name,
      classification: classified.classification,
      owner: proposal.owner,
      scope: proposal.scope,
      triggers: proposal.triggers,
      nonTriggers: proposal.nonTriggers,
      examples: proposal.examples,
      validation: proposal.validation,
      permissions: {
        requested: {
          read: proposal.permissions.read,
          write: proposal.permissions.write,
          bash: proposal.permissions.bash,
        },
        forbidden: proposal.permissions.forbidden,
        reviewRequired: true,
        reviewStatus: "pending",
      },
      evidence: classified.evidence,
      review: {
        status: "pending",
        checks: {
          owner: "pending",
          scope: "pending",
          triggers: "pending",
          nonTriggers: "pending",
          examples: "pending",
          validation: "pending",
          permissions: "pending",
          security: "pending",
          pullRequest: "pending",
          ci: "pending",
        },
        sensitiveContent: {
          status: "passed",
          secretMaterialStored: false,
        },
      },
      promotion: {
        automatic: false,
        ownerReviewRequired: true,
        permissionReviewRequired: true,
        securityReviewRequired: true,
        pullRequestRequired: true,
        ciRequired: true,
      },
    },
  };
}

function renderProposal(metadata) {
  const bullets = (items) => items.map((item) => `- ${item}`).join("\n");
  return `# Skill Candidate — ${metadata.name}

Status: quarantined · Discoverable: no · Classification: ${metadata.classification}

## Owner and Scope

Owner: ${metadata.owner}

${metadata.scope}

## Triggers

${bullets(metadata.triggers)}

## Non-Triggers

${bullets(metadata.nonTriggers)}

## Examples

${bullets(metadata.examples)}

## Validation

Commands:
${bullets(metadata.validation.commands)}

Expected results:
${bullets(metadata.validation.expected)}

## Requested Permissions

Read:
${bullets(metadata.permissions.requested.read)}

Write:
${bullets(metadata.permissions.requested.write)}

Bash:
${bullets(metadata.permissions.requested.bash)}

Forbidden:
${bullets(metadata.permissions.forbidden)}

## Review Boundary

This proposal is not an active skill. It contains no secret material and cannot be promoted automatically. Promotion requires review of owner, scope, triggers, non-triggers, examples, validation, permissions, and security, followed by a reviewed PR and passing CI. It must not weaken company policy or quality gates.
`;
}

async function pathExists(path) {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (error?.code === "ENOENT") return false;
    throw error;
  }
}

async function atomicWrite(path, content) {
  const temporary = `${path}.tmp-${process.pid}-${randomUUID()}`;
  try {
    await writeFile(temporary, content, { encoding: "utf8", flag: "wx", mode: 0o600 });
    await rename(temporary, path);
  } catch (error) {
    try {
      await unlink(temporary);
    } catch (cleanupError) {
      if (cleanupError?.code !== "ENOENT") throw cleanupError;
    }
    throw error;
  }
}

function escapesRoot(root, destination) {
  const pathFromRoot = relative(root, destination);
  return (
    pathFromRoot === "" ||
    pathFromRoot === ".." ||
    pathFromRoot.startsWith(`..${sep}`) ||
    isAbsolute(pathFromRoot)
  );
}

async function ensureSafeDirectory(path) {
  try {
    await mkdir(path, { mode: 0o700 });
  } catch (error) {
    if (error?.code !== "EEXIST") throw error;
  }
  const information = await lstat(path);
  if (information.isSymbolicLink()) fail("Candidate destination must not traverse a symbolic link.");
  if (!information.isDirectory()) fail("Candidate destination component is not a directory.");
}

async function ensureSafeDestination(root, candidatePath) {
  let current = root;
  for (const segment of candidatePath.split(sep)) {
    current = join(current, segment);
    await ensureSafeDirectory(current);
  }
  if ((await realpath(current)) !== current) {
    fail("Candidate destination must not traverse a symbolic link.");
  }
  return current;
}

function validateWritablePlan(plan) {
  const candidate = record(plan, "plan");
  if (!candidate.eligible || !candidate.metadata) {
    fail("Only an eligible contextual skill plan can be written.");
  }
  const metadata = record(candidate.metadata, "plan.metadata");
  assertNoSecretMaterial(metadata);
  const identity = validateIdentity(metadata);
  if (
    candidate.classification !== "contextual skill" ||
    metadata.classification !== "contextual skill" ||
    metadata.status !== "quarantined" ||
    metadata.discoverable !== false ||
    metadata.name !== identity.name
  ) {
    fail("Only a quarantined contextual skill plan can be written.");
  }
  if (
    !Array.isArray(candidate.files) ||
    candidate.files.length !== 2 ||
    !candidate.files.includes("candidate.json") ||
    !candidate.files.includes("PROPOSAL.md")
  ) {
    fail("Candidate files must contain only quarantine metadata and proposal documents.");
  }
  return { identity, metadata };
}

export async function writeCandidate(plan, workspaceRoot = process.cwd()) {
  const { identity, metadata } = validateWritablePlan(plan);
  const candidatePath = text(plan?.candidatePath, "plan.candidatePath");
  const root = await realpath(resolve(workspaceRoot));
  const destination = resolve(root, candidatePath);
  if (escapesRoot(root, destination)) {
    fail("Candidate destination escapes the workspace.");
  }
  const expectedPath = candidateRelativePath(identity);
  if (candidatePath !== expectedPath) {
    fail("Candidate destination must use its canonical quarantine path.");
  }

  const activeEntrypoint = join(destination, "SKILL.md");
  await ensureSafeDestination(root, expectedPath);
  if (await pathExists(activeEntrypoint)) {
    fail("Candidate destination contains an active skill entrypoint.");
  }

  await atomicWrite(join(destination, "candidate.json"), `${JSON.stringify(metadata, null, 2)}\n`);
  if (await pathExists(activeEntrypoint)) {
    fail("Candidate generation encountered an active skill entrypoint.");
  }
  await atomicWrite(join(destination, "PROPOSAL.md"), renderProposal(metadata));

  if (await pathExists(activeEntrypoint)) {
    fail("Candidate generation created an active skill entrypoint.");
  }
  return destination;
}

export async function generateCandidate(input, options = {}) {
  const plan = buildCandidate(input, options);
  if (!plan.eligible || options.dryRun === true) return plan;
  const destination = await writeCandidate(plan, options.workspaceRoot);
  return { ...plan, destination };
}

function parseArgs(args) {
  const parsed = { dryRun: false, help: false };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--dry-run") parsed.dryRun = true;
    else if (argument === "--help" || argument === "-h") parsed.help = true;
    else if (argument === "--input" || argument === "--workspace") {
      const value = args[index + 1];
      if (!value || value.startsWith("--")) fail(`${argument} requires a value.`);
      parsed[argument === "--input" ? "input" : "workspaceRoot"] = value;
      index += 1;
    } else fail(`Unknown argument: ${argument}`);
  }
  return parsed;
}

async function readInput(path) {
  let contents;
  try {
    contents = await readFile(path, "utf8");
  } catch (error) {
    fail(`Unable to read input: ${error.message}`);
  }
  try {
    return JSON.parse(contents);
  } catch (error) {
    fail(`Input is not valid JSON: ${error.message}`);
  }
}

export async function runCli(args, io = console) {
  const options = parseArgs(args);
  if (options.help) {
    io.log(USAGE);
    return 0;
  }
  if (!options.input) fail("--input is required.");
  const inputPath = resolve(options.input);
  const result = await generateCandidate(await readInput(inputPath), options);
  io.log(JSON.stringify(result, null, 2));
  return 0;
}

/* node:coverage ignore next 8 */
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runCli(process.argv.slice(2)).catch((error) => {
    console.error(`${error.name}: ${error.message}`);
    process.exitCode = 1;
  });
}
