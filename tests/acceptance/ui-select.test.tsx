// @vitest-environment jsdom
import React, { useState } from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { Select } from '../../apps/web/src/ui/Select.tsx';
import { choose, optionsOf } from '../ui.ts';

afterEach(cleanup);
function Harness() {
  const [value, setValue] = useState('');
  return <><label htmlFor="effort">Effort</label>
    <Select id="effort" value={value} onChange={setValue} options={[{ value: '', label: 'Default' }, { value: 'high', label: 'High' }, { value: 'max', label: 'Max', disabled: true }]} />
    <output>{value || 'none'}</output></>;
}

describe('themed select', () => {
  it('is labelled, lists options, marks disabled ones, and maps the empty choice', async () => {
    render(<Harness />);
    expect(screen.getByLabelText('Effort')).toHaveTextContent('Default');
    expect(await optionsOf(userEvent, 'Effort')).toEqual({ labels: ['Default', 'High', 'Max'], disabled: ['Max'] });
    await choose(userEvent, 'Effort', 'High');
    expect(screen.getByText('high')).toBeInTheDocument();
    expect(screen.getByLabelText('Effort')).toHaveTextContent('High');
    await choose(userEvent, 'Effort', 'Default');
    expect(screen.getByText('none')).toBeInTheDocument();
  });
});
