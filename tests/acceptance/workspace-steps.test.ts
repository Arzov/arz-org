import { describe, expect, it } from 'vitest';
import { describeTool } from '../../packages/runner/src/claude.ts';

describe('workspace steps in the work log read as what happened', () => {
  it('names the command run, what was prepared, and stopping, whatever the runtime calls the tool', () => {
    expect(describeTool('mcp__arzov__env_exec', { worktree: 'abcd1234', command: 'npm test' })).toBe('Workspace · npm test');
    expect(describeTool('arzov_env_exec', {})).toBe('Workspace · command');
    expect(describeTool('mcp__arzov__env_up', { spec: { packages: [{ name: 'nodejs', version: '22.*' }, { name: 'postgresql' }], services: [{ name: 'postgres' }, {}] } }))
      .toBe('Workspace · prepare nodejs 22.*, postgresql + postgres');
    expect(describeTool('arzov_env_up', { spec: {} })).toBe('Workspace · prepare environment');
    expect(describeTool('arzov_env_up', { spec: { packages: [null] } })).toBe('Workspace · prepare ?');
    expect(describeTool('mcp__arzov__env_down', { remove: true })).toBe('Workspace · remove environment');
    expect(describeTool('mcp__arzov__env_down', {})).toBe('Workspace · stop environment');
    expect(describeTool('mcp__arzov__env_status', undefined)).toBe('Workspace · environments');
    expect(describeTool('mcp__arzov__env_exec', { command: 'x'.repeat(300) })).toHaveLength(200);
    // Everything else keeps its usual label.
    expect(describeTool('mcp__arzov__list_tasks', {})).toBe('arzov · list_tasks');
  });
});
