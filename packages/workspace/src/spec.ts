import { z } from 'zod';

/**
 * What an agent asks for when it prepares a worktree to build and test: packages from conda-forge (any language
 * runtime, database or tool, installed without root), background services such as a database, and setup commands.
 * The agent decides all of it by reading the repository; the repository needs no file of ours.
 */
const name = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,63}$/, 'Package and service names are lowercase letters, digits, dots, dashes and underscores.');
const version = z.string().regex(/^[0-9A-Za-z.*=<>!,+_-]{1,40}$/, 'Use a version such as 22.*, >=3.12 or 16.4.');
const command = z.string().trim().min(1).max(4000);
export const environmentSpec = z.strictObject({
  packages: z.array(z.strictObject({ name, version: version.optional() })).max(40).default([]),
  services: z.array(z.strictObject({
    name,
    /** Runs once, before the service first starts (for example `initdb -D "$SERVICE_DIR"`). */
    setup: command.optional(),
    /** Runs in the foreground and keeps running; it must listen on `$PORT`. */
    start: command,
  })).max(6).default([]),
  /** Run in order after the services are up, every time the environment is prepared (for example `npm ci`). */
  setup: z.array(command).max(10).default([]),
  env: z.record(z.string().regex(/^[A-Z_][A-Z0-9_]{0,63}$/), z.string().max(2000)).refine((value) => Object.keys(value).length <= 40, 'At most 40 variables').default({}),
});
export type EnvironmentSpec = z.infer<typeof environmentSpec>;

/** The pixi manifest for a spec: conda-forge only, for the platform this server runs on. */
export function manifest(spec: EnvironmentSpec, platform: string): string {
  const dependencies = spec.packages.map((entry) => `${JSON.stringify(entry.name)} = ${JSON.stringify(entry.version ?? '*')}`);
  return ['[workspace]', 'name = "environment"', 'channels = ["conda-forge"]', `platforms = [${JSON.stringify(platform)}]`, '', '[dependencies]', ...dependencies, ''].join('\n');
}
