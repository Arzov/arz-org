type Run = (file: string, args: string[], signal: AbortSignal) => Promise<string>;

/** Probe only technologies the repository actually needs; nothing here executes repository code. */
const probes: Record<string, { file: string; args: string[] }> = {
  node: { file: 'node', args: ['--version'] },
  python: { file: 'python3', args: ['--version'] },
  go: { file: 'go', args: ['version'] },
  rust: { file: 'cargo', args: ['--version'] },
  maven: { file: 'mvn', args: ['--version'] },
  gradle: { file: 'gradle', args: ['--version'] },
  dotnet: { file: 'dotnet', args: ['--version'] },
  flutter: { file: 'flutter', args: ['--version'] },
  adb: { file: 'adb', args: ['version'] },
  emulator: { file: 'emulator', args: ['-version'] },
  java: { file: 'java', args: ['-version'] },
  xcodebuild: { file: 'xcodebuild', args: ['-version'] },
};

/** A mobile stack also needs its host device toolchain checked, so the agent never assumes an SDK is missing. */
export function withDeviceToolchain(technologies: string[], platform: NodeJS.Platform): string[] {
  if (!technologies.includes('flutter') && !technologies.includes('gradle')) return technologies;
  return [...technologies, 'adb', 'emulator', 'java', ...platform === 'darwin' ? ['xcodebuild'] : []];
}

export async function probeTechnologies(technologies: string[], run: Run, signal: AbortSignal): Promise<string[]> {
  return Promise.all([...new Set(technologies)].filter(id => probes[id]).map(async id => {
    const probe = probes[id]!;
    try {
      const output = await run(probe.file, probe.args, signal);
      const line = output.split('\n').map(value => value.trim()).find(Boolean) ?? 'installed';
      return `${id}: ${line.slice(0, 160)}`;
    } catch (error) {
      // Only a missing executable is "missing"; a slow first run (Flutter, Gradle) is present but unverified.
      return (error as { code?: unknown }).code === 'ENOENT' ? `${id}: missing` : `${id}: installed, version check did not finish`;
    }
  }));
}
