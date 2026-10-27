import { spawn as nodeSpawn } from 'node:child_process';
import { runnerEnvironment, type SpawnProcess } from './claude.ts';

export interface CommandResult { code: number | null; stdout: string; stderr?: string }
/** Runs a short CLI command; resolves `null` when the CLI is not installed. Some CLIs report status on stderr. */
export type CommandRunner = (command: string, args: string[], options?: { stdin?: string }) => Promise<CommandResult | null>;

export function createCommandRunner(options: { spawn?: SpawnProcess; env?: NodeJS.ProcessEnv; timeoutMs?: number } = {}): CommandRunner {
  const spawn = options.spawn ?? (nodeSpawn as unknown as SpawnProcess);
  const env = runnerEnvironment(options.env ?? process.env);
  const timeoutMs = options.timeoutMs ?? 30_000;
  return (command, args, { stdin = '' } = {}) => new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    const child = spawn(command, args, { cwd: env.HOME ?? '/', env, stdio: ['pipe', 'pipe', 'pipe'] });
    const timer = setTimeout(() => child.kill('SIGTERM'), timeoutMs);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => { stdout += chunk; });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => { stderr += chunk; });
    child.on('error', () => { clearTimeout(timer); resolve(null); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
    child.stdin.end(stdin);
  });
}
