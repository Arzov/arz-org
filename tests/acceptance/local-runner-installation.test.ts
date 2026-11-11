import { expect, it } from 'vitest';
import { validatePortableInstallation } from '../../apps/local-runner/src/installation.ts';

it('refuses system installers and elevated installs instead of scattering files on the host', () => {
  for (const executable of ['brew', '/usr/bin/apt-get', 'winget.exe', 'sudo', 'installer', 'msiexec.exe']) {
    expect(() => validatePortableInstallation({ executable, args: ['install', 'sdk'], privilege: 'user' }, '/work')).toThrow(/portable|system/i);
  }
  expect(() => validatePortableInstallation({ executable: 'npm', args: ['install'], privilege: 'elevated' }, '/work')).toThrow(/administrator/i);
});

it('allows portable installs and rejects explicit destinations outside the work folder', () => {
  expect(() => validatePortableInstallation({ executable: 'tar', args: ['-xf', 'sdk.tgz', '-C', '/work/.zorg-runner/tools/sdk'], privilege: 'user' }, '/work')).not.toThrow();
  for (const destination of ['/opt/sdk', '--prefix=/usr/local', '--target=../../../outside', '~/sdk']) {
    expect(() => validatePortableInstallation({ executable: 'npm', args: ['install', destination], privilege: 'user' }, '/work')).toThrow(/work folder/i);
  }
});
