import { screen, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';

type User = ReturnType<typeof userEvent.setup> | typeof userEvent;

/** Opens the select labelled `label` and picks the option named `option`. */
export async function choose(user: User, label: string | HTMLElement, option: string | RegExp) {
  const trigger = typeof label === 'string' ? screen.getByLabelText(label) : label;
  await user.click(trigger);
  await user.click(await screen.findByRole('option', { name: option }));
}

/** Option labels of the select labelled `label`; the list is closed again afterwards. */
export async function optionsOf(user: User, label: string | HTMLElement) {
  const trigger = typeof label === 'string' ? screen.getByLabelText(label) : label;
  await user.click(trigger);
  const listbox = await screen.findByRole('listbox');
  const labels = within(listbox).getAllByRole('option').map(option => option.textContent ?? '');
  const disabled = within(listbox).getAllByRole('option').filter(option => option.getAttribute('aria-disabled') === 'true' || option.hasAttribute('data-disabled')).map(option => option.textContent ?? '');
  await user.keyboard('{Escape}');
  return { labels, disabled };
}

export const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

/** Parsed bodies of the requests sent to `path` with `method` (bodiless requests appear as `undefined`). */
export function sent(fetchMock: { mock: { calls: unknown[][] } }, path: string, method = 'POST') {
  return fetchMock.mock.calls
    .filter(([url, init]) => url === path && ((init as RequestInit | undefined)?.method ?? 'GET') === method)
    .map(([, init]) => (init as RequestInit).body ? JSON.parse(String((init as RequestInit).body)) : undefined);
}
