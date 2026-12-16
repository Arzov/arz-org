/**
 * The office interior, built in three.js from the floor plan: a corner-studio diorama with tall, thick walls cut away
 * toward the viewer, a plank floor on a dark base, one long L desk along the walls with shelves, a window, a shelving
 * rack and the approvals board above it, and a lounge on a rug in the open floor. Everything set against a wall faces into
 * the room. Colors come from the palette (the `--office-*` tokens), so the same build serves light and dark.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FACE, type Layout, type OfficeObject } from './layout';
import type { Palette, RGB } from './palette';

export const WALL_H = 3.1;
const WALL_T = 0.3;
const DESK_H = 0.76;
/** How far a chair (and the agent on it) sits from the seat tile's center toward its desk. */
export const SIT_IN = 0.5;

export interface Interior {
  /** Each wall with its outward normal: only walls on the far side of the camera are shown. */
  walls: { group: THREE.Group; normal: THREE.Vector3 }[];
  /** Each agent's monitor screen, lit while it works. */
  screens: Map<string, THREE.MeshStandardMaterial>;
  /** The approvals board's notes, reddened for clicks the person owes. */
  notes: THREE.Mesh[];
  /** Glowing parts (bulbs, strips) and their lights, lit in the dark theme; `power` is the light's night intensity. */
  lamps: { shade: THREE.MeshStandardMaterial; light?: THREE.PointLight; power?: number; glow?: number }[];
  /** The code-like image a working monitor shows. */
  code: THREE.Texture | null;
}

export const color = ([r, g, b]: RGB) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
export const shade = ([r, g, b]: RGB, factor: number): RGB => [Math.round(Math.min(255, r * factor)), Math.round(Math.min(255, g * factor)), Math.round(Math.min(255, b * factor))];
export const mix = (a: RGB, b: RGB, t: number): RGB => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
/** A stable pseudo-random number in [0, 1) for a seed, so the room looks the same on every build. */
export const hash = (seed: number) => Math.abs(Math.sin(seed * 12.9898 + 78.233) * 43758.5453) % 1;

let grain: THREE.Texture | null | undefined;
/** A soft noise tile used as a bump map, so walls read as plaster and fabric as felt. Made once and shared. */
export function grainTexture() {
  if (grain !== undefined) return grain;
  if (typeof document === 'undefined') return (grain = null);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return (grain = null);
  const image = ctx.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const value = 128 + (hash(i) - 0.5) * 90 + (hash(Math.floor(i / 3) + 7) - 0.5) * 40;
    image.data.set([value, value, value, 255], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  grain = new THREE.CanvasTexture(canvas);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  return grain;
}

/** Small helpers bound to one parent group. */
class Kit {
  constructor(public parent: THREE.Object3D) {}
  material(rgb: RGB, extra: THREE.MeshStandardMaterialParameters = {}) { return new THREE.MeshStandardMaterial({ color: color(rgb), roughness: 0.8, metalness: 0, ...extra }); }
  /** Soft cloth: a sheen catches the light on the edges, like felt or leather. */
  fabric(rgb: RGB, extra: THREE.MeshPhysicalMaterialParameters = {}) {
    return new THREE.MeshPhysicalMaterial({ color: color(rgb), roughness: 0.85, sheen: 0.8, sheenRoughness: 0.6, sheenColor: color(mix(rgb, [255, 255, 255], 0.35)), bumpMap: grainTexture() ?? undefined, bumpScale: 0.6, ...extra });
  }
  mesh(geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], parent: THREE.Object3D = this.parent, shadow = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  box(w: number, h: number, d: number, radius = 0.02) { return new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, Math.min(w, h, d) * 0.45)); }
  /** A child kit whose origin is at (x, 0, z), turned to `face`: its +z is the front, its -z the wall behind. */
  at(x: number, z: number, face = 0) {
    const group = new THREE.Group();
    group.position.set(x, 0, z); group.rotation.y = face;
    this.parent.add(group);
    return new Kit(group);
  }
}

/** A dark monitor image with a few rows of colored "code", drawn once per build. */
function codeTexture(p: Palette) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 80;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = `rgb(${p.screen.join(' ')})`; ctx.fillRect(0, 0, 128, 80);
  const tones = [p.glow, p.ok, p.warn, p.face, p.glow, p.art];
  for (let row = 0; row < 10; row++) {
    let x = 6 + (row % 3) * 6;
    for (let token = 0; token < 4; token++) {
      const w = 6 + ((row * 7 + token * 13) % 24);
      if (x + w > 122) break;
      ctx.fillStyle = `rgb(${tones[(row + token) % tones.length]!.join(' ')})`;
      ctx.fillRect(x, 6 + row * 7, w, 3);
      x += w + 4;
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Shared materials for one build. */
interface Stock { p: Palette; dark: boolean; metal: THREE.Material; wood: THREE.Material; books: RGB[]; lit: { count: number } }

export function buildInterior(room: THREE.Group, layout: Layout, p: Palette, owners: Map<string, RGB>, dark: boolean): Interior {
  const kit = new Kit(room);
  const interior: Interior = { walls: [], screens: new Map(), notes: [], lamps: [], code: codeTexture(p) };
  const { cols, rows } = layout;
  const stock: Stock = {
    p, dark,
    metal: kit.material(p.metal, { roughness: 0.4, metalness: 0.55 }),
    wood: kit.material(p.wood, { roughness: 0.55 }),
    books: [mix(p.art, p.ink, 0.25), mix(p.agents[0]!, p.ink, 0.35), shade(p.wood, 0.8), mix(p.ok, p.ink, 0.4), p.tee, mix(p.warn, p.ink, 0.3), shade(p.ink, 1.5), mix(p.fabric, p.ink, 0.2)],
    lit: { count: 0 },
  };

  // The base: a dark plinth with a band of floorboard end grain, like a cut-away model.
  kit.mesh(new THREE.BoxGeometry(cols + WALL_T * 2, 0.38, rows + WALL_T * 2), kit.material(p.trim, { roughness: 0.7 }), [cols / 2, -0.33, rows / 2]);
  kit.mesh(new THREE.BoxGeometry(cols + WALL_T * 2, 0.12, rows + WALL_T * 2), kit.material(shade(p['floor-alt'], 0.72), { roughness: 0.8 }), [cols / 2, -0.08, rows / 2]);
  planks(kit, cols, rows, p);

  const back = layout.objects.filter(object => object.kind === 'desk' && object.y === 0 && object.face === FACE.down);
  const left = layout.objects.filter(object => object.kind === 'desk' && object.x === 0 && object.face === FACE.right);
  const board = layout.objects.find(object => object.kind === 'board')!;
  const bar = layout.objects.find(object => object.kind === 'bar')!;
  const bookcase = layout.objects.find(object => object.kind === 'bookcase')!;
  const sideboard = layout.objects.find(object => object.kind === 'sideboard');

  // Walls: the two far ones show at a time. Each is thick, with a dark cut edge on top and a baseboard.
  const wallMaterial = kit.material(p.wall, { roughness: 0.95, bumpMap: grainTexture() ?? undefined, bumpScale: 0.4 });
  const cap = kit.material(p.trim, { roughness: 0.7 });
  const glass = kit.material(p.window, { roughness: 0.1, emissive: color(p.window), emissiveIntensity: dark ? 0.7 : 0.9 });
  const wall = (normal: THREE.Vector3, along: 'x' | 'z', at: number, length: number, inward: 1 | -1, dress: (on: Wall) => void) => {
    const group = new THREE.Group();
    const center = along === 'x' ? [length / 2, WALL_H / 2, at - inward * WALL_T / 2] : [at - inward * WALL_T / 2, WALL_H / 2, length / 2];
    const size = along === 'x' ? [length + WALL_T * 2, WALL_H, WALL_T] : [WALL_T, WALL_H, length + WALL_T * 2];
    kit.mesh(new THREE.BoxGeometry(size[0]!, size[1]!, size[2]!), wallMaterial, center as [number, number, number], group);
    kit.mesh(new THREE.BoxGeometry(size[0]! + 0.005, 0.06, size[2]! + 0.005), cap, [center[0]!, WALL_H + 0.03, center[2]!], group, false);
    const on = new Wall(kit, group, along, at, inward, stock, interior);
    on.strip(0, length, 0.1, 0.03, 0, kit.material(shade(p.wall, 0.7)));
    dress(on);
    room.add(group);
    interior.walls.push({ group, normal });
  };

  wall(new THREE.Vector3(0, 0, -1), 'x', 0, cols, 1, on => {
    // Above the desks: a tall window over the middle station, floating shelves and a pegboard over the others.
    const window = Math.floor((back.length - 1) / 2);
    on.frame(0.5, 1.95, 0.6, 0.85, 3);
    back.forEach((desk, index) => {
      const center = desk.x + 1;
      if (index === window) { on.window(center, 1.5, 1.35, 1.38, glass); return; }
      if (index % 2) { on.pegboard(center, 1.85, index); on.shelf(center, 2.55, 1.7, index, false); }
      else { on.shelf(center, 1.6, 1.8, index, true); on.shelf(center, 2.2, 1.8, index + 3, false); }
    });
    on.board(board.x + 1.5, interior);
    if (sideboard) on.frame(sideboard.x + sideboard.w / 2, 1.7, 0.7, 0.9, 1);
    on.sconce(cols - 0.5, 2.0);
    on.rail(0.6, cols - 0.6);
  });
  wall(new THREE.Vector3(-1, 0, 0), 'z', 0, rows, 1, on => {
    // Over the corner, a framed map; over the left desks, a shelving rack with a strip light; shelves over the coffee bar.
    on.frame(1.0, 1.9, 0.9, 0.7, 0);
    if (left.length) on.rack(left[0]!.y, left[left.length - 1]!.y + 2);
    on.shelf(bar.y + 1, 1.65, 1.7, 5, true);
    on.clock(bar.y + 1, 2.35);
    on.frame(bookcase.y + 1, 2.6, 0.9, 0.5, 2);
    if (rows - (bookcase.y + 2) >= 2) on.frame(bookcase.y + 3, 1.7, 0.6, 0.8, 1);
    on.rail(0.6, rows - 0.6);
  });
  wall(new THREE.Vector3(0, 0, 1), 'x', rows, cols, -1, on => { on.window(cols / 2, 2.2, 1.35, 1.2, glass); });
  wall(new THREE.Vector3(1, 0, 0), 'z', cols, rows, -1, on => { on.window(rows / 2, 2.2, 1.35, 1.2, glass); });

  for (const object of layout.objects) furniture(kit, object, stock, owners, interior);
  return interior;
}

/** Builders for things fixed to one wall. `inward` is the direction into the room along the wall's normal axis. */
class Wall {
  constructor(private kit: Kit, private group: THREE.Group, private along: 'x' | 'z', private at: number, private inward: 1 | -1, private stock: Stock, private interior: Interior) {}
  /** A point on the wall `out` units into the room, `offset` along it, at `height`. */
  place(offset: number, height: number, out: number): [number, number, number] {
    return this.along === 'x' ? [offset, height, this.at + this.inward * out] : [this.at + this.inward * out, height, offset];
  }
  /** A box flat on the wall: `w` along it, `h` tall, `d` deep. */
  geometry(w: number, h: number, d: number, radius = 0.012) { return this.along === 'x' ? this.kit.box(w, h, d, radius) : this.kit.box(d, h, w, radius); }
  add(w: number, h: number, d: number, material: THREE.Material, offset: number, height: number, out: number, shadow = false, radius = 0.012) {
    return this.kit.mesh(this.geometry(w, h, d, radius), material, this.place(offset, height, out), this.group, shadow);
  }
  /** A cylinder standing on a shelf (pots, jars, mugs). */
  standing(radius: number, height: number, material: THREE.Material, offset: number, base: number, out: number) {
    return this.kit.mesh(new THREE.CylinderGeometry(radius, radius * 0.88, height, 14), material, this.place(offset, base + height / 2, out), this.group, false);
  }
  strip(from: number, to: number, height: number, depth: number, y: number, material: THREE.Material) {
    this.add(to - from, height, depth, material, (from + to) / 2, y + height / 2, depth / 2);
  }
  window(center: number, width: number, height: number, bottom: number, glass: THREE.Material) {
    const frame = this.kit.material(this.stock.p.metal, { roughness: 0.45, metalness: 0.4 });
    this.add(width + 0.14, height + 0.14, 0.05, frame, center, bottom + height / 2, 0.025);
    this.add(width, height, 0.02, glass, center, bottom + height / 2, 0.055);
    const panes = Math.max(2, Math.round(width / 0.5));
    for (let i = 1; i < panes; i++) this.add(0.03, height, 0.04, frame, center - width / 2 + width * i / panes, bottom + height / 2, 0.07);
    for (const level of [1 / 3, 2 / 3]) this.add(width, 0.03, 0.04, frame, center, bottom + height * level, 0.07);
    // A deep sill with two small plants.
    this.add(width + 0.24, 0.05, 0.2, frame, center, bottom - 0.03, 0.1, true);
    for (const [dx, seed] of [[-width * 0.3, 1], [width * 0.28, 2]] as const) this.plant(center + dx, bottom, 0.1, seed);
  }
  /** A small potted plant standing on a ledge at `base`. */
  plant(offset: number, base: number, out: number, seed: number) {
    const { p } = this.stock;
    this.standing(0.06, 0.11, this.kit.material(seed % 2 ? p.pot : p.tee, { roughness: 0.5 }), offset, base, out);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + seed, r = 0.05 + hash(seed * 9 + i) * 0.03;
      this.kit.mesh(new THREE.IcosahedronGeometry(r, 1), this.kit.material(i % 2 ? p.leaf : p.plant, { roughness: 0.6 }), this.place(offset + Math.cos(a) * 0.04, base + 0.15 + i * 0.03, out + Math.sin(a) * 0.03), this.group, false);
    }
  }
  /** A framed print: a map (0), a blueprint (1) or an abstract (2). */
  frame(center: number, height: number, w: number, h: number, variant: number) {
    const { p } = this.stock;
    this.add(w, h, 0.04, this.kit.material(variant === 1 ? p.wood : p.metal, { roughness: 0.5 }), center, height, 0.02);
    const paper = variant === 1 ? mix(p.glow, p.ink, 0.55) : mix(p.tee, p.wood, 0.15);
    this.add(w - 0.07, h - 0.07, 0.01, this.kit.material(paper, { roughness: 0.9 }), center, height, 0.045);
    const ink = this.kit.material(variant === 1 ? mix(p.tee, p.glow, 0.3) : variant === 0 ? mix(p.ink, p.wood, 0.3) : p.art, { roughness: 0.9 });
    for (let i = 0; i < 5; i++) {
      const lw = (w - 0.2) * (0.3 + hash(variant * 31 + i) * 0.6), lh = variant === 2 ? (h - 0.2) * 0.25 : 0.012;
      this.add(lw, lh, 0.004, ink, center - (w - 0.2) / 2 + lw / 2 + hash(i + variant) * (w - 0.2 - lw), height - h * 0.32 + i * h * 0.14, 0.052);
    }
  }
  clock(center: number, height: number) {
    const { p } = this.stock;
    const face = this.kit.mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 28), this.kit.material(p.tee), this.place(center, height, 0.03), this.group, false);
    if (this.along === 'x') face.rotation.x = Math.PI / 2; else face.rotation.z = Math.PI / 2;
    const rim = this.kit.mesh(new THREE.TorusGeometry(0.19, 0.02, 8, 28), this.kit.material(p.metal), this.place(center, height, 0.05), this.group, false);
    if (this.along === 'z') rim.rotation.y = Math.PI / 2;
    this.add(0.018, 0.12, 0.012, this.kit.material(p.ink), center, height + 0.05, 0.06);
    this.add(0.09, 0.018, 0.012, this.kit.material(p.ink), center + 0.035, height, 0.06);
  }
  /** A wall light with a warm bulb under a black shade, lit at night. */
  sconce(center: number, height: number) {
    const { p, dark } = this.stock;
    this.add(0.1, 0.16, 0.04, this.stock.metal, center, height, 0.02);
    this.add(0.03, 0.03, 0.22, this.stock.metal, center, height + 0.05, 0.12);
    const hood = this.kit.mesh(new THREE.ConeGeometry(0.11, 0.14, 18, 1, true), this.kit.material(p.metal, { side: THREE.DoubleSide, roughness: 0.4, metalness: 0.5 }), this.place(center, height + 0.02, 0.24), this.group, false);
    hood.rotation.x = Math.PI;
    const bulb = this.kit.material(p.lamp, { emissive: color(p.lamp), emissiveIntensity: 0 });
    this.kit.mesh(new THREE.SphereGeometry(0.04, 12, 8), bulb, this.place(center, height - 0.04, 0.24), this.group, false);
    const light = new THREE.PointLight(color(p.lamp), 0, 3.2, 1.6);
    light.position.set(...this.place(center, height - 0.2, 0.4));
    this.group.add(light);
    this.interior.lamps.push({ shade: bulb, light, power: 2.4 });
    void dark;
  }
  /** A black track along the top of the wall with three small spots. */
  rail(from: number, to: number) {
    const { p } = this.stock;
    this.add(to - from, 0.04, 0.05, this.stock.metal, (from + to) / 2, WALL_H - 0.18, 0.06);
    for (const t of [0.2, 0.5, 0.8]) {
      const offset = from + (to - from) * t;
      this.add(0.07, 0.12, 0.07, this.stock.metal, offset, WALL_H - 0.28, 0.12, false, 0.03);
      const glow = this.kit.material(p.lamp, { emissive: color(p.lamp), emissiveIntensity: 0 });
      this.add(0.05, 0.01, 0.05, glow, offset, WALL_H - 0.345, 0.12);
      this.interior.lamps.push({ shade: glow });
    }
  }
  /** A pegboard with a few tools and a small frame hung on it. */
  pegboard(center: number, height: number, seed: number) {
    const { p } = this.stock;
    this.add(1.2, 0.7, 0.03, this.kit.material(mix(p.metal, p.wall, 0.25), { roughness: 0.6 }), center, height, 0.02);
    for (let i = 0; i < 4; i++) {
      const w = 0.04 + hash(seed + i) * 0.05, h = 0.16 + hash(seed * 3 + i) * 0.2;
      this.add(w, h, 0.03, this.kit.material(i % 2 ? p.tee : mix(p.art, p.ink, 0.2), { roughness: 0.5 }), center - 0.42 + i * 0.16, height + 0.08 - h / 2 + 0.1, 0.05);
    }
    this.add(0.3, 0.36, 0.03, this.kit.material(p.wood), center + 0.35, height + 0.05, 0.05);
    this.add(0.22, 0.28, 0.01, this.kit.material(mix(p.tee, p.art, 0.3)), center + 0.35, height + 0.05, 0.07);
  }
  /** A floating wood shelf on black brackets, with books, a plant and jars; `lit` adds a warm strip light under it. */
  shelf(center: number, height: number, length: number, seed: number, lit: boolean) {
    const { p, books } = this.stock;
    this.add(length, 0.05, 0.3, this.stock.wood, center, height, 0.15, true);
    for (const side of [-1, 1]) this.add(0.03, 0.16, 0.26, this.stock.metal, center + side * (length / 2 - 0.15), height - 0.1, 0.13);
    // Books from one end, a plant and boxes or jars on the other.
    let offset = center - length / 2 + 0.08, i = 0;
    const stop = center + (hash(seed) > 0.5 ? 0.05 : -0.25);
    while (offset < stop) {
      const w = 0.045 + hash(seed * 7 + i) * 0.035, h = 0.18 + hash(seed * 13 + i) * 0.1;
      const lean = i === 0 && hash(seed) > 0.4;
      const book = this.add(w, h, 0.2, this.kit.material(books[(i + seed) % books.length]!, { roughness: 0.85 }), offset + w / 2, height + 0.025 + h / 2, 0.15, true, 0.006);
      if (lean) book.rotation[this.along === 'x' ? 'z' : 'x'] = 0.25 * (this.along === 'x' ? 1 : -1);
      offset += w + 0.006; i++;
    }
    this.plant(center + length * 0.28, height + 0.025, 0.15, seed);
    if (hash(seed + 5) > 0.5) this.add(0.24, 0.16, 0.2, this.kit.material(hash(seed) > 0.5 ? p.wood : p.tee, { roughness: 0.7 }), center + length * 0.42, height + 0.105, 0.15, true);
    else for (const dx of [0.36, 0.44]) this.standing(0.04, 0.1 + dx * 0.1, this.kit.material(mix(p.tee, p.window, 0.4), { roughness: 0.15 }), center + length * dx, height + 0.025, 0.15);
    if (lit) this.glow(center, height - 0.03, length - 0.2, 0.26, 2.6);
  }
  /** A warm strip under a shelf: always faintly visible, and a soft light at night. */
  glow(center: number, height: number, length: number, out: number, power: number) {
    const { p } = this.stock;
    const strip = this.kit.material(p.lamp, { emissive: color(p.lamp), emissiveIntensity: 0 });
    this.add(length, 0.012, 0.025, strip, center, height, out);
    const light = this.stock.lit.count < 3 ? new THREE.PointLight(color(p.lamp), 0, 2.8, 1.5) : undefined;
    if (light) { this.stock.lit.count++; light.position.set(...this.place(center, height - 0.25, out + 0.25)); this.group.add(light); }
    this.interior.lamps.push({ shade: strip, light, power });
  }
  /** A steel shelving rack over the left desks: uprights every station, two wood shelves full of things, a lit strip. */
  rack(from: number, to: number) {
    for (let at = from; at <= to + 0.01; at += 2) this.add(0.035, 1.45, 0.035, this.stock.metal, at === from ? at + 0.05 : at === to ? at - 0.05 : at, 1.4 + 0.72, 0.3);
    for (const [height, seed, lit] of [[1.5, 11, true], [2.15, 17, false]] as const) {
      for (let at = from; at < to; at += 2) this.shelf(at + 1, height, 1.94, seed + at, lit && at === from);
    }
  }
  /** The approvals board: a cork panel in a black frame, with notes in three columns. */
  board(center: number, interior: Interior) {
    const { p } = this.stock;
    this.add(2.6, 1.3, 0.05, this.kit.material(p.metal, { roughness: 0.5 }), center, 1.75, 0.025);
    this.add(2.48, 1.18, 0.02, this.kit.material(mix(p.wood, p.tee, 0.25), { roughness: 0.95, bumpMap: grainTexture() ?? undefined, bumpScale: 1 }), center, 1.75, 0.055);
    for (let column = 0; column < 3; column++) {
      this.add(0.5, 0.05, 0.015, this.kit.material(p.metal), center - 0.8 + column * 0.8, 2.22, 0.07);
      for (let row = 0; row < 3; row++) interior.notes.push(this.add(0.34, 0.24, 0.02, this.kit.material(p.tee), center - 0.8 + column * 0.8, 1.98 - row * 0.31, 0.075));
    }
  }
}

/** A plank floor: narrow staggered boards in two tones with gentle variation, as one instanced mesh; gaps show the dark base. */
function planks(kit: Kit, cols: number, rows: number, p: Palette) {
  const width = 0.24, gap = 0.016;
  const boards: { x: number; z: number; length: number }[] = [];
  for (let line = 0; line * width < rows; line++) {
    let x = -(hash(line) * 1.6);
    const depth = Math.min(width, rows - line * width);
    while (x < cols) {
      const length = 1.2 + hash(line * 31 + Math.round(x * 10)) * 1.3;
      const from = Math.max(0, x), to = Math.min(cols, x + length);
      if (to - from > 0.05) boards.push({ x: (from + to) / 2, z: line * width + depth / 2, length: to - from - gap });
      x += length;
    }
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.06, width - gap), kit.material([255, 255, 255], { roughness: 0.62 }), boards.length);
  const matrix = new THREE.Matrix4(), tint = new THREE.Color();
  boards.forEach((board, index) => {
    matrix.makeScale(board.length, 1, 1).setPosition(board.x, -0.03 + hash(index + 3) * 0.004, board.z);
    mesh.setMatrixAt(index, matrix);
    const n = hash(index);
    mesh.setColorAt(index, tint.copy(color(n > 0.92 ? shade(p['floor-alt'], 0.85) : mix(p.floor, p['floor-alt'], n))));
  });
  mesh.receiveShadow = true;
  kit.parent.add(mesh);
}

/** A potted floor plant from round leaf clusters. */
function bush(kit: Kit, s: Stock, x: number, z: number, scale: number, seed: number, base = 0) {
  const { p } = s;
  kit.mesh(new THREE.CylinderGeometry(0.17 * scale, 0.13 * scale, 0.32 * scale, 18), kit.material(p.pot, { roughness: 0.45 }), [x, base + 0.16 * scale, z]);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.1 + seed, r = (0.13 + hash(seed + i) * 0.08) * scale;
    kit.mesh(new THREE.IcosahedronGeometry(r, 2), kit.material(i % 3 ? p.plant : p.leaf, { roughness: 0.65 }), [x + Math.cos(a) * 0.12 * scale, base + (0.48 + i * 0.09) * scale, z + Math.sin(a) * 0.12 * scale]);
  }
}

function furniture(kit: Kit, object: OfficeObject, s: Stock, owners: Map<string, RGB>, interior: Interior) {
  const { p, metal, wood } = s;
  const { x, y, w, d } = object;
  const face = object.face ?? 0;
  const turned = Math.abs(Math.sin(face)) > 0.5;
  const length = turned ? d : w;
  const local = kit.at(x + w / 2, y + d / 2, face);
  switch (object.kind) {
    case 'desk': {
      const owner = object.owner ? owners.get(object.owner) : undefined;
      const seed = x * 7 + y * 13;
      // The seat is in front of the first tile: its local x, from the desk's center.
      const seatX = -Math.cos(face) * (w / 2 - 0.5) + Math.sin(face) * (d / 2 - 0.5);
      const side = seatX < 0 ? 1 : -1;
      desk(local, s, length, seatX, side, seed, owner, interior, object.owner);
      chair(local.at(seatX, 1 - SIT_IN), s);
      break;
    }
    case 'corner': {
      // The L's bend: a top joining both runs, drawers under it, a big plant and a speaker on it.
      kit.mesh(kit.box(1.02, 0.06, 0.74, 0.012), wood, [0.51, DESK_H, 0.37]);
      kit.mesh(kit.box(0.74, 0.06, 2.0, 0.012), wood, [0.37, DESK_H, 1.0]);
      drawers(kit.at(0.36, 1.3, FACE.right), s, 0.9, 0.66);
      bush(kit, s, 0.38, 0.4, 0.7, 4, DESK_H + 0.03);
      kit.mesh(kit.box(0.16, 0.26, 0.16, 0.03), kit.material(p.metal, { roughness: 0.4 }), [0.3, DESK_H + 0.16, 1.75]);
      kit.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 16), kit.material(shade(p.metal, 1.6)), [0.39, DESK_H + 0.18, 1.75]).rotation.z = Math.PI / 2;
      kit.mesh(kit.box(0.26, 0.05, 0.2, 0.01), kit.material(s.books[2]!), [0.32, DESK_H + 0.055, 1.25]).rotation.y = 0.3;
      kit.mesh(kit.box(0.24, 0.04, 0.18, 0.01), kit.material(s.books[0]!), [0.32, DESK_H + 0.1, 1.25]).rotation.y = 0.1;
      break;
    }
    case 'bar': {
      // A wood cabinet with a dark stone top: espresso machine, grinder, cups, a small plant.
      local.mesh(local.box(length - 0.08, 0.86, 0.6, 0.02), wood, [0, 0.43, -0.2]);
      local.mesh(local.box(length - 0.02, 0.05, 0.64, 0.01), local.material(p.metal, { roughness: 0.3 }), [0, 0.885, -0.2]);
      for (const door of [-0.5, 0.5]) {
        local.mesh(local.box(length / 2 - 0.1, 0.7, 0.02, 0.01), local.material(shade(p.wood, 0.9)), [door * (length / 2), 0.43, 0.105], local.parent, false);
        local.mesh(new THREE.BoxGeometry(0.02, 0.22, 0.02), metal, [door * 0.16, 0.5, 0.13], local.parent, false);
      }
      local.mesh(local.box(0.36, 0.4, 0.34, 0.04), local.material(shade(p.metal, 1.3), { metalness: 0.6, roughness: 0.3 }), [-0.45, 1.11, -0.25]);
      local.mesh(local.box(0.22, 0.05, 0.08, 0.01), local.material(p.tee, { metalness: 0.7, roughness: 0.25 }), [-0.45, 1.0, -0.06]);
      local.mesh(new THREE.SphereGeometry(0.02, 10, 8), local.material(p.ok, { emissive: color(p.ok), emissiveIntensity: 0.8 }), [-0.33, 1.22, -0.07], local.parent, false);
      local.mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.34, 16), local.material(p.metal, { roughness: 0.4 }), [-0.05, 1.08, -0.3]);
      for (const dx of [0.2, 0.33, 0.46]) local.mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.08, 14), local.material(dx === 0.33 ? p.art : p.tee, { roughness: 0.4 }), [dx, 0.95, -0.08]);
      bush(local, s, 0.75, -0.3, 0.5, 9, 0.91);
      break;
    }
    case 'bookcase': {
      // A tall steel frame with five wood shelves of books, boxes and a trailing plant.
      for (const ex of [-length / 2 + 0.05, length / 2 - 0.05]) for (const ez of [-0.45, -0.05]) local.mesh(new THREE.BoxGeometry(0.035, 2.3, 0.035), metal, [ex, 1.15, ez]);
      for (let level = 0; level < 5; level++) {
        const h = 0.12 + level * 0.52;
        local.mesh(local.box(length - 0.06, 0.035, 0.44, 0.008), wood, [0, h, -0.25]);
        if (level === 4) break;
        let at = -length / 2 + 0.1, i = level * 5;
        const stop = level % 2 ? 0.2 : 0.75;
        while (at < stop) {
          const t = 0.05 + hash(i) * 0.04, bh = 0.26 + hash(i * 3) * 0.14;
          local.mesh(local.box(t, bh, 0.3, 0.006), local.material(s.books[i % s.books.length]!, { roughness: 0.85 }), [at + t / 2, h + 0.02 + bh / 2, -0.26]);
          at += t + 0.006; i++;
        }
        if (level % 2) local.mesh(local.box(0.34, 0.24, 0.32, 0.02), local.material(level === 1 ? p.wood : p.tee, { roughness: 0.7 }), [0.6, h + 0.14, -0.25]);
      }
      bush(local, s, 0.5, -0.25, 0.4, 2, 0.12 + 4 * 0.52);
      break;
    }
    case 'sideboard': {
      local.mesh(local.box(length - 0.1, 0.62, 0.5, 0.02), local.material(p.metal, { roughness: 0.5 }), [0, 0.31, -0.24]);
      local.mesh(local.box(length - 0.06, 0.04, 0.54, 0.01), wood, [0, 0.64, -0.24]);
      bush(local, s, length / 2 - 0.3, -0.25, 0.55, 6, 0.66);
      local.mesh(local.box(0.3, 0.3, 0.04, 0.01), local.material(p.art), [-length / 2 + 0.35, 0.82, -0.38]).rotation.x = -0.12;
      break;
    }
    case 'armchair': {
      // A deep leather lounge chair: plump seat and back, rolled arms, a felt cushion.
      const leather = local.fabric(p.fabric, { roughness: 0.55, sheen: 0.4 }), dark = local.fabric(shade(p.fabric, 0.82), { roughness: 0.6, sheen: 0.4 });
      local.mesh(local.box(0.82, 0.3, 0.8, 0.1), dark, [0, 0.2, 0]);
      local.mesh(local.box(0.62, 0.14, 0.62, 0.07), leather, [0, 0.41, 0.06]);
      const back = local.mesh(local.box(0.8, 0.66, 0.2, 0.1), leather, [0, 0.62, -0.32]); back.rotation.x = -0.12;
      for (const sx of [-0.36, 0.36]) local.mesh(local.box(0.16, 0.42, 0.8, 0.08), leather, [sx, 0.44, 0]);
      const pillow = local.mesh(local.box(0.36, 0.3, 0.12, 0.06), local.fabric(mix(p.tee, p.wood, 0.35)), [0.05, 0.62, -0.17]); pillow.rotation.set(-0.25, 0, 0.12);
      for (const [lx, lz] of [[-0.34, -0.32], [0.34, -0.32], [-0.34, 0.32], [0.34, 0.32]] as const) local.mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.06, 8), metal, [lx, 0.03, lz]);
      break;
    }
    case 'sofa': {
      // A low felt sofa with a plump seat, a back toward the viewer, rolled arms and two cushions.
      const cloth = local.fabric(mix(p.fabric, p.wall, 0.15)), deep = local.fabric(shade(mix(p.fabric, p.wall, 0.15), 0.85));
      local.mesh(local.box(length - 0.1, 0.26, 0.82, 0.1), deep, [0, 0.18, 0]);
      for (let i = 0; i < 2; i++) local.mesh(local.box(length / 2 - 0.25, 0.14, 0.6, 0.07), cloth, [(i - 0.5) * (length / 2 - 0.2), 0.38, 0.06]);
      const backrest = local.mesh(local.box(length - 0.1, 0.56, 0.22, 0.1), cloth, [0, 0.52, -0.32]); backrest.rotation.x = -0.1;
      for (const sx of [-1, 1]) local.mesh(local.box(0.2, 0.42, 0.82, 0.09), cloth, [sx * (length / 2 - 0.15), 0.4, 0]);
      for (const [sx, tint] of [[-0.75, p.art], [0.8, mix(p.tee, p.lamp, 0.4)]] as const) {
        const pillow = local.mesh(local.box(0.38, 0.32, 0.12, 0.06), local.fabric(tint), [sx, 0.58, -0.17]); pillow.rotation.set(-0.25, 0, sx * 0.12);
      }
      for (const lx of [-length / 2 + 0.12, length / 2 - 0.12]) for (const lz of [-0.32, 0.32]) local.mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.06, 8), metal, [lx, 0.03, lz]);
      break;
    }
    case 'table': {
      local.mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 40), wood, [0, 0.4, 0]);
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * Math.PI * 2, leg = local.mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.4, 8), metal, [Math.cos(a) * 0.26, 0.2, Math.sin(a) * 0.26]);
        leg.rotation.set(Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15);
      }
      local.mesh(local.box(0.28, 0.045, 0.2, 0.008), local.material(s.books[1]!), [-0.1, 0.447, -0.05]).rotation.y = 0.4;
      local.mesh(local.box(0.24, 0.035, 0.17, 0.008), local.material(s.books[4]!), [-0.1, 0.487, -0.05]).rotation.y = 0.2;
      local.mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.09, 14), local.material(p.tee, { roughness: 0.4 }), [0.16, 0.47, 0.12]);
      break;
    }
    case 'side': {
      // An octagonal black side table with a small plant.
      local.mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.5, 8), local.material(p.metal, { roughness: 0.45 }), [0, 0.25, 0]);
      local.mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 8), local.material(shade(p.metal, 1.4), { roughness: 0.3 }), [0, 0.51, 0]);
      bush(local, s, 0, 0, 0.45, 12, 0.525);
      break;
    }
    case 'rug': {
      const fabric = local.fabric(mix(p.metal, p.wall, s.dark ? 0.2 : 0.3), { roughness: 1, sheen: 0.5 });
      local.mesh(local.box(w - 0.1, 0.025, d - 0.1, 0.012), fabric, [0, 0.012, 0], local.parent, false);
      local.mesh(local.box(w - 0.4, 0.028, d - 0.4, 0.012), local.fabric(mix(p.metal, p.wall, s.dark ? 0.12 : 0.2), { roughness: 1, sheen: 0.5 }), [0, 0.014, 0], local.parent, false);
      break;
    }
    case 'plant': bush(local, s, 0, 0, 1, 3); break;
    case 'monstera': {
      local.mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.46, 20), local.material(p.pot, { roughness: 0.45 }), [0, 0.23, 0]);
      local.mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 20), local.material(shade(p.wood, 0.5)), [0, 0.45, 0], local.parent, false);
      const leaf = local.material(p.plant, { side: THREE.DoubleSide, roughness: 0.55 }), young = local.material(p.leaf, { side: THREE.DoubleSide, roughness: 0.55 }), stem = local.material(shade(p.plant, 0.8));
      for (let i = 0; i < 9; i++) {
        const angle = i / 9 * Math.PI * 2 + 0.3, tilt = 0.5 + (i % 3) * 0.2, height = 0.75 + (i % 4) * 0.22;
        const pivot = new THREE.Group(); pivot.position.set(0, 0.46, 0); pivot.rotation.y = angle; local.parent.add(pivot);
        const stalk = local.mesh(new THREE.CylinderGeometry(0.01, 0.014, height, 5), stem, [0, height / 2, 0.08], pivot); stalk.rotation.x = tilt * 0.4;
        const blade = local.mesh(new THREE.CircleGeometry(0.26, 12), i % 2 ? young : leaf, [0, height, 0.28 + tilt * 0.18], pivot); blade.rotation.set(-Math.PI / 2 + tilt, 0, i); blade.scale.set(1, 1.2, 1);
      }
      break;
    }
    case 'snake': {
      local.mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.36, 18), local.material(p.tee, { roughness: 0.4 }), [0, 0.18, 0]);
      for (let i = 0; i < 8; i++) {
        const h = 0.5 + hash(i) * 0.4, a = i * 0.8;
        const blade = local.mesh(new THREE.ConeGeometry(0.05, h, 4), local.material(i % 2 ? p.leaf : p.plant, { roughness: 0.6 }), [Math.cos(a) * 0.07, 0.36 + h / 2, Math.sin(a) * 0.07]);
        blade.rotation.set(Math.sin(a) * 0.14, a, Math.cos(a) * 0.14); blade.scale.set(1, 1, 0.35);
      }
      break;
    }
    case 'lamp': {
      // A tripod floor lamp with a fabric drum shade; it lights the lounge at night.
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * Math.PI * 2, leg = local.mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.4, 6), local.material(p.wood), [Math.cos(a) * 0.14, 0.68, Math.sin(a) * 0.14]);
        leg.rotation.set(Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2);
      }
      const shadeMaterial = local.fabric(p.lamp, { emissive: color(p.lamp), emissiveIntensity: 0, side: THREE.DoubleSide, sheen: 0.3 });
      local.mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.32, 24, 1, true), shadeMaterial, [0, 1.48, 0], local.parent, false);
      const light = new THREE.PointLight(color(p.lamp), 0, 6, 1.3);
      light.position.set(0, 1.38, 0);
      local.parent.add(light);
      interior.lamps.push({ shade: shadeMaterial, light, power: 4, glow: 0.3 });
      break;
    }
    case 'board': break; // Hung on its wall.
  }
}

/** A dark drawer unit, front toward +z. */
function drawers(k: Kit, s: Stock, width: number, depth: number) {
  const { p } = s;
  k.mesh(k.box(width, 0.66, depth, 0.015), k.material(p.metal, { roughness: 0.5 }), [0, 0.34, 0]);
  for (const [level, h] of [[0.56, 0.16], [0.36, 0.18], [0.14, 0.2]] as const) {
    k.mesh(k.box(width - 0.06, h, 0.02, 0.008), k.material(shade(p.metal, 1.25), { roughness: 0.45 }), [0, level, depth / 2 + 0.005], k.parent, false);
    k.mesh(new THREE.BoxGeometry(0.16, 0.018, 0.02), k.material(shade(p.tee, 0.8), { metalness: 0.7, roughness: 0.3 }), [0, level + h / 2 - 0.035, depth / 2 + 0.02], k.parent, false);
  }
}

/** One station: a thick wood top along the wall, drawers under its far half, a monitor and keyboard at the seat. */
function desk(k: Kit, s: Stock, length: number, seatX: number, side: number, seed: number, owner: RGB | undefined, interior: Interior, key?: string) {
  const { p, metal, wood } = s;
  k.mesh(k.box(length + 0.005, 0.06, 0.74, 0.012), wood, [0, DESK_H, -0.13]);
  for (const ez of [-0.45, 0.18]) k.mesh(new THREE.BoxGeometry(0.04, DESK_H - 0.03, 0.04), metal, [seatX - side * 0.42, (DESK_H - 0.03) / 2, ez]);
  drawers(k.at(-seatX, -0.14), s, 0.86, 0.62);
  // A dark desk mat under the keyboard and mouse, the monitor behind them facing the seat.
  k.mesh(k.box(0.78, 0.008, 0.34, 0.004), k.fabric(shade(p.metal, 1.15), { sheen: 0.2 }), [seatX + 0.05, DESK_H + 0.034, 0.12], k.parent, false);
  k.mesh(k.box(0.44, 0.02, 0.14, 0.008), k.material(shade(p.metal, 1.5), { roughness: 0.5 }), [seatX - 0.03, DESK_H + 0.045, 0.14]);
  k.mesh(k.box(0.06, 0.025, 0.1, 0.02), k.material(shade(p.metal, 1.5), { roughness: 0.4 }), [seatX + 0.3, DESK_H + 0.045, 0.15]);
  k.mesh(k.box(0.68, 0.4, 0.03, 0.012), metal, [seatX, 1.1, -0.32]);
  k.mesh(new THREE.BoxGeometry(0.05, 0.22, 0.05), metal, [seatX, 0.9, -0.36]);
  k.mesh(k.box(0.24, 0.014, 0.16, 0.005), metal, [seatX, DESK_H + 0.035, -0.36]);
  const screen = k.material(p.screen, { roughness: 0.25, emissive: color([255, 255, 255]), emissiveIntensity: 0, emissiveMap: interior.code ?? undefined, map: interior.code ?? undefined });
  k.mesh(new THREE.PlaneGeometry(0.63, 0.35), screen, [seatX, 1.1, -0.302], k.parent, false);
  if (key) interior.screens.set(key, screen);
  // On the far half: an architect lamp, then a mix of mug, plant, books or a closed laptop.
  const far = -seatX;
  const lampX = far + side * 0.3;
  k.mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.025, 18), metal, [lampX, DESK_H + 0.04, -0.38]);
  const low = k.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6), metal, [lampX, DESK_H + 0.24, -0.33]); low.rotation.x = 0.35;
  const high = k.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), metal, [lampX, DESK_H + 0.5, -0.17]); high.rotation.x = -1.1;
  const hood = k.mesh(new THREE.ConeGeometry(0.085, 0.14, 18, 1, true), k.material(p.metal, { side: THREE.DoubleSide, roughness: 0.35, metalness: 0.5 }), [lampX, DESK_H + 0.48, -0.02], k.parent, false);
  hood.rotation.x = 0.5;
  const bulb = k.material(p.lamp, { emissive: color(p.lamp), emissiveIntensity: 0 });
  k.mesh(new THREE.SphereGeometry(0.03, 10, 8), bulb, [lampX, DESK_H + 0.43, 0.0], k.parent, false);
  const light = s.lit.count < 7 ? new THREE.PointLight(color(p.lamp), 0, 2.4, 1.6) : undefined;
  if (light) { s.lit.count++; light.position.set(lampX, DESK_H + 0.35, 0.05); k.parent.add(light); }
  interior.lamps.push({ shade: bulb, light, power: 2.2 });
  k.mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.1, 16), k.material(owner ?? p.tee, { roughness: 0.4 }), [far - side * 0.15, DESK_H + 0.08, -0.0]);
  const pick = hash(seed);
  if (pick < 0.34) {
    k.mesh(k.box(0.34, 0.018, 0.24, 0.008), k.material(shade(p.metal, 1.6), { metalness: 0.6, roughness: 0.3 }), [far - side * 0.05, DESK_H + 0.04, -0.25]).rotation.y = 0.15 * side;
  } else if (pick < 0.67) {
    k.mesh(k.box(0.26, 0.04, 0.2, 0.01), k.material(s.books[seed % s.books.length]!), [far - side * 0.05, DESK_H + 0.05, -0.25]).rotation.y = 0.2;
    k.mesh(k.box(0.22, 0.035, 0.17, 0.01), k.material(s.books[(seed + 3) % s.books.length]!), [far - side * 0.05, DESK_H + 0.088, -0.25]).rotation.y = -0.1;
  } else {
    k.mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 14), k.material(p.pot, { roughness: 0.45 }), [far - side * 0.05, DESK_H + 0.08, -0.3]);
    for (let i = 0; i < 4; i++) k.mesh(new THREE.IcosahedronGeometry(0.05 + hash(seed + i) * 0.02, 1), k.material(i % 2 ? p.leaf : p.plant, { roughness: 0.6 }), [far - side * 0.05 + Math.cos(i * 1.7) * 0.03, DESK_H + 0.18 + i * 0.03, -0.3 + Math.sin(i * 1.7) * 0.03]);
  }
  // The owner's color on a thin accent along the desk's front edge.
  if (owner) k.mesh(k.box(0.5, 0.02, 0.012, 0.005), k.material(owner, { emissive: color(owner), emissiveIntensity: 0.3 }), [seatX, DESK_H - 0.02, 0.24], k.parent, false);
}

/** An office chair whose backrest is toward +z (the agent faces -z, at the desk). */
function chair(k: Kit, s: Stock) {
  const { p } = s;
  const cushion = k.fabric(shade(p.metal, 1.3), { roughness: 0.9, sheen: 0.3 });
  k.mesh(k.box(0.5, 0.09, 0.48, 0.04), cushion, [0, 0.46, 0]);
  const back = k.mesh(k.box(0.46, 0.56, 0.07, 0.04), cushion, [0, 0.82, 0.26]); back.rotation.x = 0.1;
  for (const sx of [-0.27, 0.27]) {
    k.mesh(k.box(0.04, 0.03, 0.3, 0.012), s.metal, [sx, 0.63, 0.0]);
    k.mesh(new THREE.BoxGeometry(0.03, 0.16, 0.03), s.metal, [sx, 0.55, 0.06]);
  }
  k.mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8), s.metal, [0, 0.26, 0]);
  for (let i = 0; i < 5; i++) {
    const angle = i / 5 * Math.PI * 2;
    k.mesh(new THREE.BoxGeometry(0.26, 0.025, 0.035), s.metal, [Math.cos(angle) * 0.13, 0.07, Math.sin(angle) * 0.13]).rotation.y = -angle;
    k.mesh(new THREE.SphereGeometry(0.025, 8, 6), s.metal, [Math.cos(angle) * 0.25, 0.025, Math.sin(angle) * 0.25], k.parent, false);
  }
}
