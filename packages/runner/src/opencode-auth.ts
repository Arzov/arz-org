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
  const apiKey = (entry: { type?: unknown; key?: unknown } | undefined) => entry?.type === 'api' && typeof entry.key === 'string' ? entry.key : null;
  function unifiedStatus(credentials: Record<string, { type?: unknown }>): { connected: boolean; configured: boolean } {
    const zen = apiKey(credentials.opencode as { type?: unknown; key?: unknown } | undefined);
    const go = apiKey(credentials['opencode-go'] as { type?: unknown; key?: unknown } | undefined);
    return { connected: !!zen && zen === go, configured: !!zen || !!go };
  }
  return {
    async list() {
      return Object.entries(await read()).map(([provider, entry]) => ({ provider, type: typeof entry?.type === 'string' ? entry.type : 'unknown' }))
        .sort((left, right) => left.provider.localeCompare(right.provider));
    },
    /**
     * The person's keys as OpenCode provider options, for its injected configuration. OpenCode 2 keeps credentials in its own
     * store and only takes a key interactively, so Zorg keeps them here and passes them to each CLI call. Server-internal use only.
     */
    async providers(): Promise<Record<string, { options: { apiKey: string } }>> {
      const entries = Object.entries(await read()).flatMap(([provider, entry]) => {
        const key = apiKey(entry as { type?: unknown; key?: unknown });
        return key && PROVIDER.test(provider) ? [[provider, { options: { apiKey: key } }] as const] : [];
      });
      return Object.fromEntries(entries);
    },
    /** Server-internal use only: retrieve a provider key for its authenticated read-only usage request. */
    async getApiKey(provider: string): Promise<string | null> {
      if (!PROVIDER.test(provider)) return null;
      const entry = (await read())[provider] as { type?: unknown; key?: unknown } | undefined;
      return apiKey(entry);
    },
    /** One user-facing OpenCode key backs both internal Console and Go provider IDs. */
    async getUnifiedStatus(): Promise<{ connected: boolean; configured: boolean }> {
      const credentials = await read();
      const zen = apiKey(credentials.opencode as { type?: unknown; key?: unknown } | undefined);
      const go = apiKey(credentials['opencode-go'] as { type?: unknown; key?: unknown } | undefined);
      return { connected: !!zen && zen === go, configured: !!zen || !!go };
    },
    async setUnifiedApiKey(raw: string): Promise<{ connected: boolean; configured: boolean }> {
      const key = raw.trim();
      if (!API_KEY.test(key)) throw new Error('Invalid provider or API key');
      await write({ ...await read(),
        opencode: { type: 'api', key },
        'opencode-go': { type: 'api', key },
      });
      return { connected: true, configured: true };
    },
    async removeUnifiedApiKey(): Promise<{ connected: boolean; configured: boolean }> {
      const { opencode: _zen, 'opencode-go': _go, ...rest } = await read();
      await write(rest);
      return { connected: false, configured: false };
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
