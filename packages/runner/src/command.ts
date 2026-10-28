import { spawn as nodeSpawn } from 'node:child_process';
import { runnerEnvironment, type SpawnProcess } from './claude.ts';

export interface CommandResult { code: number | null; stdout: string; stderr?: string }
/**
 * Runs a short CLI command; resolves `null` when the CLI is not installed. Some CLIs report status on stderr.
 * With `until`, stdin stays open (servers that exit on end of input) and the command stops once stdout satisfies it.
 */
export type CommandRunner = (command: string, args: string[], options?: { stdin?: string; until?: (stdout: string) => boolean }) => Promise<CommandResult | null>;

export function createCommandRunner(options: { spawn?: SpawnProcess; env?: NodeJS.ProcessEnv; timeoutMs?: number } = {}): CommandRunner {
  const spawn = options.spawn ?? (nodeSpawn as unknown as SpawnProcess);
  const env = runnerEnvironment(options.env ?? process.env);
  const timeoutMs = options.timeoutMs ?? 30_000;
  return (command, args, { stdin = '', until } = {}) => new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    const child = spawn(command, args, { cwd: env.HOME ?? '/', env, stdio: ['pipe', 'pipe', 'pipe'] });
    // A CLI that exits before reading its input makes the write fail (EPIPE); unhandled, that would crash the whole server.
    child.stdin.on('error', () => undefined);
    const timer = setTimeout(() => child.kill('SIGTERM'), timeoutMs);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => { stdout += chunk; if (until?.(stdout)) child.kill('SIGTERM'); });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => { stderr += chunk; });
    child.on('error', () => { clearTimeout(timer); resolve(null); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
    if (until) child.stdin.write(stdin);
    else child.stdin.end(stdin);
  });
}
