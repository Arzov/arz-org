import { afterEach, expect, it, vi } from 'vitest';
import { liveOutput } from '../../apps/api/src/mcp.ts';

afterEach(() => { vi.useRealTimers(); });

it('gathers command output for a second, without terminal colors, and passes long output on at once', () => {
  vi.useFakeTimers();
  const progress = vi.fn();
  const live = liveOutput(progress);
  live.write('\u001b[1mbuilding\u001b[0m\r');
  live.write('50%\r100%\n');
  expect(progress).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1000);
  expect(progress).toHaveBeenCalledWith('building\n50%\n100%');
  live.write('x'.repeat(5000));
  expect(progress).toHaveBeenLastCalledWith('x'.repeat(4000));
  live.write('   \n');
  live.flush();
  live.flush();
  expect(progress).toHaveBeenCalledTimes(2);
});
