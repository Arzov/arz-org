import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const builtBundle = fileURLToPath(new URL('../../local-runner/dist/runner.mjs', import.meta.url));
const downloadPath = '/api/local-review/runner.mjs';

let cached: { path: string; body: Buffer; version: string } | null = null;

/** The bundled foreground runner, or a miss when this server was built without it. */
export async function runnerBundle(): Promise<{ body: Buffer; version: string }> {
  const path = process.env.ZORG_RUNNER_BUNDLE ?? builtBundle;
  if (cached?.path !== path) {
    const body = await readFile(path);
    cached = { path, body, version: createHash('sha256').update(body).digest('hex').slice(0, 12) };
  }
  const bundle = cached;
  if (!bundle) throw new Error('Runner bundle unavailable');
  return { body: bundle.body, version: bundle.version };
}

const safeHost = /^[A-Za-z0-9.:[\]-]{1,255}$/;

/** The public origin Publishing serves the app on, or null when it is off or has no safe public address. */
export function publishedOrigin(publication: { mode: string; hostname: string | null }, publicUrl?: string | null): string | null {
  if (publication.mode === 'off') return null;
  const candidate = publicUrl || (publication.hostname && /^[a-z0-9.-]+$/i.test(publication.hostname) ? `https://${publication.hostname}` : null);
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && safeHost.test(url.host) ? url.origin : null;
  } catch { return null; }
}

/** Publishing owns launcher URLs; request Host headers never choose shell command destinations. */
export function localConnectionOrigin(baseUrl: string, publication: { mode: string; hostname: string | null }, publicUrl?: string | null): string {
  const base = new URL(baseUrl);
  return publishedOrigin(publication, publicUrl) ?? `http://localhost${base.port ? `:${base.port}` : ''}`;
}

/**
 * The origin to paste into a shell command. A hostile Host header must never inject characters into that
 * command, so anything outside a host/port/IPv6 charset falls back to the local default.
 */
export function requestOrigin(protocol: string, host: string | undefined, forwardedProto?: string): string {
  const forwarded = forwardedProto?.split(',')[0]?.trim().toLowerCase();
  const scheme = forwarded === 'https' ? 'https' : protocol.toLowerCase() === 'https' ? 'https' : 'http';
  return `${scheme}://${host && safeHost.test(host) ? host : 'localhost:3000'}`;
}

export function runnerDownloadUrl(origin: string, version: string): string {
  return `${origin}${downloadPath}?v=${version}`;
}

/**
 * One command per operating system: fetch the single-file runner and start it. No pnpm, tsx, workspace or
 * working directory is required, so it can be pasted anywhere. The fallback is for a development checkout.
 */
export function launcherCommands(origin: string, offerId: string, version: string) {
  const url = runnerDownloadUrl(origin, version);
  return {
    version,
    posix: `curl -fsSL "${url}" -o "\${TMPDIR:-/tmp}/arz-runner.mjs" && node "\${TMPDIR:-/tmp}/arz-runner.mjs" --api "${origin}" --offer ${offerId}`,
    // The person types the administrator password once in their own terminal; every elevated action still needs approval.
    // `env "PATH=$PATH"` keeps a version-manager node (nvm, asdf) visible after sudo drops the user environment.
    posixElevated: `curl -fsSL "${url}" -o "\${TMPDIR:-/tmp}/arz-runner.mjs" && sudo env "PATH=$PATH" node "\${TMPDIR:-/tmp}/arz-runner.mjs" --api "${origin}" --offer ${offerId}`,
    windows: `curl.exe -fsSL "${url}" -o "$env:TEMP\\arz-runner.mjs"; if ($LASTEXITCODE -eq 0) { node "$env:TEMP\\arz-runner.mjs" --api "${origin}" --offer ${offerId} }`,
    fallback: `pnpm exec tsx apps/local-runner/src/cli.ts --api ${origin} --offer ${offerId}`,
  };
}

export async function launcherFor(origin: string, offerId: string) {
  const { version } = await runnerBundle();
  return launcherCommands(origin, offerId, version);
}
