import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';

type PanelState = { width: number; collapsed: boolean };

function clamp(value: number, min: number, max: number) { return Math.min(max, Math.max(min, Math.round(value))); }

function stored(name: string, initialWidth: number, min: number, max: number, defaultCollapsed: boolean): PanelState {
  try {
    const value = JSON.parse(localStorage.getItem(`zorg-panel-${name}`) ?? 'null');
    return {
      width: typeof value?.width === 'number' && Number.isFinite(value.width) ? clamp(value.width, min, max) : initialWidth,
      collapsed: typeof value?.collapsed === 'boolean' ? value.collapsed : defaultCollapsed,
    };
  } catch { return { width: initialWidth, collapsed: defaultCollapsed }; }
}

/** Persisted width and collapse state for one resizable panel. Widths stay between `min` and `max`. */
export function usePanelSettings(name: string, initialWidth: number, min: number, max: number, defaultCollapsed = false) {
  const [settings, setSettings] = useState(() => stored(name, initialWidth, min, max, defaultCollapsed));
  const [resizing, setResizing] = useState(false);
  const latest = useRef(settings);
  latest.current = settings;
  function update(patch: Partial<PanelState>) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setSettings(next);
    try { localStorage.setItem(`zorg-panel-${name}`, JSON.stringify(next)); } catch { /* Storage is optional. */ }
  }
  return {
    ...settings, resizing, initialWidth, min, max,
    setWidth: (width: number) => update({ width: clamp(width, min, max) }),
    toggle: () => update({ collapsed: !latest.current.collapsed }),
    open: () => update({ collapsed: false }),
    collapse: () => update({ collapsed: true }),
    beginResize: () => setResizing(true),
    endResize: () => setResizing(false),
  };
}

/**
 * Drag handle for the border between a panel and the content. `side` is where the handle sits on the panel: `right`
 * for a left rail, `left` for a panel docked on the right. Dragging and the arrow keys stop at `min` and `max`;
 * hold Shift for larger keyboard steps, and double-click restores the starting width.
 */
export function PanelResizer({ label, side, width, initialWidth, min, max, onChange, onStart, onEnd }: {
  label: string; side: 'left' | 'right'; width: number; initialWidth: number; min: number; max: number;
  onChange: (width: number) => void; onStart: () => void; onEnd: () => void;
}) {
  const drag = useRef<{ pointerId: number | undefined; startX: number; startWidth: number } | null>(null);
  const direction = side === 'left' ? -1 : 1;
  function down(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button > 0) return;
    event.preventDefault();
    try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* Capture is optional. */ }
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: width };
    onStart();
  }
  function move(event: ReactPointerEvent<HTMLDivElement>) {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    onChange(active.startWidth + (event.clientX - active.startX) * direction);
  }
  function finish(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    drag.current = null;
    onEnd();
  }
  function key(event: ReactKeyboardEvent<HTMLDivElement>) {
    const step = (event.shiftKey ? 32 : 8) * direction;
    const next = event.key === 'ArrowLeft' ? width - step
      : event.key === 'ArrowRight' ? width + step
      : event.key === 'Home' ? min
      : event.key === 'End' ? max
      : null;
    if (next === null) return;
    event.preventDefault();
    onChange(next);
  }
  return <div className={`panel-resizer panel-resizer-${side}`} role="separator" aria-orientation="vertical" aria-label={`Resize ${label}`}
    aria-valuenow={width} aria-valuemin={min} aria-valuemax={max} aria-valuetext={`${width} pixels`} tabIndex={0}
    onPointerDown={down} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
    onKeyDown={key} onDoubleClick={() => onChange(initialWidth)} />;
}
