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
  // Static by default: an empty sandbox allows no scripts, and the frame loads the server's own policy-locked route.
  expect(frame.getAttribute('sandbox')).toBe('');
  expect(frame.getAttribute('src')).toContain('/api/artifacts/file/render');
  expect(frame.getAttribute('src')).not.toContain('scripts=1');
  expect(container.querySelector('script')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Code' }));
  expect(container.querySelector('.file-content')).toHaveTextContent('alert(1)');
  expect(container.querySelector('.hljs-name')).not.toBeNull();
  expect(container.querySelector('script')).toBeNull();
  expect(screen.queryByTitle('Preview of page.html')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Preview' }));
  await userEvent.click(screen.getByRole('button', { name: 'Run scripts' }));
  const live = screen.getByTitle('Preview of page.html');
  expect(live.getAttribute('sandbox')).toBe('allow-scripts');
  expect(live.getAttribute('src')).toContain('scripts=1');
  expect(screen.getByText(/cannot reach the network/)).toBeInTheDocument();
});

it('offers no rendered preview for source files that are not HTML', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ kind: 'text', path: 'notes.md', size: 10, text: '# Title', sensitive: false })));
  const { container } = render(<ArtifactViewer artifactId="file" name="notes.md" onBack={vi.fn()} onSessionExpired={vi.fn()} />);
  await waitFor(() => expect(container.querySelector('.file-content')).toHaveTextContent('# Title'));
  expect(container.querySelector('iframe')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Preview' })).toBeNull();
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
  expect(screen.getByRole('button', { name: /Download/ })).toBeInTheDocument();
});
