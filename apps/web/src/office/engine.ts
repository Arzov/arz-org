/**
 * The office engine: renders the floor plan into a small pixel buffer, scales it by a whole number so pixels stay crisp, and moves
 * each agent along A* paths toward the place its state calls for. Labels are drawn at full resolution on top.
 */
import { agent as drawAgent, effect as drawEffect, furniture, room } from './art';
import { intentFor, type Effect, type OfficeAgent, type OfficeState, type Pose } from './behavior';
import { findPath, toScreen, type Point } from './iso';
import { walkable, type Layout } from './layout';
import { css, shade, type Palette, type RGB } from './palette';

export interface SceneAgent { key: string; name: string; color: RGB }
interface Character {
  key: string; name: string; color: RGB;
  x: number; y: number; path: [number, number][];
  face: [number, number]; pose: Pose; effect: Effect; state: OfficeState;
  /** Idle wandering: the spot it is at or heading to, and when it moves on. */
  spot: number | null; until: number;
  cheered: boolean; cheerUntil: number;
}
interface Particle { x: number; y: number; vx: number; vy: number; age: number; life: number; color: RGB }

const WALL = 46;
const SPEED = 2.4; // tiles per second
const MARGIN = 12;

export class OfficeEngine {
  private ctx: CanvasRenderingContext2D | null;
  private buffer: HTMLCanvasElement;
  private bctx: CanvasRenderingContext2D | null;
  private layout: Layout | null = null;
  private palette: Palette;
  private characters = new Map<string, Character>();
  private states = new Map<string, OfficeAgent>();
  private particles: Particle[] = [];
  private origin: Point = { x: 0, y: 0 };
  private world = { width: 1, height: 1 };
  private scale = 2;
  private pan = { x: 0, y: 0 };
  private frame = 0;
  private last = 0;
  private time = 0;
  private selected: string | null = null;
  private hovered: string | null = null;
  private drag: { x: number; y: number; panX: number; panY: number; moved: boolean } | null = null;
  private hits: { key: string; left: number; top: number; right: number; bottom: number; depth: number }[] = [];
  private listeners: (() => void)[] = [];
  /** The first states place everyone at once, so the office opens already showing what is going on; later changes walk. */
  private settled = false;

  constructor(private canvas: HTMLCanvasElement, palette: Palette, private options: { onSelect: (key: string | null) => void; reducedMotion: () => boolean }) {
    this.ctx = canvas.getContext('2d');
    this.buffer = document.createElement('canvas');
    this.bctx = this.buffer.getContext('2d');
    this.palette = palette;
    this.bind();
  }

  /** Whether the environment can draw at all (it cannot without a 2D canvas, for example in tests). */
  get drawable() { return !!this.ctx && !!this.bctx; }

  setScene(layout: Layout, agents: SceneAgent[]) {
    this.layout = layout;
    // The world's pixel size: the room diamond plus the walls above it.
    const left = toScreen(0, layout.rows, { x: 0, y: 0 }).x, right = toScreen(layout.cols, 0, { x: 0, y: 0 }).x;
    const bottom = toScreen(layout.cols, layout.rows, { x: 0, y: 0 }).y;
    this.origin = { x: -left + MARGIN, y: WALL + MARGIN + 6 };
    this.world = { width: right - left + MARGIN * 2, height: bottom + WALL + MARGIN * 2 + 10 };
    const keep = new Set(agents.map(entry => entry.key));
    for (const key of [...this.characters.keys()]) if (!keep.has(key)) this.characters.delete(key);
    for (const entry of agents) {
      const existing = this.characters.get(entry.key);
      const seat = layout.desks.get(entry.key)?.seat ?? [1, 1];
      if (existing) { Object.assign(existing, { name: entry.name, color: entry.color }); if (!walkable(layout, Math.round(existing.x), Math.round(existing.y))) Object.assign(existing, { x: seat[0], y: seat[1], path: [] }); continue; }
      this.characters.set(entry.key, { key: entry.key, name: entry.name, color: entry.color, x: seat[0], y: seat[1], path: [], face: [0, -1], pose: 'sit', effect: null, state: 'idle', spot: null, until: 0, cheered: false, cheerUntil: 0 });
    }
    this.fit();
    if (this.settled) this.replan(true);
  }

  setPalette(palette: Palette) { this.palette = palette; }

  setStates(agents: OfficeAgent[]) {
    const first = !this.settled;
    this.settled = true;
    for (const entry of agents) {
      this.states.set(entry.key, entry);
      const character = this.characters.get(entry.key);
      if (!character || (!first && character.state === entry.state)) continue;
      if (entry.state === 'done' && character.state !== 'done') character.cheered = first;
      character.state = entry.state;
      this.plan(character, first, this.queue(entry.key));
    }
  }

  private queue(key: string) { return [...this.states.values()].filter(entry => entry.state === 'waiting').map(entry => entry.key).indexOf(key); }
  private replan(instant: boolean) { for (const character of this.characters.values()) this.plan(character, instant, this.queue(character.key)); }

  select(key: string | null) { this.selected = key; }

  /** Picks the largest whole scale at which the whole office fits, and centers it. */
  fit() {
    const width = this.canvas.clientWidth || 640, height = this.canvas.clientHeight || 420;
    const ratio = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(width * ratio); this.canvas.height = Math.round(height * ratio);
    this.scale = Math.max(1, Math.floor(Math.min(this.canvas.width / this.world.width, this.canvas.height / this.world.height)));
    this.pan = { x: Math.round((this.canvas.width - this.world.width * this.scale) / 2), y: Math.round((this.canvas.height - this.world.height * this.scale) / 2) };
    this.buffer.width = this.world.width; this.buffer.height = this.world.height;
  }

  zoom(direction: 1 | -1) {
    const next = Math.min(8, Math.max(1, this.scale + direction));
    if (next === this.scale) return;
    const cx = this.canvas.width / 2, cy = this.canvas.height / 2;
    this.pan = { x: Math.round(cx - (cx - this.pan.x) * next / this.scale), y: Math.round(cy - (cy - this.pan.y) * next / this.scale) };
    this.scale = next;
  }

  start() {
    const loop = (at: number) => {
      this.frame = requestAnimationFrame(loop);
      const dt = Math.min(0.1, this.last ? (at - this.last) / 1000 : 0);
      this.last = at;
      if (document.visibilityState === 'hidden') return;
      this.time += dt;
      this.update(dt);
      this.render();
    };
    this.frame = requestAnimationFrame(loop);
  }

  destroy() { cancelAnimationFrame(this.frame); for (const off of this.listeners) off(); this.listeners = []; }

  /** Sends an agent where its state calls for. `instant` (first paint, reduced motion) places it there without walking. */
  private plan(character: Character, instant: boolean, queue = 0) {
    const layout = this.layout;
    if (!layout) return;
    const intent = intentFor(character.state, layout, character.key, Math.max(0, queue));
    character.effect = null;
    if (intent.wander) { character.spot = null; character.until = 0; this.wander(character, instant); return; }
    character.spot = null;
    if (character.state === 'done') character.cheerUntil = this.time + 2.4;
    const after = () => {
      character.pose = intent.pose; character.effect = intent.effect;
      character.face = [0, -1];
      if (intent.effect === 'cheer' && !character.cheered) { character.cheered = true; this.confetti(character); }
    };
    if (intent.target) this.walk(character, intent.target, instant || this.options.reducedMotion(), after);
    else after();
  }

  private wander(character: Character, instant: boolean) {
    const layout = this.layout!;
    const taken = new Set([...this.characters.values()].filter(other => other !== character && other.spot !== null).map(other => other.spot));
    const free = layout.idle.map((_, index) => index).filter(index => !taken.has(index));
    // Now and then an idle agent just sits back at its own desk.
    const home = layout.desks.get(character.key)?.seat;
    if (!free.length || Math.random() < 0.3 || this.options.reducedMotion()) {
      character.spot = null;
      if (home) this.walk(character, home, instant || this.options.reducedMotion(), () => { character.pose = 'sit'; character.face = [0, -1]; });
      character.until = this.time + 8 + Math.random() * 10;
      return;
    }
    const spot = free[Math.floor(Math.random() * free.length)]!;
    character.spot = spot;
    const place = layout.idle[spot]!;
    this.walk(character, place.at, instant, () => { character.pose = place.sit ? 'sit' : 'stand'; character.face = [1, 1]; });
    character.until = this.time + 6 + Math.random() * 10;
  }

  private walk(character: Character, target: [number, number], instant: boolean, then: () => void) {
    const layout = this.layout!;
    character.pose = 'stand';
    if (instant) { character.x = target[0]; character.y = target[1]; character.path = []; then(); return; }
    const start: [number, number] = [Math.round(character.x), Math.round(character.y)];
    const path = findPath(layout.cols, layout.rows, (x, y) => walkable(layout, x, y), start, target);
    character.path = path ?? [];
    (character as Character & { arrive?: () => void }).arrive = then;
    if (!path) { character.x = target[0]; character.y = target[1]; then(); }
    else if (!path.length) then();
  }

  private confetti(character: Character) {
    if (this.options.reducedMotion()) return;
    const at = toScreen(character.x + 0.5, character.y + 0.5, this.origin);
    const colors = [...this.palette.agents, this.palette.warn, this.palette.ok];
    for (let i = 0; i < 26; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.6, speed = 40 + Math.random() * 50;
      this.particles.push({ x: at.x, y: at.y - 22, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, life: 0.9 + Math.random() * 0.6, color: colors[i % colors.length]! });
    }
  }

  private update(dt: number) {
    for (const character of this.characters.values()) {
      const next = character.path[0];
      if (next) {
        const dx = next[0] - character.x, dy = next[1] - character.y, distance = Math.hypot(dx, dy), step = SPEED * dt;
        if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) character.face = [Math.sign(dx), Math.sign(dy)] as [number, number];
        if (distance <= step) {
          character.x = next[0]; character.y = next[1]; character.path.shift();
          if (!character.path.length) (character as Character & { arrive?: () => void }).arrive?.();
        } else { character.x += dx / distance * step; character.y += dy / distance * step; }
      } else if (character.state === 'idle' && this.time > character.until) this.wander(character, false);
    }
    this.particles = this.particles.filter(particle => {
      particle.age += dt; particle.x += particle.vx * dt; particle.y += particle.vy * dt; particle.vy += 90 * dt; particle.vx *= 0.98;
      return particle.age < particle.life;
    });
  }

  private render() {
    const { ctx, bctx, layout } = this;
    if (!ctx || !bctx || !layout) return;
    const palette = this.palette, still = this.options.reducedMotion();
    bctx.imageSmoothingEnabled = false;
    bctx.clearRect(0, 0, this.buffer.width, this.buffer.height);
    room(bctx, this.origin, layout.cols, layout.rows, palette, WALL);
    // Depth order: everything sorted by its front-most tile, so nearer things cover farther ones.
    type Item = { depth: number; draw: () => void };
    const items: Item[] = [];
    const blink = Math.floor(this.time * 2) % 2 === 0;
    const waitingCount = [...this.states.values()].filter(entry => entry.state === 'waiting').length;
    for (const object of layout.objects) {
      const owner = object.owner ? this.characters.get(object.owner) : undefined;
      const notes = object.kind === 'board' ? [...Array.from({ length: waitingCount }, () => palette.alert), ...palette.agents.slice(0, 5), palette.ok, palette.warn].slice(0, 9) : undefined;
      items.push({ depth: object.x + object.w - 1 + object.y + object.d - 1, draw: () => furniture(bctx, this.origin, object, palette, { color: owner?.color, glow: owner?.state === 'working' || owner?.state === 'stuck', blink, notes }) });
    }
    this.hits = [];
    for (const character of this.characters.values()) {
      const depth = character.x + character.y + 0.6;
      items.push({ depth, draw: () => {
        const feet = toScreen(character.x + 0.5, character.y + 0.5, this.origin);
        const moving = character.path.length > 0;
        const cheering = character.state === 'done' && this.time < character.cheerUntil && !still;
        const bob = cheering ? Math.abs(Math.round(Math.sin(this.time * 10) * 3)) : 0;
        const front = character.face[0] + character.face[1] > 0;
        drawAgent(bctx, feet.x, feet.y, character.color, palette, { front, flip: character.face[0] < character.face[1], sit: character.pose === 'sit' && !moving, step: moving ? Math.floor(this.time * 8) : 0,
          hand: character.effect === 'hand' && !moving, bob, selected: this.selected === character.key || this.hovered === character.key });
        if (!moving && character.effect && character.effect !== 'cheer') drawEffect(bctx, feet.x, feet.y - (character.pose === 'sit' ? 3 : 0), character.effect, palette, this.time, still);
        this.hits.push({ key: character.key, left: feet.x - 7, top: feet.y - 32, right: feet.x + 7, bottom: feet.y + 1, depth });
      } });
    }
    items.sort((left, right) => left.depth - right.depth);
    for (const item of items) item.draw();
    // Delegation: a dotted line from the agent that delegates to each subagent it waits on.
    for (const entry of this.states.values()) for (const to of entry.sessions[0]?.delegatingTo ?? []) {
      const from = this.characters.get(entry.key), target = this.characters.get(to);
      if (!from || !target) continue;
      const a = toScreen(from.x + 0.5, from.y + 0.5, this.origin), b = toScreen(target.x + 0.5, target.y + 0.5, this.origin);
      const length = Math.hypot(b.x - a.x, b.y - a.y), offset = still ? 0 : (this.time * 18) % 6;
      bctx.fillStyle = css(palette.glow);
      for (let along = offset; along < length; along += 6) bctx.fillRect(Math.round(a.x + (b.x - a.x) * along / length), Math.round(a.y - 26 + (b.y - a.y) * along / length), 2, 2);
    }
    for (const particle of this.particles) {
      bctx.fillStyle = css(particle.color, Math.max(0, 1 - particle.age / particle.life));
      bctx.fillRect(Math.round(particle.x), Math.round(particle.y), 2, 2);
    }
    // Present: backdrop, the scaled buffer, then crisp labels.
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = css(palette.backdrop);
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.buffer, this.pan.x, this.pan.y, this.buffer.width * this.scale, this.buffer.height * this.scale);
    this.labels(ctx);
  }

  private labels(ctx: CanvasRenderingContext2D) {
    const ratio = window.devicePixelRatio || 1, palette = this.palette;
    const font = getComputedStyle(this.canvas).fontFamily || 'sans-serif';
    ctx.font = `600 ${Math.round(11 * ratio)}px ${font}`;
    ctx.textBaseline = 'middle';
    const placed: [number, number, number, number][] = [];
    const order = [...this.characters.values()].sort((left, right) => Number(right.key === this.selected) - Number(left.key === this.selected) || rank(right.state) - rank(left.state));
    for (const character of order) {
      const feet = toScreen(character.x + 0.5, character.y + 0.5, this.origin);
      const sx = this.pan.x + feet.x * this.scale, sy = this.pan.y + (feet.y - (character.pose === 'sit' ? 37 : 34)) * this.scale;
      const text = character.name, pad = 6 * ratio, dot = 6 * ratio, h = 18 * ratio;
      const w = ctx.measureText(text).width + pad * 2 + dot + 4 * ratio;
      let x = sx - w / 2, y = sy - h;
      for (let tries = 0; tries < 6 && placed.some(([px, py, pw, ph]) => x < px + pw && x + w > px && y < py + ph && y + h > py); tries++) y -= h + 2 * ratio;
      placed.push([x, y, w, h]);
      const selected = character.key === this.selected;
      ctx.fillStyle = css(selected ? palette.ink : shade(palette.face, 1), selected ? 0.92 : 0.94);
      roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
      ctx.strokeStyle = css(palette.trim); ctx.lineWidth = ratio; ctx.stroke();
      ctx.fillStyle = css(stateColor(character.state, palette));
      ctx.beginPath(); ctx.arc(x + pad + dot / 2, y + h / 2, dot / 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = css(selected ? palette.face : palette.ink);
      ctx.fillText(text, x + pad + dot + 4 * ratio, y + h / 2 + ratio * 0.5);
    }
  }

  private bind() {
    const on = <K extends keyof HTMLElementEventMap>(type: K, handler: (event: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
      this.canvas.addEventListener(type, handler as EventListener, options);
      this.listeners.push(() => this.canvas.removeEventListener(type, handler as EventListener));
    };
    const point = (event: PointerEvent | WheelEvent) => {
      const rect = this.canvas.getBoundingClientRect(), ratio = this.canvas.width / (rect.width || 1);
      return { x: (event.clientX - rect.left) * ratio, y: (event.clientY - rect.top) * ratio };
    };
    const hit = (x: number, y: number) => {
      const bx = (x - this.pan.x) / this.scale, by = (y - this.pan.y) / this.scale;
      return this.hits.filter(entry => bx >= entry.left && bx <= entry.right && by >= entry.top && by <= entry.bottom).sort((left, right) => right.depth - left.depth)[0]?.key ?? null;
    };
    on('pointerdown', event => { const at = point(event); this.drag = { x: at.x, y: at.y, panX: this.pan.x, panY: this.pan.y, moved: false }; this.canvas.setPointerCapture?.(event.pointerId); });
    on('pointermove', event => {
      const at = point(event);
      if (this.drag) {
        const dx = at.x - this.drag.x, dy = at.y - this.drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) this.drag.moved = true;
        if (this.drag.moved) this.pan = { x: Math.round(this.drag.panX + dx), y: Math.round(this.drag.panY + dy) };
      } else {
        this.hovered = hit(at.x, at.y);
        this.canvas.style.cursor = this.hovered ? 'pointer' : 'grab';
      }
    });
    on('pointerup', event => {
      const drag = this.drag; this.drag = null;
      if (drag && !drag.moved) { const at = point(event); const key = hit(at.x, at.y); this.selected = key; this.options.onSelect(key); }
    });
    on('pointerleave', () => { this.hovered = null; });
    on('wheel', event => { event.preventDefault(); this.zoom(event.deltaY < 0 ? 1 : -1); }, { passive: false });
  }
}

const rank = (state: OfficeState) => ({ waiting: 4, working: 3, stuck: 2, done: 1, idle: 0 })[state];
export function stateColor(state: OfficeState, palette: Palette): RGB {
  return state === 'waiting' ? palette.alert : state === 'working' ? palette.glow : state === 'stuck' ? palette.warn : state === 'done' ? palette.ok : palette.trim;
}
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
