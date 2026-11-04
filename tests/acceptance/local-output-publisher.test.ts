import { describe, expect, it, vi } from 'vitest';
import { createOutputPublisher } from '../../apps/local-runner/src/output-publisher.ts';

describe('local process output publisher', () => {
  it('sends bounded accumulated plain text only through the provided sink', async () => {
    const send = vi.fn(async (_snapshot: { text: string; truncated: boolean }) => undefined);
    const publisher = createOutputPublisher({ send, maxBytes: 32 });
    publisher.write('stdout', Buffer.from('\u001b[31mBuilding\u001b[0m\n'));
    publisher.write('stderr', Buffer.from('done'));
    await publisher.flush();
    expect(send).toHaveBeenCalledWith({ text: 'Building\ndone', truncated: false });
    publisher.close();
    publisher.write('stdout', Buffer.from('after close'));
    await publisher.flush();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('reports truncated output and tolerates a denied transport without throwing into the process', async () => {
    const send = vi.fn(async (_snapshot: { text: string; truncated: boolean }) => { throw new Error('offline'); });
    const publisher = createOutputPublisher({ send, maxBytes: 4 });
    publisher.write('stdout', Buffer.from('123456'));
    await expect(publisher.flush()).resolves.toBeUndefined();
    expect(send).toHaveBeenCalledWith({ text: '1234', truncated: true });
    publisher.close();
  });

  it('drains output arriving during an in-flight request before the final flush returns', async () => {
    let release!: () => void;
    const send = vi.fn().mockImplementationOnce(() => new Promise<void>(resolve => { release = resolve; })).mockResolvedValue(undefined);
    const publisher = createOutputPublisher({ send, maxBytes: 100 });
    publisher.write('stdout', Buffer.from('first'));
    const first = publisher.flush();
    publisher.write('stderr', Buffer.from(' second'));
    const last = publisher.flush();
    release();
    await Promise.all([first, last]);
    expect(send).toHaveBeenLastCalledWith({ text: 'first second', truncated: false });
    publisher.close();
  });

  it('does not repeatedly resend output once the byte cap has been reached', async () => {
    const send = vi.fn(async (_snapshot: { text: string; truncated: boolean }) => undefined);
    const publisher = createOutputPublisher({ send, maxBytes: 4 });
    publisher.write('stdout', Buffer.from('12345'));
    await publisher.flush();
    publisher.write('stdout', Buffer.from('6789'));
    await publisher.flush();
    expect(send).toHaveBeenCalledTimes(1);
    publisher.close();
  });
});
