import { describe, expect, it } from 'vitest';
import { createLocalOutputBuffer } from '../../apps/local-runner/src/output-buffer.ts';

describe('bounded local output buffer', () => {
  it('collects stdout and stderr as bounded plain text with explicit truncation', () => {
    const output = createLocalOutputBuffer({ maxBytes: 24 });
    output.write('stdout', Buffer.from('Building <app>\n'));
    output.write('stderr', Buffer.from('Problem: too many bytes'));
    const result = output.read();
    expect(result.text).toContain('Building <app>');
    expect(result.truncated).toBe(true);
    expect(Buffer.byteLength(result.text)).toBeLessThanOrEqual(24);
  });

  it('strips ANSI controls and handles split UTF-8 without creating invalid text', () => {
    const output = createLocalOutputBuffer({ maxBytes: 1024 });
    const message = Buffer.from('\u001b[31m¡Listo!\u001b[0m');
    output.write('stdout', message.subarray(0, 6));
    output.write('stdout', message.subarray(6));
    output.finish();
    expect(output.read().text).toBe('¡Listo!');
  });

  it('can clear all buffered text and does not accept more after close', () => {
    const output = createLocalOutputBuffer({ maxBytes: 1024 });
    output.write('stdout', Buffer.from('private output'));
    output.close();
    output.write('stderr', Buffer.from('after close'));
    expect(output.read()).toEqual({ text: '', truncated: false });
  });
});
