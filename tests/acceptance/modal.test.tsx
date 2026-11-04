// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Modal, useFocusScope } from '../../apps/web/src/Modal.tsx';

afterEach(() => cleanup());

describe('modal keyboard containment', () => {
  it('wraps Tab, Shift+Tab and outside focus; Escape and backdrop close intentionally', () => {
    const close = vi.fn();
    render(<><button>Outside</button><Modal title="Test dialog" onClose={close}><input aria-label="Field" /><button>Last</button><button disabled>Disabled</button><button hidden>Hidden</button><button style={{ display: 'none' }}>Invisible</button><span tabIndex={-1}>Not tabbable</span></Modal></>);
    const dialog = screen.getByRole('dialog');
    const first = screen.getByRole('button', { name: 'Close Test dialog' });
    const last = screen.getByRole('button', { name: 'Last' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: 'Tab' });
    fireEvent.focus(screen.getByRole('button', { name: 'Outside', hidden: true }));
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(close).toHaveBeenCalledTimes(1);
    fireEvent.click(dialog);
    expect(close).toHaveBeenCalledTimes(1);
    fireEvent.click(dialog.parentElement!);
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('keeps an empty busy dialog focused and does not allow closing during a mutation', () => {
    const close = vi.fn();
    render(<Modal title="Busy" onClose={close} busy><span>No controls</span></Modal>);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(dialog).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent.click(dialog.parentElement!);
    expect(close).not.toHaveBeenCalled();
  });

  it('restores prior inertness and focus to a connected trigger', () => {
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();
    const existing = document.createElement('section');
    existing.setAttribute('inert', '');
    document.body.append(existing);
    const view = render(<Modal title="Restore" onClose={() => {}}><button>Inside</button></Modal>);
    expect(trigger).toHaveAttribute('inert');
    view.unmount();
    expect(trigger).not.toHaveAttribute('inert');
    expect(existing).toHaveAttribute('inert');
    expect(trigger).toHaveFocus();
    trigger.remove(); existing.remove();
  });

  it('recovers after focused controls disappear and falls back to main when the trigger is gone', async () => {
    const main = document.createElement('main'); main.id = 'main'; main.tabIndex = -1; document.body.append(main);
    const trigger = document.createElement('button'); document.body.append(trigger); trigger.focus();
    const view = render(<Modal title="Dynamic" onClose={() => {}}><button>Remove me</button></Modal>);
    const remove = screen.getByRole('button', { name: 'Remove me' });
    remove.focus();
    await act(async () => { remove.remove(); });
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    trigger.remove();
    view.unmount();
    expect(main).toHaveFocus();
    main.remove();
  });

  it('leaves disabled focus scopes inertness-free', () => {
    function DisabledScope() { const ref = useFocusScope(false, () => {}); return <div ref={ref}><button>Normal</button></div>; }
    render(<DisabledScope />);
    expect(screen.getByRole('button', { name: 'Normal' }).closest('[inert]')).toBeNull();
  });
});
