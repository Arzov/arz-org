type Point = [number, number];

/** The same drag can gain and lose fingers. Once it becomes a pinch it can never be a tap. */
export class CanvasGesture {
  private points = new Map<number, Point>();
  private tap = false;

  start(id: number, x: number, y: number) {
    this.tap = this.points.size === 0;
    this.points.set(id, [x, y]);
  }

  private measure() {
    const [a, b = a] = this.points.values();
    const center: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return { center, span: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) };
  }

  move(id: number, x: number, y: number) {
    const previous = this.points.get(id);
    if (!previous || (this.tap && Math.hypot(x - previous[0], y - previous[1]) <= 4)) return;
    this.tap = false;
    const before = this.measure();
    this.points.set(id, [x, y]);
    const after = this.measure();
    return { from: before.center, to: after.center, scale: after.span / before.span };
  }

  end(id: number) {
    return this.points.delete(id) && this.tap;
  }
}
