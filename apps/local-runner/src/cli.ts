import { runForeground, runnerStopHint } from './foreground.ts';
import { initializeStorage, legacyStorageExists, migrateLegacyStorage, saveRoot } from './config.ts';

const usage = 'Usage: runner --api <origin> (--offer <id> | --pair <code>) [--root <folder>] [--device <id>] [--migrate-legacy]';

async function readStdin(): Promise<string> {
  let code = '';
  for await (const chunk of process.stdin) {
    code += String(chunk);
    if (code.length > 200) throw new Error('Invalid pairing code');
  }
  return code.trim();
}

async function main(): Promise<void> {
  const major = Number(process.versions.node.split('.')[0]);
  if (!Number.isFinite(major) || major < 24) {
    throw new Error('Local runner needs Node 24.11 or newer; run node --version and install the current LTS.');
  }
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(usage);
    return;
  }
  let api = '';
  let offerId: string | undefined;
  let code: string | undefined;
  let root: string | undefined;
  let device: string | undefined;
  let migrate = false;
  for (let index = 0; index < args.length; index++) {
    const value = args[index]!;
    if (value === '--api') api = args[++index] ?? '';
    else if (value === '--offer') offerId = args[++index];
    else if (value === '--pair') code = args[++index];
    else if (value === '--root') root = args[++index];
    else if (value === '--device') device = args[++index];
    else if (value === '--migrate-legacy') migrate = true;
    else if (!api && !value.startsWith('--')) api = value;
    else throw new Error(usage);
  }
  if (!api || (!offerId && !code && !process.stdin.isTTY)) {
    if (!api) throw new Error(usage);
    code = await readStdin();
  }
  if (!api || (!offerId && !code)) throw new Error(usage);
  if (device !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(device)) throw new Error('Invalid local computer');
  if (root !== undefined) {
    await saveRoot(root);
  }
  await initializeStorage();
  if (migrate) {
    try { await migrateLegacyStorage(); }
    catch { console.error('Legacy migration could not finish (an existing destination, external symlink or unreadable file). Original files were retained. Uncheck migration to connect without copying legacy tools.'); throw new Error('Legacy storage migration failed'); }
    console.error('Legacy runner tools copied into the work folder. Original files were retained.');
  }
  else if (await legacyStorageExists()) console.error('Legacy ~/.zorg-runner data was left untouched. Select migration in Local Connect to copy its tools into the work folder.');
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    await runForeground(api, { ...(offerId ? { offerId } : { code: code! }), ...(device ? { deviceId: device } : {}) }, controller.signal);
  } finally {
    code = '';
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  }
}

main().catch((error: unknown) => {
  // Neither provider output nor token-bearing errors are written to the terminal.
  console.error(runnerStopHint(error));
  process.exitCode = 1;
});
