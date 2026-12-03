/** Fixed container options only; callers must not append API-provided arguments. */
export function previewDockerArgs(name: string, image: string, port: number): string[] {
  if (!/^zorg-review-[a-z0-9][a-z0-9-]{0,51}$/.test(name)) throw new Error('Invalid review container name');
  if (!/^zorg-review-[a-z0-9][a-z0-9-]{0,51}$/.test(image)) throw new Error('Invalid review image name');
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid preview port');

  return [
    'run', '--detach', '--name', name,
    '--publish', `127.0.0.1:${port}:5173`,
    '--cpus', '2', '--memory', '1g', '--pids-limit', '256',
    '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
    '--read-only', '--tmpfs', '/tmp:rw,noexec,nosuid,size=64m',
    '--user', '1000:1000',
    image,
  ];
}
