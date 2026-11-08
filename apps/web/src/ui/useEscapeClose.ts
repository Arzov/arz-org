import { useEffect, type RefObject } from 'react';

/**
 * Escape closes a panel that sits beside the conversation, but only when the person is not busy elsewhere:
 * focus on the page itself or inside the panel. In the composer or an open picker, Escape keeps its own meaning.
 */
export function useEscapeClose(panel: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const active = document.activeElement;
      if (active && active !== document.body && !panel.current?.contains(active)) return;
      close();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [panel, close]);
}
