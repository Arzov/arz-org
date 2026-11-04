// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { Markdown } from '../../apps/web/src/Markdown.tsx';
afterEach(cleanup);

it('opens canonical and API artifact links inside Chat instead of a new tab', async () => {
  const open = vi.fn();
  render(<Markdown onArtifact={open}>{'[Report](#artifact=file-a)\n\n[Download report](/api/artifacts/file-b/download)'}</Markdown>);
  await userEvent.click(screen.getByRole('link', { name: 'Report' }));
  await userEvent.click(screen.getByRole('link', { name: 'Download report' }));
  expect(open.mock.calls).toEqual([['file-a'], ['file-b']]);
  expect(screen.getByRole('link', { name: 'Report' })).not.toHaveAttribute('target');
});

it('does not intercept artifact-shaped links on another origin', async () => {
  const open = vi.fn();
  render(<Markdown onArtifact={open}>{'[External](https://example.com/api/artifacts/file/download)'}</Markdown>);
  expect(screen.getByRole('link', { name: 'External' })).toHaveAttribute('target', '_blank');
  expect(open).not.toHaveBeenCalled();
});
