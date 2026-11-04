export type DeviceKind = 'emulator' | 'simulator';
export interface LocalDevice {
  id: string;
  provider: 'android' | 'ios';
  name: string;
  kind: DeviceKind;
  state: 'running' | 'stopped';
}
type Run = (file: string, args: string[], signal: AbortSignal) => Promise<string>;

/** Only emulators/simulators are exposed in this phase; physical devices are intentionally filtered out. */
export async function discoverDevices(run: Run, platform: NodeJS.Platform, signal: AbortSignal): Promise<LocalDevice[]> {
  const devices: LocalDevice[] = [];
  {
    const adb = await run('adb', ['devices', '-l'], signal).catch(() => '');
    for (const line of adb.split('\n').slice(1)) {
      const match = /^(emulator-\d+)\s+device\b(.*)$/.exec(line.trim());
      if (!match) continue;
      const model = /model:(\S+)/.exec(match[2] ?? '')?.[1] ?? match[1];
      devices.push({ id: match[1]!, provider: 'android', name: model, kind: 'emulator', state: 'running' });
    }
    const avds = await run('emulator', ['-list-avds'], signal).catch(() => '');
    for (const name of avds.split('\n').map(line => line.trim()).filter(Boolean)) {
      if (!devices.some(device => device.provider === 'android' && device.name === name)) devices.push({ id: name, provider: 'android', name, kind: 'emulator', state: 'stopped' });
    }
  }
  if (platform === 'darwin') {
    const raw = await run('xcrun', ['simctl', 'list', 'devices', 'available', '--json'], signal).catch(() => '');
    try {
      const parsed = JSON.parse(raw) as { devices?: Record<string, Array<{ udid?: string; name?: string; state?: string; isAvailable?: boolean }>> };
      for (const [runtime, entries] of Object.entries(parsed.devices ?? {})) {
        for (const entry of entries) {
          if (!entry.udid || !entry.name || entry.isAvailable === false) continue;
          devices.push({ id: entry.udid, provider: 'ios', name: `${entry.name} (${runtime.split('.').pop() ?? runtime})`, kind: 'simulator', state: entry.state === 'Booted' ? 'running' : 'stopped' });
        }
      }
    } catch { /* No Xcode simulator payload; keep Android results. */ }
  }
  return devices;
}

/** The app accepts at most this many analysis notes of this length; longer evidence is cut, never rejected. */
export const noteLimit = { count: 20, length: 512 };

export function boundNotes(notes: string[]): string[] {
  return notes.slice(0, noteLimit.count).map(note => note.length > noteLimit.length ? `${note.slice(0, noteLimit.length - 1)}…` : note);
}

/** Manifests first, so the agent still sees the stack when a large repository is cut to the app's 200 paths. */
export function boundPaths(paths: string[]): string[] {
  const valid = paths.filter(path => path.length > 0 && path.length <= 256);
  const depth = (path: string) => path.split('/').length;
  return [...valid].sort((left, right) => depth(left) - depth(right)).slice(0, 200);
}

/** One note per provider: running devices first, then as many names as fit, then a count of the rest. */
export function describeDevices(devices: LocalDevice[]): string[] {
  if (!devices.length) return ['No emulators or simulators were discovered.'];
  const notes: string[] = [];
  for (const provider of ['android', 'ios'] as const) {
    const own = devices.filter(device => device.provider === provider).sort((left, right) => Number(right.state === 'running') - Number(left.state === 'running'));
    if (!own.length) continue;
    const kind = provider === 'ios' ? 'simulators' : 'emulators';
    let note = `${provider} ${own.length} ${kind}:`;
    let shown = 0;
    for (const device of own) {
      const entry = ` ${device.name} [${device.state}];`;
      if (note.length + entry.length > noteLimit.length - 16) break;
      note += entry;
      shown++;
    }
    notes.push(shown < own.length ? `${note} +${own.length - shown} more` : note.replace(/;$/, ''));
  }
  return notes;
}
