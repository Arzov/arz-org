import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfiguration } from '../../packages/configuration/src/index.ts';
import { frontmatter, parseYaml, SourceReader } from '../../packages/configuration/src/sources.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

describe('configuration source boundary', () => {
  let root: string;
  beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'aur-source-test-')); });
  afterEach(async () => { await rm(root, { recursive: true, force: true }); });

  async function fixture() {
    for (const directory of ['config', 'organization', 'projects', 'agents', 'skills']) {
      await cp(join(DEFINITIONS, directory), join(root, directory), { recursive: true });
    }
  }

  it('rejects malformed YAML, duplicate fields, aliases and missing frontmatter', () => {
    expect(() => parseYaml('key: [', 'synthetic.yaml')).toThrow('Invalid YAML');
    expect(() => parseYaml('key: one\nkey: two', 'synthetic.yaml')).toThrow('Invalid YAML');
    expect(() => parseYaml('a: &a {b: 1}\nc: *a', 'synthetic.yaml')).toThrow();
    expect(() => frontmatter('no header', 'synthetic.md')).toThrow('Missing YAML frontmatter');
    expect(frontmatter('---\nname: sample\n---\nBody', 'synthetic.md')).toEqual({ name: 'sample' });
  });

  it('rejects traversal, hidden paths, symlinks and non-regular files', async () => {
    await writeFile(join(root, 'sample.md'), 'sample');
    await symlink(join(root, 'sample.md'), join(root, 'linked.md'));
    await mkdir(join(root, 'directory'));
    const reader = await SourceReader.at(root);
    for (const path of ['../sample.md', '/sample.md', '.env', 'a\\b', 'a//b']) await expect(reader.text(path)).rejects.toThrow('Unsafe source path');
    await expect(reader.text('linked.md')).rejects.toThrow('Symlink source');
    await expect(reader.text('directory')).rejects.toThrow('not a regular file');
    await expect(reader.tree('sample.md')).rejects.toThrow('not a directory');
    expect(() => reader.hash(['unread.md'])).toThrow('has not been read');
    expect(await reader.text('sample.md')).toBe('sample');
    expect(await reader.text('sample.md')).toBe('sample');
  });

  it('includes nested reference changes and rejects unexpected executable bundle entries', async () => {
    await fixture();
    const before = await loadConfiguration(root);
    const reference = join(root, 'skills/aurora/aur-str-core/references/standards.md');
    await writeFile(reference, `${await readFile(reference, 'utf8')}\nSynthetic revision change.\n`);
    expect((await loadConfiguration(root)).revision).not.toBe(before.revision);
    await mkdir(join(root, 'skills/aurora/aur-str-core/references/nested'));
    await writeFile(join(root, 'skills/aurora/aur-str-core/references/nested/detail.md'), 'Synthetic nested reference');
    const nested = await loadConfiguration(root);
    expect(nested.skills.find((skill) => skill.name === 'aur-str-core')?.contentHash).not.toBe(before.skills.find((skill) => skill.name === 'aur-str-core')?.contentHash);
    await writeFile(join(root, 'skills/aurora/aur-str-core/unauthorized.sh'), 'synthetic');
    await expect(loadConfiguration(root)).rejects.toThrow('Unexpected skill bundle entry');
  });

  it('rejects an additional organization or unrecognized organization identity', async () => {
    await fixture();
    await writeFile(join(root, 'organization/organization.yaml'), 'schemaVersion: 1\nkey: other\nname: Other\n');
    await expect(loadConfiguration(root)).rejects.toThrow();
  });

  it('rejects duplicate project definitions instead of silently merging them', async () => {
    await fixture();
    const path = join(root, 'config/instance.yaml');
    await writeFile(path, (await readFile(path, 'utf8')).replace('projects/stellar/project.yaml', 'projects/aurora/project.yaml'));
    await expect(loadConfiguration(root)).rejects.toThrow();
  });

  it('rejects mismatched skill identity and agent instructions', async () => {
    await fixture();
    const skill = join(root, 'skills/aurora/aur-str-worker/SKILL.md');
    const originalSkill = await readFile(skill, 'utf8');
    await writeFile(skill, originalSkill.replace('name: aur-str-worker', 'name: aur-str-wrong'));
    await expect(loadConfiguration(root)).rejects.toThrow('skill name/folder mismatch');
    await writeFile(skill, originalSkill);
    const instructions = join(root, 'agents/worker/AGENTS.md');
    await writeFile(instructions, (await readFile(instructions, 'utf8')).replace('name: Worker', 'name: Wrong'));
    await expect(loadConfiguration(root)).rejects.toThrow('agent definition/instruction mismatch');
  });
});
