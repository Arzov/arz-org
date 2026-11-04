import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

type Rule = { names: string[]; action: string; args?: unknown[]; includes?: unknown; excludes?: unknown };
type Profile = { defaultAction: string; syscalls: Rule[] };
type Compose = { services: Record<string, { security_opt?: string[] }> };

const NAMESPACE_SYSCALLS = ['unshare', 'setns', 'mount', 'umount', 'umount2', 'pivot_root', 'clone'];

const compose = async () => parse(await readFile('compose.yaml', 'utf8')) as Compose;
const profile = async () => JSON.parse(await readFile('docker/seccomp-sandbox.json', 'utf8')) as Profile;

describe('container sandbox seccomp profile', () => {
  // Docker's default profile refuses unprivileged user namespaces, so bubblewrap fails and agents fall back to read-only.
  it('gives the api and the workspace the sandbox profile while keeping no-new-privileges', async () => {
    const { services } = await compose();
    for (const name of ['api', 'workspace']) {
      expect(services[name]?.security_opt).toContain('seccomp=docker/seccomp-sandbox.json');
      expect(services[name]?.security_opt).toContain('no-new-privileges:true');
    }
    expect(services.app?.security_opt).not.toContain('seccomp=docker/seccomp-sandbox.json');
    expect(services.app?.security_opt?.some(option => option.startsWith('seccomp='))).toBe(false);
  });

  it('denies by default and allows the namespace syscalls bubblewrap needs without any capability', async () => {
    const { defaultAction, syscalls } = await profile();
    expect(defaultAction).toBe('SCMP_ACT_ERRNO');
    const unconditional = new Set(syscalls
      .filter(rule => rule.action === 'SCMP_ACT_ALLOW' && !rule.args?.length && !rule.includes && !rule.excludes)
      .flatMap(rule => rule.names));
    for (const name of NAMESPACE_SYSCALLS) expect(unconditional).toContain(name);
  });

  it('still refuses syscalls the default profile reserves for privileged containers', async () => {
    const { syscalls } = await profile();
    const unconditional = new Set(syscalls
      .filter(rule => rule.action === 'SCMP_ACT_ALLOW' && !rule.args?.length && !rule.includes && !rule.excludes)
      .flatMap(rule => rule.names));
    for (const name of ['bpf', 'perf_event_open', 'kexec_load', 'init_module', 'reboot', 'swapon', 'acct']) {
      expect(unconditional).not.toContain(name);
    }
  });
});
