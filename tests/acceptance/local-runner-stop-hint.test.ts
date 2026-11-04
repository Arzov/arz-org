import { describe, expect, it } from 'vitest';
import { runnerStopHint } from '../../apps/local-runner/src/foreground.ts';

describe('runner stop hint', () => {
  it('explains an expired review instead of a generic failure', () => {
    expect(runnerStopHint({ status: 404 })).toBe('This review is no longer available. Ask in the chat for a fresh command.');
  });
  it('tells the person to approve a waiting computer', () => {
    expect(runnerStopHint({ status: 409 })).toMatch(/waiting for approval/);
  });
  it('names the inspection cause so the person can fix the computer', () => {
    expect(runnerStopHint({ inspection: 'github-unauthenticated' })).toContain('github-unauthenticated');
    expect(runnerStopHint({ inspection: 'network-unreachable' })).toMatch(/fresh review card/);
  });
  it('keeps a generic message for unknown failures without echoing details', () => {
    expect(runnerStopHint(new Error('synthetic provider output 1234'))).toBe('Local runner stopped. Verify the connection, GitHub access, Docker, and the selected project.');
  });
});
