import { Maximize2, Minus, Plus } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from './ui/Button';
import { CanvasGesture } from './ui/CanvasGesture';

type Point = [number, number];
const MAX_SCALE = 2.5;

/** Leave the tree in normal layout so its unscaled size and keyboard order stay available. */
export function OrganizationCanvas({ children }: { children: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null);
  const tree = useRef<HTMLUListElement>(null);
  const [gesture] = useState(() => new CanvasGesture());
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });

  function frame(mode: 'initial' | 'fit' | 'actual') {
    const stage = viewport.current!, chart = tree.current!;
    const width = stage.clientWidth, height = stage.clientHeight - 56;
    const fit = Math.min(1, (width - 24) / chart.offsetWidth, (height - 32) / chart.offsetHeight);
    // Open wide trees at a readable size. Explicit Fit always shows the entire hierarchy.
    const scale = !chart.offsetWidth || width <= 24 || height <= 32 || mode === 'actual' ? 1 : Math.max(mode === 'initial' ? 0.7 : 0, fit);
    setView({ x: (width - chart.offsetWidth * scale) / 2, y: Math.max(16, (height - chart.offsetHeight * scale) / 2), scale });
  }

  function navigate(factor: number, from?: Point, to = from) {
    const rect = viewport.current!.getBoundingClientRect();
    const px = from ? from[0] - rect.left : rect.width / 2;
    const py = from ? from[1] - rect.top : (rect.height - 56) / 2;
    setView(previous => {
      const scale = Math.min(MAX_SCALE, Math.max(Math.min(previous.scale, 0.1), previous.scale * factor));
      const ratio = scale / previous.scale;
      return {
        x: px + (previous.x - px) * ratio + (from && to ? to[0] - from[0] : 0),
        y: py + (previous.y - py) * ratio + (from && to ? to[1] - from[1] : 0),
        scale,
      };
    });
  }

  useLayoutEffect(() => {
    const stage = viewport.current!;
    const resize = () => frame('initial');
    resize();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(stage);
    observer?.observe(tree.current!);
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
      navigate(Math.exp(-Math.max(-0.45, Math.min(0.45, delta * (event.ctrlKey ? 0.01 : 0.002)))), [event.clientX, event.clientY]);
    };
    stage.addEventListener('wheel', wheel, { passive: false });
    return () => { observer?.disconnect(); stage.removeEventListener('wheel', wheel); };
  }, []);

  const { x, y, scale } = view;
  const grid = 22 * scale * 2 ** Math.max(0, Math.floor(Math.log2(1 / scale)));
  return <div className="org-chart">
    <div ref={viewport} className="org-canvas" role="region" aria-label="Organization canvas" tabIndex={0}
      style={{ backgroundPosition: `${x}px ${y}px`, backgroundSize: `${grid}px ${grid}px` }}
      onPointerDown={event => {
        if (event.button !== 0 || (event.target as Element).closest('button, [role="menu"]')) return;
        gesture.start(event.pointerId, event.clientX, event.clientY);
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        const motion = gesture.move(event.pointerId, event.clientX, event.clientY);
        if (motion) navigate(motion.scale, motion.from, motion.to);
      }}
      onPointerUp={event => gesture.end(event.pointerId)}
      onPointerCancel={event => gesture.end(event.pointerId)}
      onLostPointerCapture={event => gesture.end(event.pointerId)}
      onFocus={event => {
        const card = event.target.closest('.agent-card');
        if (!card || !event.target.matches(':focus-visible')) return;
        const bounds = event.currentTarget.getBoundingClientRect(), box = card.getBoundingClientRect();
        if (box.left < bounds.left || box.right > bounds.right || box.top < bounds.top || box.bottom > bounds.bottom - 56) {
          setView(v => ({ ...v, x: v.x + bounds.left + (bounds.width - box.width) / 2 - box.left,
            y: v.y + bounds.top + (bounds.height - 56 - box.height) / 2 - box.top }));
        }
      }}
      onKeyDown={event => {
        if (event.currentTarget !== event.target) return;
        const moves: Record<string, Point> = { ArrowLeft: [48, 0], ArrowRight: [-48, 0], ArrowUp: [0, 48], ArrowDown: [0, -48] };
        if (moves[event.key]) navigate(1, [0, 0], moves[event.key]);
        else if (event.key === '+' || event.key === '=') navigate(1.25);
        else if (event.key === '-') navigate(0.8);
        else if (event.key === 'Home') frame('fit');
        else return;
        event.preventDefault();
      }}>
      <ul ref={tree} className="org-level" aria-label="Organization chart"
        style={{ transform: `translate(${x}px, ${y}px) scale(${scale})` }}>{children}</ul>
    </div>
    <div className="org-tools" role="group" aria-label="Chart controls">
      <Button variant="ghost" icon={Minus} iconOnly aria-label="Zoom out" disabled={scale <= 0.1} onClick={() => navigate(0.8)} />
      <Button variant="ghost" aria-label="Actual size" title="Actual size" onClick={() => frame('actual')}>{Math.round(scale * 100)}%</Button>
      <Button variant="ghost" icon={Plus} iconOnly aria-label="Zoom in" disabled={scale >= MAX_SCALE} onClick={() => navigate(1.25)} />
      <Button variant="ghost" icon={Maximize2} iconOnly aria-label="Fit the chart" title="Fit the chart" onClick={() => frame('fit')} />
    </div>
  </div>;
}
