import { describe, expect, it } from 'vitest';
import { classifyInspectionFailure } from '../../apps/local-runner/src/diagnostics.ts';

describe('local runner inspection diagnostics', () => {
  it('names a missing or unauthenticated GitHub CLI instead of a generic failure', () => {
    expect(classifyInspectionFailure({ code: 'ENOENT' })).toBe('github-cli-missing');
    expect(classifyInspectionFailure({ stderr: 'To get started with GitHub CLI, please run: gh auth login' })).toBe('github-unauthenticated');
    expect(classifyInspectionFailure({ stderr: 'gh: authentication required' })).toBe('github-unauthenticated');
  });

  it('separates denied access, unreachable network and rejected analysis', () => {
    expect(classifyInspectionFailure({ stderr: 'HTTP 404: Not Found' })).toBe('github-denied');
    expect(classifyInspectionFailure({ stderr: 'HTTP 403: Forbidden' })).toBe('github-denied');
    expect(classifyInspectionFailure({ stderr: 'dial tcp: lookup api.github.com: no such host' })).toBe('network-unreachable');
    expect(classifyInspectionFailure({ timedOut: true })).toBe('timeout');
    expect(classifyInspectionFailure({ status: 409, stderr: 'Not waiting for guided analysis' })).toBe('analysis-rejected');
  });

  it('falls back to the generic code and never leaks the raw message', () => {
    expect(classifyInspectionFailure({ stderr: 'fatal: something odd' })).toBe('inspection-unavailable');
    expect(classifyInspectionFailure(new Error('x'))).toBe('inspection-unavailable');
  });
});
