#!/usr/bin/env node

import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PolicyError, createGitHubClient, redactSecrets } from './release-process.mjs';

const REQUIRED_REPOSITORY = 'Arzov/arz-workspace';
const DEFAULT_TAXONOMY_PATH = fileURLToPath(new URL('../issue-taxonomy.json', import.meta.url));

function requireValue(condition, message, code = 'INVALID_TAXONOMY') {
  if (!condition) throw new PolicyError(message, code);
}

export async function loadTaxonomy(path = DEFAULT_TAXONOMY_PATH) {
  const taxonomy = JSON.parse(await readFile(path, 'utf8'));
  return validateTaxonomy(taxonomy);
}

export function validateTaxonomy(taxonomy) {
  requireValue(taxonomy?.schemaVersion === 1, 'Unsupported taxonomy version.');
  requireValue(taxonomy.repository === REQUIRED_REPOSITORY, `Taxonomy repository must be ${REQUIRED_REPOSITORY}.`);
  requireValue(Array.isArray(taxonomy.labels) && taxonomy.labels.length > 0, 'Taxonomy must define labels.');
  const names = new Set();
  for (const label of taxonomy.labels) {
    requireValue(typeof label.name === 'string' && /^[a-z0-9]+(?:[-:][a-z0-9]+)*$/.test(label.name), `Invalid label name '${label.name ?? ''}'.`);
    requireValue(!names.has(label.name.toLowerCase()), `Duplicate label '${label.name}'.`);
    names.add(label.name.toLowerCase());
    requireValue(typeof label.color === 'string' && /^[0-9A-F]{6}$/.test(label.color), `Invalid color for '${label.name}'.`);
    requireValue(typeof label.description === 'string' && label.description.length > 0 && label.description.length <= 100, `Invalid description for '${label.name}'.`);
  }
  const typeLabels = Object.values(taxonomy.workTypes ?? {}).map((type) => type.label).sort();
  const declaredTypes = taxonomy.labels.map((label) => label.name).filter((name) => name.startsWith('type:')).sort();
  requireValue(JSON.stringify(typeLabels) === JSON.stringify(declaredTypes), 'Work types and type labels must match exactly.');
  requireValue(taxonomy.hierarchy?.maximumChildDepth === 1 && taxonomy.hierarchy?.githubProjectRequired === false, 'Taxonomy hierarchy must be one level and Project-free.');
  requireValue(taxonomy.projectCodes?.visibleIdDerivation === "uppercase(project-code) + '-' + central-issue-number", 'Visible-ID derivation is not canonical.');
  return taxonomy;
}

function normalizedLabel(label) {
  return {
    name: label.name,
    color: label.color.toUpperCase(),
    description: label.description ?? '',
  };
}

export function planLabelSync(canonicalLabels, existingLabels) {
  requireValue(Array.isArray(canonicalLabels) && Array.isArray(existingLabels), 'Canonical and existing labels must be arrays.', 'INVALID_LABEL_INPUT');
  const existingByName = new Map();
  for (const raw of existingLabels) {
    const label = normalizedLabel(raw);
    const key = label.name.toLowerCase();
    requireValue(!existingByName.has(key), `GitHub returned duplicate label '${label.name}'.`, 'INVALID_LABEL_INPUT');
    existingByName.set(key, label);
  }
  const create = [];
  const update = [];
  const unchanged = [];
  for (const raw of canonicalLabels) {
    const canonical = normalizedLabel(raw);
    const existing = existingByName.get(canonical.name.toLowerCase());
    if (!existing) {
      create.push(canonical);
    } else if (existing.name !== canonical.name || existing.color !== canonical.color || existing.description !== canonical.description) {
      update.push({ currentName: existing.name, desired: canonical });
    } else {
      unchanged.push(canonical.name);
    }
  }
  return { create, update, unchanged };
}

export async function fetchAllLabels(client, repository = REQUIRED_REPOSITORY) {
  const labels = [];
  for (let page = 1; page <= 100; page += 1) {
    const query = new URLSearchParams({ per_page: '100', page: String(page) });
    const response = await client.request('GET', `/repos/${repository}/labels?${query}`);
    requireValue(Array.isArray(response.data), 'GitHub labels response must be an array.', 'API_FAILURE');
    labels.push(...response.data);
    if (response.data.length < 100) return labels;
  }
  throw new PolicyError('Label pagination exceeded the safety limit.', 'API_FAILURE');
}

export async function syncLabels({
  repository = REQUIRED_REPOSITORY,
  taxonomy,
  token,
  fetchImpl = globalThis.fetch,
  dryRun = true,
  existingLabels,
} = {}) {
  requireValue(repository === REQUIRED_REPOSITORY, `Label sync refuses repository '${repository}'.`, 'REPOSITORY_REFUSED');
  validateTaxonomy(taxonomy);
  let client = null;
  let existing = existingLabels;
  if (existing === undefined || !dryRun) client = createGitHubClient({ token, fetchImpl });
  if (existing === undefined) existing = await fetchAllLabels(client, repository);
  const plan = planLabelSync(taxonomy.labels, existing);
  if (dryRun) return { repository, dryRun: true, ...plan };

  for (const label of plan.create) {
    await client.request('POST', `/repos/${repository}/labels`, { body: label });
  }
  for (const update of plan.update) {
    await client.request('PATCH', `/repos/${repository}/labels/${encodeURIComponent(update.currentName)}`, { body: update.desired });
  }
  return { repository, dryRun: false, ...plan };
}

function parseCliArgs(args) {
  const options = { dryRun: true };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--apply') {
      options.dryRun = false;
      continue;
    }
    requireValue(argument.startsWith('--') && index + 1 < args.length, `Invalid CLI argument '${argument}'.`, 'INVALID_ARGUMENT');
    options[argument.slice(2)] = args[index + 1];
    index += 1;
  }
  return options;
}

export function writeStdout(line) {
  process.stdout.write(`${line}\n`);
}

export async function runLabelSync({ args, env = process.env, fetchImpl = globalThis.fetch, write = writeStdout }) {
  const options = parseCliArgs(args);
  const taxonomy = await loadTaxonomy(options.taxonomy);
  const existingLabels = options['existing-labels'] ? JSON.parse(await readFile(options['existing-labels'], 'utf8')) : undefined;
  const result = await syncLabels({
    repository: options.repo ?? env.GITHUB_REPOSITORY ?? REQUIRED_REPOSITORY,
    taxonomy,
    token: env.GITHUB_TOKEN,
    fetchImpl,
    dryRun: options.dryRun,
    existingLabels,
  });
  write(JSON.stringify(result, null, 2));
  return result;
}

/* node:coverage disable */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runLabelSync({ args: process.argv.slice(2) }).catch((error) => {
    process.stderr.write(`sync-labels: ${redactSecrets(error.message, [process.env.GITHUB_TOKEN])}\n`);
    process.exitCode = 1;
  });
}
/* node:coverage enable */
