import { spawn as nodeSpawn } from 'node:child_process';
import { runnerEnvironment, type SpawnProcess } from './claude.ts';

export interface CommandResult { code: number | null; stdout: string; stderr?: string }
/**
 * Runs a short CLI command; resolves `null` when the CLI is not installed. Some CLIs report status on stderr.
 * With `until`, stdin stays open (servers that exit on end of input) and the command stops once stdout satisfies it.
 */
/** Lets at most `size` tasks run at once; the others wait their turn, so a burst of status reads never starves agent runs of processes. */
export function createLimiter(size: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  const release = () => { const next = waiting.shift(); if (next) next(); else active--; };
  return <T>(task: () => Promise<T>): Promise<T> => {
    const start = () => task().finally(release);
    if (active < size) { active++; return start(); }
    return new Promise<T>((resolve, reject) => { waiting.push(() => { start().then(resolve, reject); }); });
  };
}
/** A command that was killed or aborted (a signal, or a crash such as exit 134) says nothing about the account it was asked about. */
export const commandCrashed = (result: CommandResult) => result.code === null || result.code >= 128;

/** `env` adds variables for this one call (for example a CLI's injected configuration). */
export type CommandRunner = (command: string, args: string[], options?: { stdin?: string; until?: (stdout: string) => boolean; env?: Record<string, string> }) => Promise<CommandResult | null>;

export function createCommandRunner(options: { spawn?: SpawnProcess; env?: NodeJS.ProcessEnv; timeoutMs?: number; limiter?: ReturnType<typeof createLimiter> } = {}): CommandRunner {
  const spawn = options.spawn ?? (nodeSpawn as unknown as SpawnProcess);
  const env = runnerEnvironment(options.env ?? process.env);
  const timeoutMs = options.timeoutMs ?? 30_000;
  const execute: CommandRunner = (command, args, { stdin = '', until, env: extra } = {}) => new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    const child = spawn(command, args, { cwd: env.HOME ?? '/', env: extra ? { ...env, ...extra } : env, stdio: ['pipe', 'pipe', 'pipe'] });
    // A CLI that exits before reading its input makes the write fail (EPIPE); unhandled, that would crash the whole server.
    child.stdin.on('error', () => undefined);
    const timer = setTimeout(() => child.kill('SIGTERM'), timeoutMs);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => { stdout += chunk; if (until?.(stdout)) child.kill('SIGTERM'); });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => { stderr += chunk; });
    // Only a missing CLI is "not installed"; failing to start one (no processes or memory left) is an unreadable answer, not an absence.
    child.on('error', (error) => { clearTimeout(timer); resolve(error.code === 'ENOENT' ? null : { code: null, stdout, stderr: error.message }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
    if (until) child.stdin.write(stdin);
    else child.stdin.end(stdin);
  });
  const { limiter } = options;
  return limiter ? (command, args, extra) => limiter(() => execute(command, args, extra)) : execute;
}
