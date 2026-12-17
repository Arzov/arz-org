/** Walking paths on the office floor grid. */
import { type Layout, walkable } from './layout';

type Tile = [number, number];

/** A seat is the only blocked tile an agent can occupy. Don't climb over its back or arms. */
function approach(layout: Layout, [x, y]: Tile): Tile | undefined {
  const seat = layout.idle.find(place => place.sit && place.at[0] === x && place.at[1] === y);
  if (seat) return [x + Math.round(Math.sin(seat.face)), y + Math.round(Math.cos(seat.face))];
}

export function officePath(layout: Layout, from: Tile, to: Tile) {
  if (from[0] === to[0] && from[1] === to[1]) return [];
  const exit = approach(layout, from), entry = approach(layout, to);
  const path = findPath(layout.cols, layout.rows, (x, y) => walkable(layout, x, y), exit ?? from, entry ?? to);
  if (path && exit) path.unshift(exit);
  if (path && entry) path.push(to);
  return path;
}

/**
 * Grid A*: eight directions, never cutting a blocked corner. Returns the tiles to walk (without the start), or null when the
 * goal cannot be reached. The goal itself may be blocked (a seat at a desk is reached from beside it).
 */
export function findPath(cols: number, rows: number, walkable: (x: number, y: number) => boolean, from: [number, number], to: [number, number]): [number, number][] | null {
  const [sx, sy] = from, [tx, ty] = to;
  if (sx === tx && sy === ty) return [];
  const size = cols * rows;
  const cost = new Float64Array(size).fill(Infinity);
  const came = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const index = (x: number, y: number) => y * cols + x;
  const guess = (x: number, y: number) => { const dx = Math.abs(x - tx), dy = Math.abs(y - ty); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const start = index(sx, sy);
  cost[start] = 0;
  const open: [number, number][] = [[guess(sx, sy), start]];
  const moves = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]] as const;
  while (open.length) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (open[i]![0] < open[best]![0]) best = i;
    const current = open[best]![1];
    open[best] = open[open.length - 1]!; open.pop();
    if (closed[current]) continue;
    closed[current] = 1;
    const cx = current % cols, cy = Math.floor(current / cols);
    if (cx === tx && cy === ty) {
      const path: [number, number][] = [];
      for (let at = current; at !== start; at = came[at]!) path.push([at % cols, Math.floor(at / cols)]);
      return path.reverse();
    }
    for (const [dx, dy, step] of moves) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const goal = nx === tx && ny === ty;
      if (!goal && !walkable(nx, ny)) continue;
      if (step > 1 && (!walkable(cx + dx, cy) || !walkable(cx, cy + dy))) continue;
      const next = index(nx, ny), total = cost[current]! + step;
      if (total < cost[next]!) { cost[next] = total; came[next] = current; open.push([total + guess(nx, ny), next]); }
    }
  }
  return null;
}
