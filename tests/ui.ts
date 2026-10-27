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
