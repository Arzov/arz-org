import { StringDecoder } from 'node:string_decoder';

type Stream = 'stdout' | 'stderr';
type State = 'text' | 'escape' | 'escapeIntermediate' | 'csi' | 'controlString' | 'controlStringEscape';

export function createLocalOutputBuffer({ maxBytes }: { maxBytes: number }) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) {
    throw new RangeError('maxBytes must be a positive safe integer');
  }

  const streams: Record<Stream, { decoder: StringDecoder; state: State }> = {
    stdout: { decoder: new StringDecoder('utf8'), state: 'text' },
    stderr: { decoder: new StringDecoder('utf8'), state: 'text' },
  };
  let text = '';
  let bytes = 0;
  let truncated = false;
  let closed = false;
  let finished = false;

  function consume(stream: Stream, value: string) {
    const current = streams[stream];
    for (const char of value) {
      const code = char.codePointAt(0)!;
      switch (current.state) {
        case 'controlString':
          if (code === 0x07 || code === 0x9c) current.state = 'text';
          else if (code === 0x1b) current.state = 'controlStringEscape';
          continue;
        case 'controlStringEscape':
          current.state = code === 0x5c || code === 0x07 || code === 0x9c ? 'text' : 'controlString';
          continue;
        case 'csi':
          if (code >= 0x40 && code <= 0x7e) current.state = 'text';
          else if (code === 0x1b) current.state = 'escape';
          continue;
        case 'escapeIntermediate':
          if (code >= 0x30 && code <= 0x7e) current.state = 'text';
          else if (code === 0x1b) current.state = 'escape';
          continue;
        case 'escape':
          if (code === 0x5b) current.state = 'csi';
          else if (code === 0x5d || code === 0x50 || code === 0x58 || code === 0x5e || code === 0x5f) current.state = 'controlString';
          else if (code >= 0x20 && code <= 0x2f) current.state = 'escapeIntermediate';
          else if (code !== 0x1b) current.state = 'text';
          continue;
        case 'text':
          if (code === 0x1b) { current.state = 'escape'; continue; }
          if (code === 0x9b) { current.state = 'csi'; continue; }
          if (code === 0x90 || code === 0x98 || code === 0x9d || code === 0x9e || code === 0x9f) {
            current.state = 'controlString';
            continue;
          }
          if ((code < 0x20 && code !== 0x0a && code !== 0x09) || (code >= 0x7f && code <= 0x9f)) continue;
      }
      if (truncated) continue;
      const size = Buffer.byteLength(char, 'utf8');
      if (bytes + size > maxBytes) {
        truncated = true;
      } else {
        text += char;
        bytes += size;
      }
    }
  }

  return {
    write(stream: Stream, chunk: Buffer): void {
      if (closed || finished) return;
      // Decode in bounded slices even when a caller supplies a very large chunk.
      for (let offset = 0; offset < chunk.length; offset += 4096) {
        consume(stream, streams[stream].decoder.write(chunk.subarray(offset, offset + 4096)));
      }
    },
    read(): { text: string; truncated: boolean } {
      return { text, truncated };
    },
    finish(): void {
      if (closed || finished) return;
      finished = true;
      consume('stdout', streams.stdout.decoder.end());
      consume('stderr', streams.stderr.decoder.end());
    },
    close(): void {
      closed = true;
      text = '';
      bytes = 0;
      truncated = false;
      for (const stream of Object.values(streams)) {
        stream.decoder = new StringDecoder('utf8');
        stream.state = 'text';
      }
    },
  };
}
