import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, readdir, realpath } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { parseDocument } from 'yaml';

export function parseYaml(source: string, path: string): unknown {
  const document = parseDocument(source, { uniqueKeys: true, strict: true });
  if (document.errors.length || document.warnings.length) {
    throw new Error(`Invalid YAML in ${path}: ${[...document.errors, ...document.warnings].map((error) => error.message).join(', ')}`);
  }
  return document.toJS({ maxAliasCount: 0 });
}

export function frontmatter(source: string, path: string): unknown {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
  if (!match) throw new Error(`Missing YAML frontmatter in ${path}`);
  return parseYaml(match[1], path);
}

/** Reads only declared public sources. Never crawls the repository or runtime trees. */
export class SourceReader {
  private readonly contents = new Map<string, Buffer>();

  private constructor(private readonly root: string) {}

  static async at(root: string): Promise<SourceReader> {
    return new SourceReader(await realpath(resolve(root)));
  }

  private async checkedPath(path: string): Promise<string> {
    const parts = path.split('/');
    if (isAbsolute(path) || path.includes('\\') || parts.some((part) => !part || part.startsWith('.'))) {
      throw new Error(`Unsafe source path: ${path}`);
    }
    let current = this.root;
    for (const part of parts) {
      current = join(current, part);
      if ((await lstat(current)).isSymbolicLink()) throw new Error(`Symlink source is forbidden: ${path}`);
    }
    return current;
  }

  async text(path: string): Promise<string> {
    const cached = this.contents.get(path);
    if (cached) return cached.toString('utf8');
    const checked = await this.checkedPath(path);
    if (!(await lstat(checked)).isFile()) throw new Error(`Source is not a regular file: ${path}`);
    const file = await open(checked, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      if (!(await file.stat()).isFile()) throw new Error(`Source is not a regular file: ${path}`);
      const bytes = await file.readFile();
      this.contents.set(path, bytes);
      return bytes.toString('utf8');
    } finally {
      await file.close();
    }
  }

  async yaml(path: string): Promise<unknown> {
    return parseYaml(await this.text(path), path);
  }

  async tree(path: string): Promise<string[]> {
    const checked = await this.checkedPath(path);
    if (!(await lstat(checked)).isDirectory()) throw new Error(`Source is not a directory: ${path}`);
    const files: string[] = [];
    for (const name of (await readdir(checked)).sort()) {
      const child = `${path}/${name}`;
      const info = await lstat(await this.checkedPath(child));
      if (info.isDirectory()) files.push(...await this.tree(child));
      else {
        await this.text(child);
        files.push(child);
      }
    }
    return files;
  }

  async skillBundle(directory: string): Promise<string[]> {
    const files = [`${directory}/SKILL.md`];
    await this.text(files[0]);
    const checked = await this.checkedPath(directory);
    for (const name of (await readdir(checked)).sort()) {
      if (name === 'SKILL.md') continue;
      if (name !== 'references' && name !== 'examples') {
        throw new Error(`Unexpected skill bundle entry: ${directory}/${name}`);
      }
      files.push(...await this.tree(`${directory}/${name}`));
    }
    return files;
  }

  hash(paths: readonly string[] = [...this.contents.keys()]): string {
    const entries = [...paths].sort().map((path) => {
      const bytes = this.contents.get(path);
      if (!bytes) throw new Error(`Source has not been read: ${path}`);
      return [path, createHash('sha256').update(bytes).digest('hex')];
    });
    // JSON frames path/hash pairs unambiguously; no timestamps, Git or absolute paths.
    return createHash('sha256').update(JSON.stringify(entries)).digest('hex');
  }
}
