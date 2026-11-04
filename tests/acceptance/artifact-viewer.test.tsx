// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ArtifactViewer } from '../../apps/web/src/ArtifactViewer.tsx';
import { json } from '../ui.ts';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('shows artifact HTML as highlighted source, never executable markup', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ kind: 'text', path: 'page.html', size: 30, text: '<script>alert(1)</script>', sensitive: false })));
  const { container } = render(<ArtifactViewer artifactId="file" name="page.html" onBack={vi.fn()} onSessionExpired={vi.fn()} />);
  await screen.findByRole('button', { name: /Back to chat/ });
  const { waitFor } = await import('@testing-library/react');
  await waitFor(() => expect(container.querySelector('.file-content')).toHaveTextContent('alert(1)'));
  expect(container.querySelector('script')).toBeNull();
  expect(container.querySelector('.hljs-name')).not.toBeNull();
  expect(screen.getByRole('button', { name: /Back to chat/ })).toBeInTheDocument();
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
