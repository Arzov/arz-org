import { expect, it } from 'vitest';
import { previewDockerArgs } from '../../apps/local-runner/src/docker.ts';

it('binds previews to loopback without privileged host access or host mounts', () => {
  const args = previewDockerArgs('zorg-review-123', 'zorg-review-image', 49152);
  expect(args).toContain('127.0.0.1:49152:5173');
  expect(args).not.toContain('--privileged');
  expect(args).not.toContain('--network=host');
  expect(args).not.toContain('--volume');
  expect(args).not.toContain('-v');
  expect(() => previewDockerArgs('other-container', 'zorg-review-image', 49152)).toThrow();
  expect(() => previewDockerArgs('zorg-review-123', 'zorg-review-image', 80)).toThrow();
});
