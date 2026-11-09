// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ArtifactViewer } from '../../apps/web/src/ArtifactViewer.tsx';
import { json } from '../ui.ts';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('previews artifact HTML in a sandboxed frame and keeps the source one click away, never executable markup', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ kind: 'text', path: 'page.html', size: 30, text: '<script>alert(1)</script>', sensitive: false })));
  const { container } = render(<ArtifactViewer artifactId="file" name="page.html" onBack={vi.fn()} onSessionExpired={vi.fn()} />);
  const frame = await screen.findByTitle('Preview of page.html');
  // Scripts run by default, but only in the sandbox: no same-origin, forms or top navigation, and the frame loads the server's own policy-locked route.
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-popups allow-popups-to-escape-sandbox');
  expect(frame.getAttribute('sandbox')).not.toContain('allow-same-origin');
  expect(screen.queryByRole('button', { name: /scripts/i })).toBeNull();
  const open = screen.getByRole('link', { name: /^Open/ });
  expect(open).toHaveAttribute('target', '_blank');
  expect(open).toHaveAttribute('rel', 'noopener noreferrer');
  expect(open.getAttribute('href')).toBe(frame.getAttribute('src'));
  expect(frame.getAttribute('src')).toContain('/api/artifacts/file/render');
  expect(frame.getAttribute('src')).toContain('scripts=1');
  expect(container.querySelector('script')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Code' }));
  expect(container.querySelector('.file-content')).toHaveTextContent('alert(1)');
  expect(container.querySelector('.hljs-name')).not.toBeNull();
  expect(container.querySelector('script')).toBeNull();
  expect(screen.queryByTitle('Preview of page.html')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Preview' }));
  expect(screen.getByTitle('Preview of page.html').getAttribute('src')).toContain('scripts=1');
  expect(screen.getByRole('link', { name: /^Open/ }).getAttribute('href')).toContain('scripts=1');
});

it('still renders a large HTML artifact when the code viewer refuses its source', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'File is larger than 512 KB to preview' }, 409)));
  const { container } = render(<ArtifactViewer artifactId="big" name="report.html" onBack={vi.fn()} onSessionExpired={vi.fn()} />);
  const frame = await screen.findByTitle('Preview of report.html');
  expect(frame.getAttribute('src')).toContain('/api/artifacts/big/render');
  expect(screen.queryByRole('alert')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Code' }));
  expect(screen.getByRole('status')).toHaveTextContent(/Source not shown \(File is larger than 512 KB to preview\)/);
  expect(container.querySelector('.file-content')).toBeNull();
});

it('keeps the size error for a large file that is not HTML', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'File is larger than 512 KB to preview' }, 409)));
  render(<ArtifactViewer artifactId="big" name="dump.txt" onBack={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('larger than 512 KB');
});

it('offers no rendered preview for source files that are neither HTML nor Markdown', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ kind: 'text', path: 'notes.txt', size: 10, text: '# Title', sensitive: false })));
  const { container } = render(<ArtifactViewer artifactId="file" name="notes.txt" onBack={vi.fn()} onSessionExpired={vi.fn()} />);
  await waitFor(() => expect(container.querySelector('.file-content')).toHaveTextContent('# Title'));
  expect(container.querySelector('iframe')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Preview' })).toBeNull();
});

it('shows a Markdown artifact as formatted text with the source one click away, never active markup', async () => {
  const text = '# Plan\n\nSome **bold** text and a [link](https://example.com).\n\n- [x] Draft\n- [ ] Ship\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n<script>alert(1)</script>\n\n![remote](https://tracker.example/pixel.png)\n';
  vi.stubGlobal('fetch', vi.fn(async () => json({ kind: 'text', path: 'plan.md', size: text.length, text, sensitive: false })));
  const { container } = render(<ArtifactViewer artifactId="file" name="plan.md" onBack={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('heading', { name: 'Plan' })).toBeInTheDocument();
  expect(screen.getByText('bold')).toHaveProperty('tagName', 'STRONG');
  expect(screen.getByRole('link', { name: 'link' })).toHaveAttribute('target', '_blank');
  expect(screen.getByRole('link', { name: 'link' })).toHaveAttribute('rel', 'noopener noreferrer');
  expect(screen.getByRole('table')).toBeInTheDocument();
  expect(screen.getAllByRole('checkbox')).toHaveLength(2);
  // Raw HTML is dropped, and nothing here is a frame or a script.
  expect(container.querySelector('script')).toBeNull();
  expect(container.querySelector('iframe')).toBeNull();
  expect(screen.queryByRole('link', { name: /^Open/ })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Code' }));
  expect(container.querySelector('.file-content')).toHaveTextContent('# Plan');
  expect(container.querySelector('.file-markdown')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Preview' }));
  expect(await screen.findByRole('heading', { name: 'Plan' })).toBeInTheDocument();
});

it('displays image artifacts in an inert image context', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ kind: 'image', path: 'logo.png', size: 100, mime: 'image/png', dataUrl: 'data:image/png;base64,AAAA', sensitive: false })));
  render(<ArtifactViewer artifactId="file" name="logo.png" onBack={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('img', { name: 'logo.png' })).toHaveAttribute('src', 'data:image/png;base64,AAAA');
});

it('keeps download available when a binary artifact cannot be previewed', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'Binary file preview is not supported' }, 409)));
  render(<ArtifactViewer artifactId="file" name="data.bin" onBack={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  // Download is in the overflow menu, not on the toolbar.
  expect(screen.queryByRole('button', { name: 'Download' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
  expect(await screen.findByRole('menuitem', { name: 'Download' })).toBeInTheDocument();
});

it('keeps one toolbar: close and name on the left, Preview, Code and Open, then the menu', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ kind: 'text', path: 'page.html', size: 30, text: '<p>Hi</p>', sensitive: false })));
  const onBack = vi.fn();
  render(<ArtifactViewer artifactId="file" name="page.html" onBack={onBack} onSessionExpired={vi.fn()} />);
  await screen.findByTitle('Preview of page.html');
  const names = Array.from(document.querySelectorAll('.file-mode-bar button, .file-mode-bar a')).map(element => element.getAttribute('aria-label') ?? element.textContent?.replace(/\s+/g, ' ').trim());
  expect(names).toEqual(['Close preview', 'Preview', 'Code', 'Open in a new browser tab', 'More actions']);
  await userEvent.click(screen.getByRole('button', { name: 'Close preview' }));
  expect(onBack).toHaveBeenCalled();
});
