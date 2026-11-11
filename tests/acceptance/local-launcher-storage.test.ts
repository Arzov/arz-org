import { execFile } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, expect, it } from 'vitest';
import { localLauncherCommands, launcherRootScript } from '../../packages/domain/src/local-launcher.ts';

const run = promisify(execFile);
const folders: string[] = [];
afterEach(async () => { await Promise.all(folders.splice(0).map(path => rm(path, { recursive: true, force: true }))); });

it('prepares the download directory only inside the selected folder, including spaces', async () => {
  const base = await mkdtemp(join(tmpdir(), 'zorg-launcher-')); folders.push(base);
  const root = join(base, 'My work');
  const { stdout } = await run(process.execPath, ['-e', launcherRootScript, root]);
  expect(stdout.trim()).toBe(root);
  expect(await readdir(join(root, '.zorg-runner'))).toEqual(['runtime']);
  expect(await readdir(base)).toEqual(['My work']);
});

it('downloads and runs inside the selected folder with the root argument inside the PowerShell block', () => {
  const commands = localLauncherCommands('https://zorg.example', 'offer', 'version', "C:\\My work\\Ada's", true);
  expect(commands.windows).not.toContain('$env:TEMP');
  expect(commands.posix).not.toContain('/tmp/');
  expect(commands.windows).toContain('Ada\'\'s');
  expect(commands.windows).toMatch(/node .*--root \$zorgRoot --migrate-legacy.*\}/);
  expect(commands.posix).toContain('--root "$zorg_root" --migrate-legacy');
});

it('does not allow the filesystem root as a work folder', async () => {
  await expect(run(process.execPath, ['-e', launcherRootScript, '/'])).rejects.toThrow();
});

it('downloads and executes the runner in a shell without interpreting metacharacters in the work folder', async () => {
  const base = await mkdtemp(join(tmpdir(), 'zorg-launcher-')); folders.push(base);
  const root = join(base, "Ada's folder $(touch unexpected)");
  const server = createServer((_req, res) => { res.end('console.log(JSON.stringify({file:import.meta.url,args:process.argv.slice(2)}))'); });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address() as { port: number };
    const commands = localLauncherCommands(`http://127.0.0.1:${address.port}`, 'offer', 'v', root, true);
    const { stdout } = await run('bash', ['-c', commands.posix], { cwd: base });
    const result = JSON.parse(stdout);
    expect(decodeURI(new URL(result.file).pathname)).toBe(join(root, '.zorg-runner', 'runtime', 'runner.mjs'));
    expect(result.args).toEqual(['--api', `http://127.0.0.1:${address.port}`, '--offer', 'offer', '--root', root, '--migrate-legacy']);
    expect(await readdir(base)).toEqual(["Ada's folder $(touch unexpected)"]);
  } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});
