import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const PROVIDER = /^[a-z0-9][a-z0-9-]{0,40}$/;
const API_KEY = /^[\x21-\x7e]{8,512}$/;

/** OpenCode API-key credentials in its own `auth.json`; keys are written, never read back to callers. */
export function createOpenCodeCredentials(home: string) {
  const file = join(home, '.local/share/opencode/auth.json');
  async function read(): Promise<Record<string, { type?: unknown }>> {
    let text: string;
    try { text = await readFile(file, 'utf8'); } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
      throw error;
    }
    try {
      const data: unknown = JSON.parse(text);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('shape');
      return data as Record<string, { type?: unknown }>;
    } catch { throw new Error('Unreadable OpenCode credentials'); }
  }
  async function write(data: Record<string, unknown>) {
    await mkdir(dirname(file), { recursive: true, mode: 0o700 });
    const temporary = `${file}.${process.pid}.tmp`;
    await writeFile(temporary, JSON.stringify(data, null, 2), { mode: 0o600 });
    await rename(temporary, file);
  }
  return {
    async list() {
      return Object.entries(await read()).map(([provider, entry]) => ({ provider, type: typeof entry?.type === 'string' ? entry.type : 'unknown' }))
        .sort((left, right) => left.provider.localeCompare(right.provider));
    },
    async setApiKey(provider: string, raw: string) {
      // Keys are often pasted with surrounding spaces or a trailing newline.
      const key = raw.trim();
      if (!PROVIDER.test(provider) || !API_KEY.test(key)) throw new Error('Invalid provider or API key');
      await write({ ...await read(), [provider]: { type: 'api', key } });
    },
    async remove(provider: string) {
      const { [provider]: _removed, ...rest } = await read();
      await write(rest);
    },
  };
}
