import { expect, it } from 'vitest';
import { highlightedLines } from '../../apps/web/src/fileSyntax.ts';

it('highlights HTML without executing it and preserves line boundaries', () => {
  const lines = highlightedLines('page.html', '<h1>Hello</h1>\n<script>alert(1)</script>');
  expect(lines).toHaveLength(2);
  expect(lines[0]).toContain('hljs-');
  expect(lines.join('')).not.toContain('<script>');
});

it('preserves plain text and unknown text extensions safely', () => {
  expect(highlightedLines('notes.txt', '<hello>&\nworld')).toEqual(['&lt;hello&gt;&amp;', 'world']);
  expect(highlightedLines('notes.custom', 'hello')).toEqual(['hello']);
});
