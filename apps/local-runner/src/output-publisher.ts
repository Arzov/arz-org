import { createLocalOutputBuffer } from './output-buffer.ts';

/** Best-effort, bounded snapshots; output is untrusted and may contain secrets. */
export function createOutputPublisher(options: { send: (snapshot: { text: string; truncated: boolean }) => Promise<void>; maxBytes: number }) {
  const buffer = createLocalOutputBuffer({ maxBytes: options.maxBytes });
  let closed = false;
  let pending = false;
  let inFlight: Promise<void> | undefined;
  async function flush() {
    if (closed || !pending) return;
    if (inFlight) { await inFlight; return flush(); }
    pending = false;
    inFlight = options.send(buffer.read()).catch(() => undefined).finally(() => { inFlight = undefined; });
    await inFlight;
    if (pending && !closed) await flush();
  }
  return {
    write(stream: 'stdout' | 'stderr', chunk: Buffer) {
      if (closed) return;
      const before = buffer.read();
      buffer.write(stream, chunk);
      const after = buffer.read();
      if (before.text !== after.text || before.truncated !== after.truncated) pending = true;
    },
    flush,
    close() { closed = true; pending = false; buffer.close(); },
  };
}
