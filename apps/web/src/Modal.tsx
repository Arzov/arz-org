import { useEffect, useRef, type ReactNode } from 'react';

const scopes: HTMLElement[] = [];
const inertStates = new WeakMap<HTMLElement, { count: number; original: string | null }>();

function isolateBackground(root: HTMLElement) {
  const isolated: HTMLElement[] = [];
  let branch: HTMLElement | null = root;
  while (branch?.parentElement) {
    const parent: HTMLElement = branch.parentElement;
    for (const sibling of parent.children) {
      if (!(sibling instanceof HTMLElement) || sibling === branch || sibling.hasAttribute('data-focus-dismiss')) continue;
      const state = inertStates.get(sibling) ?? { count: 0, original: sibling.getAttribute('inert') };
      state.count += 1;
      inertStates.set(sibling, state);
      sibling.setAttribute('inert', '');
      isolated.push(sibling);
    }
    if (parent === document.body) break;
    branch = parent;
  }
  return () => {
    for (const element of isolated) {
      const state = inertStates.get(element)!;
      state.count -= 1;
      if (state.count) continue;
      if (state.original === null) element.removeAttribute('inert');
      else element.setAttribute('inert', state.original);
      inertStates.delete(element);
    }
  };
}

function available(element: HTMLElement) {
  if (element.matches(':disabled') || element.closest('[inert], [hidden]')) return false;
  let ancestor: HTMLElement | null = element;
  while (ancestor) {
    const style = window.getComputedStyle(ancestor);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    ancestor = ancestor.parentElement;
  }
  return true;
}

export function useFocusScope(enabled: boolean, onClose: () => void, busy = false) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  const pending = useRef(busy);
  close.current = onClose;
  pending.current = busy;

  useEffect(() => {
    if (!enabled) return;
    const previous = document.activeElement;
    const root = panel.current!;
    scopes.push(root);
    const restoreBackground = isolateBackground(root);
    const topmost = () => scopes[scopes.length - 1] === root;
    const focusable = () => Array.from(root.querySelectorAll<HTMLElement>('button, input:not([type="hidden"]), select, textarea, [href], [tabindex], [contenteditable="true"]'))
      .filter(element => element.tabIndex >= 0 && available(element));
    function recoverFocus() {
      if (!topmost()) return;
      const current = document.activeElement;
      if (current instanceof HTMLElement && root.contains(current) && available(current)) return;
      (focusable()[0] ?? root).focus();
    }
    function keydown(event: KeyboardEvent) {
      if (!topmost()) return;
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopPropagation();
        if (!pending.current) close.current();
      }
      if (event.key !== 'Tab') return;
      const items = focusable();
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      if (!first) { event.preventDefault(); root.focus(); }
      else if (!(current instanceof HTMLElement) || !items.includes(current)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
      else if (event.shiftKey && current === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && current === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', keydown, true);
    document.addEventListener('focusin', recoverFocus, true);
    const observer = new MutationObserver(recoverFocus);
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'inert', 'tabindex', 'class', 'style'] });
    recoverFocus();
    return () => {
      observer.disconnect();
      document.removeEventListener('keydown', keydown, true);
      document.removeEventListener('focusin', recoverFocus, true);
      scopes.splice(scopes.indexOf(root), 1);
      restoreBackground();
      if (previous instanceof HTMLElement && previous.isConnected && available(previous)) previous.focus();
      else document.getElementById('main')?.focus();
    };
  }, [enabled]);

  return panel;
}

export function Modal({ title, onClose, children, detail = false, busy = false }: {
  title: string; onClose: () => void; children: ReactNode; detail?: boolean; busy?: boolean;
}) {
  const panel = useFocusScope(true, onClose, busy);

  return <div className={`modal-backdrop${detail ? ' detail-backdrop' : ''}`} onClick={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <div ref={panel} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className={`modal${detail ? ' detail-panel' : ''}`}>
      <div className="modal-heading"><h2>{title}</h2><button type="button" aria-label={`Close ${title}`} disabled={busy} onClick={onClose}>×</button></div>
      {children}
    </div>
  </div>;
}
