/**
 * All the office art, drawn in code on a low-resolution buffer: flat shaded isometric boxes and small pixel agents.
 * Polygons are filled span by span (no anti-aliasing), so every edge stays a crisp pixel when the buffer is scaled up.
 */
import { toScreen, type Point } from './iso';
import type { OfficeObject } from './layout';
import { css, lightness, mix, shade, type Palette, type RGB } from './palette';

type Ctx = CanvasRenderingContext2D;

export function fillPoly(ctx: Ctx, points: Point[], color: RGB) {
  ctx.fillStyle = css(color);
  const ys = points.map(point => point.y);
  const top = Math.floor(Math.min(...ys)), bottom = Math.ceil(Math.max(...ys));
  for (let y = top; y < bottom; y++) {
    const at = y + 0.5, xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i]!, b = points[(i + 1) % points.length]!;
      if ((a.y <= at && b.y > at) || (b.y <= at && a.y > at)) xs.push(a.x + (at - a.y) / (b.y - a.y) * (b.x - a.x));
    }
    xs.sort((left, right) => left - right);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const from = Math.round(xs[i]!), to = Math.round(xs[i + 1]!);
      if (to > from) ctx.fillRect(from, y, to - from, 1);
    }
  }
}

const lift = (point: Point, h: number): Point => ({ x: point.x, y: point.y - h });

/** A box on the floor covering tiles [x, x+w) × [y, y+d), `h` pixels tall, raised `base` pixels; only the visible faces are drawn. */
export function box(ctx: Ctx, origin: Point, x: number, y: number, w: number, d: number, h: number, color: RGB, base = 0, faces = { top: 1.08, left: 0.86, right: 0.72 }) {
  const n = toScreen(x, y, origin), e = toScreen(x + w, y, origin), s = toScreen(x + w, y + d, origin), wv = toScreen(x, y + d, origin);
  const [N, E, S, W] = [n, e, s, wv].map(point => lift(point, base));
  if (h > 0) {
    fillPoly(ctx, [W!, S!, lift(S!, h), lift(W!, h)], shade(color, faces.left));
    fillPoly(ctx, [S!, E!, lift(E!, h), lift(S!, h)], shade(color, faces.right));
  }
  fillPoly(ctx, [lift(N!, h), lift(E!, h), lift(S!, h), lift(W!, h)], shade(color, faces.top));
}

/** The floor, checkered per tile, and the two back walls with windows and the approvals board's wall. */
export function room(ctx: Ctx, origin: Point, cols: number, rows: number, palette: Palette, wallHeight: number) {
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const n = toScreen(x, y, origin), e = toScreen(x + 1, y, origin), s = toScreen(x + 1, y + 1, origin), w = toScreen(x, y + 1, origin);
    fillPoly(ctx, [n, e, s, w], (x + y) % 2 ? palette['floor-alt'] : palette.floor);
  }
  // Floor edge, so the room reads as a block in the backdrop.
  const dark = lightness(palette.backdrop) < 0.5;
  const edge = 4;
  const sw = toScreen(0, rows, origin), se = toScreen(cols, rows, origin), ne = toScreen(cols, 0, origin);
  fillPoly(ctx, [sw, se, { x: se.x, y: se.y + edge }, { x: sw.x, y: sw.y + edge }], shade(palette.trim, dark ? 1.1 : 0.92));
  fillPoly(ctx, [se, ne, { x: ne.x, y: ne.y + edge }, { x: se.x, y: se.y + edge }], shade(palette.trim, dark ? 0.9 : 0.8));
  // Back walls: the one along y = 0 faces the viewer's lower left, the one along x = 0 the lower right.
  const o = toScreen(0, 0, origin), xEnd = toScreen(cols, 0, origin), yEnd = toScreen(0, rows, origin);
  fillPoly(ctx, [o, xEnd, lift(xEnd, wallHeight), lift(o, wallHeight)], shade(palette.wall, 0.96));
  fillPoly(ctx, [yEnd, o, lift(o, wallHeight), lift(yEnd, wallHeight)], shade(palette.wall, 1.04));
  fillPoly(ctx, [lift(o, wallHeight), lift(xEnd, wallHeight), lift(xEnd, wallHeight + 3), lift(o, wallHeight + 3)], palette.trim);
  fillPoly(ctx, [lift(yEnd, wallHeight), lift(o, wallHeight), lift(o, wallHeight + 3), lift(yEnd, wallHeight + 3)], shade(palette.trim, 1.05));
  // Skirting.
  fillPoly(ctx, [o, xEnd, lift(xEnd, 2), lift(o, 2)], palette.trim);
  fillPoly(ctx, [yEnd, o, lift(o, 2), lift(yEnd, 2)], palette.trim);
  // Windows on the back wall, leaving room for the board at its right end.
  for (let x = 1; x + 2 <= cols - 6; x += 4) wallPanel(ctx, origin, 'x', x, 2, 12, wallHeight - 10, palette.window, palette.trim, true);
  for (let y = 2; y + 2 <= rows - 5; y += 4) wallPanel(ctx, origin, 'y', y, 2, 12, wallHeight - 10, palette.window, palette.trim, true);
}

/** A flat rectangle on a back wall: a window (with mullions) or a board. `along` names the wall: 'x' is y = 0, 'y' is x = 0. */
export function wallPanel(ctx: Ctx, origin: Point, along: 'x' | 'y', from: number, length: number, bottom: number, top: number, fill: RGB, frame: RGB, window = false) {
  const a = along === 'x' ? toScreen(from, 0, origin) : toScreen(0, from + length, origin);
  const b = along === 'x' ? toScreen(from + length, 0, origin) : toScreen(0, from, origin);
  fillPoly(ctx, [lift(a, bottom - 1), lift(b, bottom - 1), lift(b, top + 1), lift(a, top + 1)], frame);
  fillPoly(ctx, [lift(a, bottom), lift(b, bottom), lift(b, top), lift(a, top)], fill);
  if (window) {
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    fillPoly(ctx, [lift(mid, bottom), { x: mid.x + 1, y: mid.y - bottom }, { x: mid.x + 1, y: mid.y - top }, lift(mid, top)], frame);
    // A soft reflection streak.
    const q = { x: a.x + (b.x - a.x) * 0.25, y: a.y + (b.y - a.y) * 0.25 };
    fillPoly(ctx, [lift(q, bottom + 3), { x: q.x + 2, y: q.y - bottom - 3 - (along === 'x' ? 1 : -1) }, { x: q.x + 2, y: q.y - top + 6 }, lift(q, top - 6)], shade(fill, 1.25));
  }
}

/** One piece of furniture. `glow` lights a desk's monitor (its owner is working); `color` tints a desk (its owner's color). */
export function furniture(ctx: Ctx, origin: Point, object: OfficeObject, palette: Palette, options: { color?: RGB; glow?: boolean; blink?: boolean; notes?: RGB[] } = {}) {
  const { x, y, w, d } = object;
  switch (object.kind) {
    case 'desk': {
      // Top and a front strip in the owner's color, a monitor facing the seat, a mug and papers on the other half, and a chair.
      box(ctx, origin, x, y + 0.15, w, d - 0.3, 9, palette.desk);
      box(ctx, origin, x + 0.1, y + 0.2, w - 0.2, 0.12, 9, options.color ? mix(palette.desk, options.color, 0.55) : palette.trim, 0);
      const screen = options.glow ? (options.blink ? shade(palette.glow, 1.15) : palette.glow) : palette.screen;
      box(ctx, origin, x + 0.08, y + 0.3, 0.84, 0.12, 10, palette.ink, 10);
      box(ctx, origin, x + 0.11, y + 0.42, 0.78, 0.04, 8, screen, 11, { top: 1, left: 1, right: 0.8 });
      box(ctx, origin, x + 1.25, y + 0.35, 0.45, 0.3, 1, palette.face, 9);
      box(ctx, origin, x + 1.7, y + 0.45, 0.15, 0.15, 3, options.color ?? palette.trim, 9);
      box(ctx, origin, x + 0.2, y + 1.2, 0.6, 0.6, 4, shade(palette.trim, 0.85), 2);
      box(ctx, origin, x + 0.2, y + 1.7, 0.6, 0.1, 7, shade(palette.trim, 0.8), 6);
      break;
    }
    case 'coffee':
      box(ctx, origin, x + 0.1, y + 0.1, w - 0.2, d - 0.2, 14, palette.wood);
      box(ctx, origin, x + 0.25, y + 0.3, 0.5, 0.5, 9, palette.ink, 14);
      box(ctx, origin, x + 0.3, y + 1.2, 0.35, 0.35, 3, palette.face, 14);
      box(ctx, origin, x + 0.62, y + 0.45, 0.12, 0.12, 2, options.blink ? palette.alert : shade(palette.alert, 0.6), 21);
      break;
    case 'sofa':
      box(ctx, origin, x, y + 0.15, w, d - 0.15, 6, palette.fabric);
      box(ctx, origin, x, y + 0.65, w, 0.35, 13, shade(palette.fabric, 0.92));
      box(ctx, origin, x, y + 0.15, 0.3, d - 0.15, 10, shade(palette.fabric, 0.95));
      box(ctx, origin, x + w - 0.3, y + 0.15, 0.3, d - 0.15, 10, shade(palette.fabric, 0.95));
      break;
    case 'table':
      box(ctx, origin, x + 0.15, y + 0.15, 0.7, 0.7, 7, palette.wood);
      box(ctx, origin, x + 0.4, y + 0.35, 0.2, 0.2, 3, palette.face, 7);
      break;
    case 'shelf': {
      box(ctx, origin, x, y, 0.45, d, 26, palette.wood);
      const books = [palette.agents[0]!, palette.agents[1]!, palette.agents[2]!, palette.agents[3]!];
      for (let level = 0; level < 3; level++) for (let i = 0; i < 4; i++) box(ctx, origin, x + 0.42, y + 0.15 + i * 0.45, 0.06, 0.3, 5, books[(i + level) % 4]!, 3 + level * 8);
      break;
    }
    case 'plant': {
      box(ctx, origin, x + 0.3, y + 0.3, 0.4, 0.4, 6, palette.trim);
      const c = toScreen(x + 0.5, y + 0.5, origin);
      const leaves = [[0, -14, 5], [-4, -10, 4], [4, -11, 4], [-2, -18, 3], [3, -17, 3]] as const;
      for (const [dx, dy, r] of leaves) blob(ctx, c.x + dx, c.y + dy, r, palette.plant);
      blob(ctx, c.x - 1, c.y - 15, 2, shade(palette.plant, 1.2));
      break;
    }
    case 'board': {
      // A kanban-like board on the back wall: columns of notes, a red one when something waits for approval.
      wallPanel(ctx, origin, 'x', x + 0.1, w - 0.2, 8, 30, palette.desk, palette.trim);
      const notes = options.notes ?? [];
      for (let column = 0; column < 3; column++) for (let row = 0; row < 3; row++) {
        const note = notes[column * 3 + row];
        if (!note) continue;
        const left = toScreen(x + 0.3 + column * 0.9, 0, origin);
        ctx.fillStyle = css(note);
        ctx.fillRect(Math.round(left.x), Math.round(left.y - 26 + row * 6), 6, 4);
      }
      break;
    }
  }
}

function blob(ctx: Ctx, cx: number, cy: number, r: number, color: RGB) {
  ctx.fillStyle = css(color);
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.round(Math.sqrt(r * r - dy * dy) * 1.2);
    ctx.fillRect(Math.round(cx - half), Math.round(cy + dy), half * 2, 1);
  }
}

/**
 * A small agent: a rounded body in its color with a screen-like face. Facing the viewer shows the face; walking away shows
 * the back with its antenna light. Feet at (x, y).
 */
export function agent(ctx: Ctx, x: number, y: number, color: RGB, palette: Palette, pose: { front: boolean; flip: boolean; sit: boolean; step: number; hand: boolean; bob: number; selected: boolean }) {
  const X = Math.round(x), Y = Math.round(y - (pose.sit ? 3 : 0) - pose.bob);
  const body = color, dark = shade(color, 0.72), light = shade(color, 1.18), ink = palette.ink, face = palette.face;
  const px = (dx: number, dy: number, w: number, h: number, c: RGB) => { ctx.fillStyle = css(c); ctx.fillRect(X + (pose.flip ? -dx - w : dx), Y + dy, w, h); };
  // Shadow on the floor.
  ctx.fillStyle = css(palette.ink, 0.18);
  ctx.fillRect(Math.round(x) - 5, Math.round(y) - 1, 10, 2);
  if (pose.selected) { ctx.fillStyle = css(palette.glow, 0.5); ctx.fillRect(Math.round(x) - 7, Math.round(y) - 1, 14, 2); }
  // Legs (hidden when sitting), stepping while walking.
  if (!pose.sit) {
    const a = pose.step % 2 ? 1 : 0;
    px(-3, -4 + a, 2, 4 - a, dark); px(1, -4 + (1 - a), 2, 3 + a, dark);
    px(-3, -1, 2, 1, ink); px(1, -1, 2, 1, ink);
  }
  // Body.
  px(-4, -11, 8, 7, body); px(-3, -12, 6, 1, body); px(-4, -5, 8, 1, dark);
  px(-4, -11, 1, 6, light);
  // Arms: a raised hand, or by the sides.
  if (pose.hand) { px(4, -18, 2, 8, body); px(4, -19, 2, 1, light); } else px(4, -10, 1, 4, dark);
  px(-5, -10, 1, 4, dark);
  // Head.
  px(-4, -19, 8, 7, body); px(-3, -20, 6, 1, body); px(-4, -19, 1, 6, light);
  if (pose.front) {
    px(-3, -18, 6, 4, face);
    px(-2, -17, 1, 2, ink); px(1, -17, 1, 2, ink);
  } else px(-3, -18, 6, 1, dark);
  // Antenna with a light in the agent's color.
  px(0, -23, 1, 3, dark); px(-1, -24, 2, 1, light);
}

/** Effects over an agent's head. `t` is seconds, for blinking and spinning. */
export function effect(ctx: Ctx, x: number, y: number, kind: 'type' | 'hand' | 'sweat', palette: Palette, t: number, still: boolean) {
  const X = Math.round(x), Y = Math.round(y) - 30;
  if (kind === 'type') {
    // Three dots, typing.
    for (let i = 0; i < 3; i++) {
      const on = still || Math.floor(t * 3) % 3 >= i;
      ctx.fillStyle = css(on ? palette.glow : shade(palette.glow, 0.6), on ? 1 : 0.5);
      ctx.fillRect(X - 4 + i * 3, Y + 2, 2, 2);
    }
  } else if (kind === 'hand') {
    const bob = still ? 0 : Math.round(Math.sin(t * 5) * 1.5);
    ctx.fillStyle = css(palette.alert);
    ctx.fillRect(X - 1, Y - 4 + bob, 3, 6); ctx.fillRect(X - 1, Y + 4 + bob, 3, 2);
  } else {
    // A sweat drop and a spinning swirl.
    ctx.fillStyle = css(palette.glow);
    ctx.fillRect(X + 5, Y + 6, 2, 3); ctx.fillRect(X + 6, Y + 5, 1, 1);
    const turn = still ? 0 : t * 4;
    ctx.fillStyle = css(palette.warn);
    for (let i = 0; i < 4; i++) {
      const angle = turn + i * Math.PI / 2;
      ctx.fillRect(Math.round(X + Math.cos(angle) * 4), Math.round(Y + Math.sin(angle) * 2), 2, 2);
    }
  }
}

