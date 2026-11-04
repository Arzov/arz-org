// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Plus } from 'lucide-react';
import { afterEach, describe, expect, it } from 'vitest';
import { Badge } from '../../apps/web/src/ui/Badge.tsx';
import { Button } from '../../apps/web/src/ui/Button.tsx';
import { Notice } from '../../apps/web/src/ui/Notice.tsx';

afterEach(cleanup);

describe('design-system primitives', () => {
  it('maps button variants and icon-only buttons to the documented classes', () => {
    render(<>
      <Button>Secondary</Button>
      <Button variant="primary" icon={Plus}>Primary</Button>
      <Button variant="ghost" icon={Plus} iconOnly aria-label="Add" className="small" />
      <Button variant="danger" type="submit">Delete</Button>
    </>);
    expect(screen.getByRole('button', { name: 'Secondary' })).not.toHaveAttribute('class');
    expect(screen.getByRole('button', { name: 'Secondary' })).toHaveAttribute('type', 'button');
    expect(screen.getByRole('button', { name: 'Primary' })).toHaveClass('primary');
    expect(screen.getByRole('button', { name: 'Add' })).toHaveClass('ghost', 'icon-button', 'small');
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveAttribute('type', 'submit');
  });

  it('gives badges a tone class and announces notices by severity', () => {
    render(<>
      <Badge>Neutral</Badge><Badge tone="success" role="status">Connected</Badge>
      <Notice>Info</Notice><Notice tone="warning">Careful</Notice><Notice tone="success">Saved</Notice><Notice tone="error">Failed</Notice>
    </>);
    expect(screen.getByText('Neutral')).toHaveClass('badge');
    expect(screen.getByText('Neutral')).not.toHaveClass('is-neutral');
    expect(screen.getByText('Connected')).toHaveClass('is-success');
    expect(screen.getByText('Careful').closest('.notice')).toHaveClass('is-warning');
    expect(screen.getByText('Info').closest('[role="status"]')).toHaveClass('notice');
    expect(screen.getByRole('alert')).toHaveTextContent('Failed');
  });
});
