import { describe, expect, it } from 'vitest';
import { environmentSpec, manifest } from '../../packages/workspace/src/spec.ts';

describe('the environment an agent asks for', () => {
  it('accepts packages, services, setup commands and variables, with sensible defaults', () => {
    const spec = environmentSpec.parse({ packages: [{ name: 'nodejs', version: '22.*' }, { name: 'postgresql', version: '16.*' }, { name: 'redis' }],
      services: [{ name: 'postgres', setup: 'initdb -D "$SERVICE_DIR"', start: 'postgres -D "$SERVICE_DIR" -p "$PORT"' }], setup: ['npm ci'], env: { NODE_ENV: 'test' } });
    expect(spec.services[0]!.name).toBe('postgres');
    expect(environmentSpec.parse({})).toEqual({ packages: [], services: [], setup: [], env: {} });
    expect(manifest(spec, 'linux-aarch64')).toBe('[workspace]\nname = "environment"\nchannels = ["conda-forge"]\nplatforms = ["linux-aarch64"]\n\n[dependencies]\n"nodejs" = "22.*"\n"postgresql" = "16.*"\n"redis" = "*"\n');
  });

  it('refuses names, versions and variables that could escape the manifest or the shell, and too much of anything', () => {
    for (const bad of [
      { packages: [{ name: 'Node' }] }, { packages: [{ name: 'a"b' }] }, { packages: [{ name: 'node', version: '22"\n[x]' }] },
      { services: [{ name: 'db', start: '' }] }, { env: { lower: 'x' } }, { env: { A: 'x'.repeat(2001) } },
      { packages: Array.from({ length: 41 }, (_, index) => ({ name: `p${index}` })) }, { unknown: true },
      { env: Object.fromEntries(Array.from({ length: 41 }, (_, index) => [`V${index}`, 'x'])) },
    ]) expect(environmentSpec.safeParse(bad).success).toBe(false);
  });
});
