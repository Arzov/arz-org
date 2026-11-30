// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { SearchSelect } from '../../apps/web/src/ui/SearchSelect.tsx';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const options = Array.from({ length: 20 }, (_, index) => ({ value: `model-${index}`, label: `Model ${index}`, group: 'Provider' }));

it('opens at the top of the list without scrolling to the selected model', async () => {
  const scrollIntoView = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: scrollIntoView, configurable: true, writable: true });
  render(<SearchSelect id="model" value="model-15" onChange={vi.fn()} options={options} ariaLabel="Model" />);
  await userEvent.click(screen.getByRole('button', { name: 'Model' }));
  expect(await screen.findByRole('combobox')).toBeInTheDocument();
  expect(scrollIntoView).not.toHaveBeenCalled();
  // Typing filters from the top of the results, without jumping to the previous selection.
  await userEvent.type(screen.getByRole('combobox'), 'Model 1');
  expect(scrollIntoView).not.toHaveBeenCalled();
  expect(screen.getAllByRole('option').length).toBeGreaterThan(0);
});

it('scrolls only when the keyboard moves the active option', async () => {
  const scrollIntoView = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: scrollIntoView, configurable: true, writable: true });
  render(<SearchSelect id="model" value="model-15" onChange={vi.fn()} options={options} ariaLabel="Model" />);
  await userEvent.click(screen.getByRole('button', { name: 'Model' }));
  const input = await screen.findByRole('combobox');
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
});

it('keeps what is typed when the parent re-renders with a new options list', async () => {
  const { rerender } = render(<SearchSelect id="model" value="model-15" onChange={vi.fn()} options={options} ariaLabel="Model" />);
  await userEvent.click(screen.getByRole('button', { name: 'Model' }));
  await userEvent.type(await screen.findByRole('combobox'), 'Model 7');
  // A chat refresh rebuilds the same options as a new array, and may move the selection.
  rerender(<SearchSelect id="model" value="model-3" onChange={vi.fn()} options={options.map(option => ({ ...option }))} ariaLabel="Model" />);
  expect(screen.getByRole('combobox')).toHaveValue('Model 7');
  expect(screen.getAllByRole('option')).toHaveLength(1);
  expect(screen.getByRole('option')).toHaveTextContent('Model 7');
});
