/** Shared by the server and the connection card: root arguments belong to the node command, including in PowerShell. */
export const launcherRootScript = `const f=require('node:fs'),p=require('node:path'),o=require('node:os');let r=process.argv[1];if(r==='~')r=o.homedir();else if(r.startsWith('~/'))r=p.join(o.homedir(),r.slice(2));if(!p.isAbsolute(r))throw Error('Choose an absolute work folder');r=p.resolve(r);if(r===p.parse(r).root||r===o.homedir())throw Error('Choose a dedicated work folder');f.mkdirSync(r,{recursive:true,mode:0o750});r=f.realpathSync(r);if(r===p.parse(r).root||r===f.realpathSync(o.homedir()))throw Error('Choose a dedicated work folder');for(const s of ['.zorg-runner','runtime']){const d=p.join(r,'.zorg-runner',...(s==='runtime'?['runtime']:[]));if(!f.existsSync(d))f.mkdirSync(d,{mode:0o700});const v=p.relative(r,f.realpathSync(d));if(v==='..'||v.startsWith('..'+p.sep)||p.isAbsolute(v))throw Error('Runner directory escapes work folder')}const b=p.join(r,'.zorg-runner','runtime','runner.mjs');if(f.existsSync(b)&&f.lstatSync(b).isSymbolicLink())throw Error('Runner executable must not be a symlink');process.stdout.write(r);`;

const posixQuote = (value: string) => `'${value.replace(/'/g, "'\\''")}'`;
const windowsQuote = (value: string) => `'${value.replace(/'/g, "''")}'`;

export function localLauncherCommands(origin: string, offerId: string, version: string, root = '~/Zorg', migrate = false, deviceId?: string) {
  const url = `${origin}/api/local-review/runner.mjs?v=${version}`;
  const device = deviceId ? ` --device ${posixQuote(deviceId)}` : '';
  const windowsDevice = deviceId ? ` --device ${windowsQuote(deviceId)}` : '';
  const flags = `--api ${posixQuote(origin)} --offer ${posixQuote(offerId)} --root "$zorg_root"${device}${migrate ? ' --migrate-legacy' : ''}`;
  const prepare = `zorg_root=$(node -e ${posixQuote(launcherRootScript)} ${posixQuote(root)}) && curl -fsSL ${posixQuote(url)} -o "$zorg_root/.zorg-runner/runtime/runner.mjs"`;
  return {
    version, origin, offerId,
    posix: `${prepare} && node "$zorg_root/.zorg-runner/runtime/runner.mjs" ${flags}`,
    posixElevated: `${prepare} && sudo env "PATH=$PATH" node "$zorg_root/.zorg-runner/runtime/runner.mjs" ${flags}`,
    windows: `$zorgRoot = & node -e ${windowsQuote(launcherRootScript)} ${windowsQuote(root)}; if ($LASTEXITCODE -eq 0) { curl.exe -fsSL ${windowsQuote(url)} -o "$zorgRoot\\.zorg-runner\\runtime\\runner.mjs"; if ($LASTEXITCODE -eq 0) { node "$zorgRoot\\.zorg-runner\\runtime\\runner.mjs" --api ${windowsQuote(origin)} --offer ${windowsQuote(offerId)} --root $zorgRoot${windowsDevice}${migrate ? ' --migrate-legacy' : ''} } }`,
    fallback: `pnpm exec tsx apps/local-runner/src/cli.ts --api ${posixQuote(origin)} --offer ${posixQuote(offerId)} --root ${posixQuote(root)}${device}${migrate ? ' --migrate-legacy' : ''}`,
  };
}
