interface Capabilities {
  platform: string;
  arch: string;
  git: { available: boolean };
  githubCli: { available: boolean; authenticated: boolean };
  docker: { available: boolean; usable: boolean };
  elevated: boolean;
  worktreesRoot: string;
  deviceProviders: Array<{ id: string; available: boolean }>;
}

/** One line the person can read at start-up; it names facts only, never tokens, paths outside the work folder or provider output. */
export function describeCapabilities(value: Capabilities): string {
  const docker = !value.docker.available ? 'Docker not installed' : value.docker.usable ? 'Docker ready' : 'Docker installed, daemon not running';
  const github = !value.githubCli.available ? 'GitHub CLI missing' : value.githubCli.authenticated ? 'GitHub CLI signed in' : 'GitHub CLI not signed in';
  const devices = value.deviceProviders.filter(provider => provider.available).map(provider => provider.id).join(', ') || 'none';
  return [`${value.platform}/${value.arch}`, docker, github, `git ${value.git.available ? 'available' : 'missing'}`,
    `device providers: ${devices}`, ...value.elevated ? ['administrator session'] : [], `work folder ${value.worktreesRoot}`].join(' · ');
}

/** Timestamped progress on stderr, so the terminal shows what the runner is doing while the app shows "Working". */
export function progress(message: string): void {
  process.stderr.write(`[${new Date().toISOString().slice(11, 19)}] ${message}\n`);
}
