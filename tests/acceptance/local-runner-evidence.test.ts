import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { boundNotes, describeDevices, type LocalDevice } from '../../apps/local-runner/src/devices.ts';
import { classifyInspectionFailure } from '../../apps/local-runner/src/diagnostics.ts';
import { composeDefinition, composeProject, composeRunArgs, executionTarget, imageFor } from '../../apps/local-runner/src/containers.ts';
import { describeCapabilities } from '../../apps/local-runner/src/progress.ts';

const simulators: LocalDevice[] = Array.from({ length: 40 }, (_, index) => ({
  id: `sim-${index}`, provider: 'ios', name: `iPhone 16 Pro Max (iOS-18-${index})`, kind: 'simulator', state: 'stopped',
}));

describe('local runner analysis evidence', () => {
  it('summarises many Xcode simulators into notes the app accepts', () => {
    const notes = describeDevices([...simulators, { id: 'emulator-5554', provider: 'android', name: 'Pixel_8', kind: 'emulator', state: 'running' }]);
    expect(notes).toHaveLength(2);
    for (const note of notes) expect(note.length).toBeLessThanOrEqual(512);
    expect(notes.find(note => note.startsWith('ios'))).toMatch(/40 simulators.*\+\d+ more/);
    expect(notes.find(note => note.startsWith('android'))).toContain('Pixel_8 [running]');
    expect(describeDevices([])).toEqual(['No emulators or simulators were discovered.']);
  });

  it('bounds every note and the note count to the analysis contract', () => {
    const notes = boundNotes(Array.from({ length: 30 }, () => 'x'.repeat(900)));
    expect(notes).toHaveLength(20);
    for (const note of notes) expect(note.length).toBeLessThanOrEqual(512);
  });

  it('names an app-rejected analysis payload instead of the generic inspection failure', () => {
    expect(classifyInspectionFailure({ status: 400 })).toBe('analysis-invalid');
  });
});

describe('local runner Docker-first stack', () => {
  let root = '';
  afterEach(async () => { if (root) await rm(root, { recursive: true, force: true }); });

  it('selects the Flutter image for a Flutter-only repository', async () => {
    root = await mkdtemp(join(tmpdir(), 'aur-stack-'));
    await writeFile(join(root, 'pubspec.yaml'), 'name: demo\n');
    expect(await imageFor(root)).toBe('ghcr.io/cirruslabs/flutter:stable');
  });

  it('names every stack zorg-<repository> so Docker Desktop shows it recognisably', () => {
    expect(composeProject('Aurora/flutter-demo')).toBe('zorg-flutter-demo');
    expect(composeProject('Acme/My_App.Web')).toBe('zorg-my-app-web');
    expect(composeProject('demo')).toBe('zorg-demo');
  });

  it('keeps Docker caches and writable SDKs in managed bind folders instead of named volumes', () => {
    const definition = composeDefinition({ project: 'zorg-flutter-demo', image: 'ghcr.io/cirruslabs/flutter:stable', root: '/work/demo', storageRoot: '/work/.zorg-runner/docker/stack', hash: 'abc123', uid: 501, gid: 20, repository: 'aurora/flutter-demo' });
    const service = definition.services.flutter;
    expect(definition.name).toBe('zorg-flutter-demo');
    expect(service).toMatchObject({ image: 'ghcr.io/cirruslabs/flutter:stable', user: '501:20', init: true, cap_drop: ['ALL'], security_opt: ['no-new-privileges:true'] });
    expect(service.volumes).toEqual([
      { type: 'bind', source: '/work/demo', target: '/workspace', bind: { create_host_path: false } },
      { type: 'bind', source: '/work/.zorg-runner/docker/stack/cache', target: '/cache', bind: { create_host_path: false } },
      { type: 'bind', source: '/work/.zorg-runner/docker/stack/flutter-sdk', target: '/sdks/flutter', bind: { create_host_path: false } },
    ]);
    expect(JSON.stringify(definition)).not.toMatch(/privileged|network_mode|docker\.sock|ports/);
    expect(composeDefinition({ project: 'p', image: 'node:24-bookworm', root: '/w', storageRoot: '/w/.zorg-runner/docker/p', hash: 'h1', uid: 1, gid: 1, repository: 'r' }).services.node.volumes).toContainEqual(expect.objectContaining({ source: '/w/.zorg-runner/docker/p/node-modules-h1', target: '/workspace/node_modules' }));
  });

  it('runs a command through compose and publishes a service port on loopback only', () => {
    const args = composeRunArgs({ project: 'zorg-flutter-demo', file: '/home/me/.zorg-runner/stacks/x.json', service: 'flutter', name: 'zorg-flutter-demo-flutter-1a2b3c4d', workdir: '/workspace', port: 8080, command: ['flutter', 'run', '-d', 'web-server'] });
    expect(args.slice(0, 8)).toEqual(['compose', '-p', 'zorg-flutter-demo', '-f', '/home/me/.zorg-runner/stacks/x.json', 'run', '--rm', '-T']);
    expect(args).toEqual(expect.arrayContaining(['--name', 'zorg-flutter-demo-flutter-1a2b3c4d', '-p', '127.0.0.1:8080:8080', '-w', '/workspace']));
    expect(args.slice(-5)).toEqual(['flutter', 'flutter', 'run', '-d', 'web-server']);
    expect(composeRunArgs({ project: 'p', file: 'f', service: 'node', name: 'n', workdir: '/workspace', command: ['npm', 'test'] }).join(' ')).not.toMatch(/127\.0\.0\.1:/);
  });

  it('executes on the approved target instead of silently moving a host command into Docker', () => {
    expect(executionTarget({ target: 'host', executable: 'flutter' }, true)).toBe('host');
    expect(executionTarget({ target: 'container', executable: 'flutter' }, true)).toBe('container');
    expect(executionTarget({ target: 'device', mode: 'device', executable: 'flutter' }, true)).toBe('host');
    expect(() => executionTarget({ target: 'container', executable: 'flutter' }, false)).toThrow(/Docker is unavailable/);
  });
});

describe('local runner terminal progress', () => {
  it('prints the capabilities the agent will rely on, without secrets', () => {
    const line = describeCapabilities({ platform: 'darwin', arch: 'arm64', git: { available: true }, githubCli: { available: true, authenticated: true },
      docker: { available: true, usable: false }, elevated: false, worktreesRoot: '/Users/me/Zorg', deviceProviders: [{ id: 'android', available: true }, { id: 'ios', available: true }] });
    expect(line).toContain('darwin/arm64');
    expect(line).toContain('Docker installed, daemon not running');
    expect(line).toContain('GitHub CLI signed in');
    expect(line).toContain('/Users/me/Zorg');
  });
});

describe('local runner evidence bounds', () => {
  it('keeps shallow manifests and drops paths the app would reject', async () => {
    const { boundPaths } = await import('../../apps/local-runner/src/devices.ts');
    const paths = [...Array.from({ length: 300 }, (_, index) => `assets/deep/folder/${index}.png`), 'pubspec.yaml', `${'x'.repeat(300)}.txt`];
    const bounded = boundPaths(paths);
    expect(bounded).toHaveLength(200);
    expect(bounded[0]).toBe('pubspec.yaml');
    expect(bounded.every(path => path.length <= 256)).toBe(true);
  });

  it('reports a slow tool as installed instead of missing', async () => {
    const { probeTechnologies } = await import('../../apps/local-runner/src/tools.ts');
    const signal = new AbortController().signal;
    expect(await probeTechnologies(['flutter'], async () => { throw Object.assign(new Error('killed'), { code: 'EXIT' }); }, signal)).toEqual(['flutter: installed, version check did not finish']);
    expect(await probeTechnologies(['flutter'], async () => { throw Object.assign(new Error('spawn'), { code: 'ENOENT' }); }, signal)).toEqual(['flutter: missing']);
  });
});
