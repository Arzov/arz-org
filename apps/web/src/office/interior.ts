/**
 * The office interior, built in three.js from the floor plan: a diorama room with thick walls, a plank floor, windows, wall
 * shelves, art, plants and warm lamps, and the furniture each object in the plan stands for. Everything set against a wall faces
 * into the room. Colors come from the palette (the `--office-*` tokens), so the same build serves light and dark.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Layout, OfficeObject } from './layout';
import type { Palette, RGB } from './palette';

export const WALL_H = 2.6;
const WALL_T = 0.22;

export interface Interior {
  /** Each wall with its outward normal: only walls on the far side of the camera are shown. */
  walls: { group: THREE.Group; normal: THREE.Vector3 }[];
  /** Each agent's monitor screen, lit while it works. */
  screens: Map<string, THREE.MeshStandardMaterial>;
  /** The approvals board's notes, reddened for clicks the person owes. */
  notes: THREE.Mesh[];
  /** Lamp shades or bulbs and their lights: lit in the dark theme. */
  lamps: { shade: THREE.MeshStandardMaterial; light?: THREE.PointLight }[];
  /** The code-like image a working monitor shows. */
  code: THREE.Texture | null;
}

export const color = ([r, g, b]: RGB) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
export const shade = ([r, g, b]: RGB, factor: number): RGB => [Math.round(Math.min(255, r * factor)), Math.round(Math.min(255, g * factor)), Math.round(Math.min(255, b * factor))];
export const mix = (a: RGB, b: RGB, t: number): RGB => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];

/** Small helpers bound to one parent group. */
class Kit {
  constructor(public parent: THREE.Object3D) {}
  material(rgb: RGB, extra: THREE.MeshStandardMaterialParameters = {}) { return new THREE.MeshStandardMaterial({ color: color(rgb), roughness: 0.8, metalness: 0, ...extra }); }
  mesh(geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], parent: THREE.Object3D = this.parent, shadow = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  box(w: number, h: number, d: number, radius = 0.02) { return new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, Math.min(w, h, d) * 0.45)); }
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

export function buildInterior(room: THREE.Group, layout: Layout, p: Palette, owners: Map<string, RGB>, dark: boolean): Interior {
  const kit = new Kit(room);
  const interior: Interior = { walls: [], screens: new Map(), notes: [], lamps: [], code: codeTexture(p) };
  const { cols, rows } = layout;
  const metal = kit.material(p.ink, { roughness: 0.45, metalness: 0.35 });
  const wood = kit.material(p.wood, { roughness: 0.62 });
  const books = [mix(p.art, p.trim, 0.3), mix(p.agents[0]!, p.trim, 0.45), p.wood, mix(p.ok, p.trim, 0.4), p.face, mix(p.warn, p.trim, 0.4), shade(p.ink, 1.6)];

  // Base slab and plank floor.
  kit.mesh(kit.box(cols + WALL_T * 2, 0.36, rows + WALL_T * 2, 0.04), kit.material(shade(p.trim, dark ? 0.8 : 0.9)), [cols / 2, -0.2, rows / 2]);
  planks(kit, cols, rows, p);

  // Walls: the two far ones show at a time; each has a thick cut edge like a diorama.
  const wallMaterial = kit.material(p.wall, { roughness: 0.95 }), cap = kit.material(shade(p.wall, dark ? 0.8 : 0.88));
  const wall = (normal: THREE.Vector3, along: 'x' | 'z', at: number, length: number, inward: 1 | -1, dress: (on: Wall) => void) => {
    const group = new THREE.Group();
    const center = along === 'x' ? [length / 2, WALL_H / 2, at - inward * WALL_T / 2] : [at - inward * WALL_T / 2, WALL_H / 2, length / 2];
    const size = along === 'x' ? [length + WALL_T * 2, WALL_H, WALL_T] : [WALL_T, WALL_H, length + WALL_T * 2];
    kit.mesh(new THREE.BoxGeometry(size[0]!, size[1]!, size[2]!), wallMaterial, center as [number, number, number], group);
    kit.mesh(new THREE.BoxGeometry(size[0]! + 0.01, 0.04, size[2]! + 0.01), cap, [center[0]!, WALL_H + 0.02, center[2]!], group, false);
    const on = new Wall(kit, group, along, at, inward);
    on.strip(0, length, 0.12, 0.05, 0.04, kit.material(shade(p.wall, 0.8)));
    dress(on);
    room.add(group);
    interior.walls.push({ group, normal });
  };
  const glass = kit.material(p.window, { roughness: 0.1, emissive: color(p.window), emissiveIntensity: dark ? 0.9 : 0.75 });
  const frame = kit.material(p.ink, { roughness: 0.5, metalness: 0.3 });
  const board = layout.objects.find(object => object.kind === 'board')!;
  const bar = layout.objects.find(object => object.kind === 'bar')!;
  const sofa = layout.objects.find(object => object.kind === 'sofa');

  wall(new THREE.Vector3(0, 0, -1), 'x', 0, cols, 1, on => {
    // A tall gridded window between the shelf corner and the board, art beside it, shelves over the coffee bar.
    const width = Math.min(2.4, board.x - 2.2);
    if (width > 1) on.window(1.6 + width / 2, width, 1.5, 0.75, glass, frame);
    on.art(board.x - 0.55, 1.6, 0.55, 0.7, p, 0);
    on.board(board.x + 1.5, p, interior);
    on.shelf(bar.x + 1, 1.9, 1.8, p, books, interior, dark, true);
    on.shelf(bar.x + 1, 1.45, 1.8, p, books, interior, dark, false);
  });
  wall(new THREE.Vector3(-1, 0, 0), 'z', 0, rows, 1, on => {
    // Above the sofa: two framed pieces and a sconce on each side; a clock above the bookshelf.
    if (sofa) {
      on.art(sofa.y + 0.9, 1.65, 0.7, 0.55, p, 1);
      on.art(sofa.y + 2.05, 1.7, 0.5, 0.65, p, 2);
    }
    on.clock(2, 2.15, p);
    on.shelf(5.3, 1.75, 1.6, p, books, interior, dark, false);
  });
  wall(new THREE.Vector3(0, 0, 1), 'x', rows, cols, -1, on => { on.window(cols / 2, 2.4, 1.5, 0.75, glass, frame); });
  wall(new THREE.Vector3(1, 0, 0), 'z', cols, rows, -1, on => { on.window(rows / 2, 2.4, 1.5, 0.75, glass, frame); });

  for (const object of layout.objects) furniture(kit, object, p, owners, interior, layout, metal, wood, books, dark);
  return interior;
}

/** Builders for things fixed to one wall. `inward` is the direction into the room along the wall's normal axis. */
class Wall {
  constructor(private kit: Kit, private group: THREE.Group, private along: 'x' | 'z', private at: number, private inward: 1 | -1) {}
  /** A point on the wall `out` units into the room, `offset` along it, at `height`. */
  place(offset: number, height: number, out: number): [number, number, number] {
    return this.along === 'x' ? [offset, height, this.at + this.inward * out] : [this.at + this.inward * out, height, offset];
  }
  /** A box flat on the wall: `w` along it, `h` tall, `d` deep. */
  geometry(w: number, h: number, d: number, radius = 0.015) { return this.along === 'x' ? this.kit.box(w, h, d, radius) : this.kit.box(d, h, w, radius); }
  strip(from: number, to: number, height: number, depth: number, y: number, material: THREE.Material) {
    this.kit.mesh(this.geometry(to - from, height, depth), material, this.place((from + to) / 2, y + height / 2, depth / 2), this.group, false);
  }
  window(center: number, width: number, height: number, bottom: number, glass: THREE.Material, frame: THREE.Material) {
    this.kit.mesh(this.geometry(width + 0.12, height + 0.12, 0.06), frame, this.place(center, bottom + height / 2, 0.02), this.group, false);
    this.kit.mesh(this.geometry(width, height, 0.02), glass, this.place(center, bottom + height / 2, 0.05), this.group, false);
    const panes = Math.max(2, Math.round(width / 0.6));
    for (let i = 1; i < panes; i++) this.kit.mesh(this.geometry(0.035, height, 0.04), frame, this.place(center - width / 2 + width * i / panes, bottom + height / 2, 0.06), this.group, false);
    for (const level of [1 / 3, 2 / 3]) this.kit.mesh(this.geometry(width, 0.035, 0.04), frame, this.place(center, bottom + height * level, 0.06), this.group, false);
    // A sill with a small plant on it.
    this.kit.mesh(this.geometry(width + 0.2, 0.04, 0.16), frame, this.place(center, bottom - 0.02, 0.08), this.group);
  }
  art(center: number, height: number, w: number, h: number, p: Palette, variant: number) {
    this.kit.mesh(this.geometry(w, h, 0.04), this.kit.material(variant === 1 ? p.ink : p.wood), this.place(center, height, 0.02), this.group, false);
    this.kit.mesh(this.geometry(w - 0.08, h - 0.08, 0.02), this.kit.material(mix(p.face, p.wall, 0.25)), this.place(center, height, 0.045), this.group, false);
    // Calm abstract shapes, in the room's accents.
    const tones = [[p.art, mix(p.agents[0]!, p.trim, 0.3)], [mix(p.ok, p.trim, 0.3), p.wood], [p.ink, p.art]][variant % 3]!;
    this.kit.mesh(this.geometry(w * 0.45, h * 0.35, 0.02), this.kit.material(tones[0]!), this.place(center - w * 0.1, height + h * 0.12, 0.06), this.group, false);
    this.kit.mesh(new THREE.CircleGeometry(Math.min(w, h) * 0.16, 20), this.kit.material(tones[1]!), this.place(center + w * 0.15, height - h * 0.15, 0.062), this.group, false)
      .rotation.y = this.along === 'x' ? 0 : Math.PI / 2 * this.inward;
  }
  clock(center: number, height: number, p: Palette) {
    const face = this.kit.mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 24), this.kit.material(p.face), this.place(center, height, 0.03), this.group, false);
    if (this.along === 'x') face.rotation.x = Math.PI / 2; else face.rotation.z = Math.PI / 2;
    const rim = this.kit.mesh(new THREE.TorusGeometry(0.2, 0.02, 6, 24), this.kit.material(p.ink), this.place(center, height, 0.05), this.group, false);
    if (this.along === 'z') rim.rotation.y = Math.PI / 2;
    this.kit.mesh(this.geometry(0.02, 0.13, 0.015), this.kit.material(p.ink), this.place(center, height + 0.05, 0.06), this.group, false);
    this.kit.mesh(this.geometry(0.1, 0.02, 0.015), this.kit.material(p.ink), this.place(center + 0.04, height, 0.06), this.group, false);
  }
  /** The approvals board: a framed panel with notes in three columns. */
  board(center: number, p: Palette, interior: Interior) {
    this.kit.mesh(this.geometry(2.6, 1.25, 0.05), this.kit.material(p.ink, { roughness: 0.5 }), this.place(center, 1.45, 0.025), this.group, false);
    this.kit.mesh(this.geometry(2.48, 1.13, 0.02), this.kit.material(mix(p.face, p.wall, 0.15), { roughness: 0.6 }), this.place(center, 1.45, 0.055), this.group, false);
    for (let column = 0; column < 3; column++) {
      this.kit.mesh(this.geometry(0.5, 0.05, 0.015), this.kit.material(p.trim), this.place(center - 0.8 + column * 0.8, 1.9, 0.07), this.group, false);
      for (let row = 0; row < 3; row++) interior.notes.push(this.kit.mesh(this.geometry(0.34, 0.22, 0.02), this.kit.material(p.trim), this.place(center - 0.8 + column * 0.8, 1.68 - row * 0.3, 0.075), this.group, false));
    }
  }
  /** A floating wood shelf on black brackets, with books, a plant, jars; `lit` adds a warm strip light under it. */
  shelf(center: number, height: number, length: number, p: Palette, books: RGB[], interior: Interior, dark: boolean, lit: boolean) {
    const plank = this.kit.material(p.wood, { roughness: 0.6 }), iron = this.kit.material(p.ink, { roughness: 0.45, metalness: 0.35 });
    this.kit.mesh(this.geometry(length, 0.05, 0.28), plank, this.place(center, height, 0.14), this.group);
    for (const side of [-1, 1]) this.kit.mesh(this.geometry(0.03, 0.18, 0.24), iron, this.place(center + side * (length / 2 - 0.15), height - 0.11, 0.12), this.group, false);
    let offset = center - length / 2 + 0.1;
    let i = 0;
    while (offset < center - 0.15) {
      const w = 0.05 + (i % 3) * 0.015, h = 0.2 + ((i * 5) % 4) * 0.025;
      this.kit.mesh(this.geometry(w, h, 0.18), this.kit.material(books[(i + Math.round(center)) % books.length]!, { roughness: 0.85 }), this.place(offset + w / 2, height + 0.025 + h / 2, 0.14), this.group);
      offset += w + 0.008; i++;
    }
    // A potted plant and two jars on the other half.
    this.kit.mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.13, 12), this.kit.material(p.pot), this.place(center + 0.25, height + 0.09, 0.14), this.group);
    for (const [dx, dy, r] of [[0, 0.24, 0.1], [0.06, 0.32, 0.07], [-0.05, 0.3, 0.07]] as const)
      this.kit.mesh(new THREE.IcosahedronGeometry(r, 1), this.kit.material(dx ? p.leaf : p.plant, { flatShading: true }), this.place(center + 0.25 + dx, height + dy, 0.14), this.group);
    for (const dx of [0.55, 0.72]) this.kit.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 12), this.kit.material(mix(p.face, p.window, 0.3), { roughness: 0.2 }), this.place(center + dx, height + 0.085, 0.14), this.group);
    if (lit) {
      const strip = this.kit.material(p.lamp, { emissive: color(p.lamp), emissiveIntensity: 0 });
      this.kit.mesh(this.geometry(length - 0.2, 0.015, 0.03), strip, this.place(center, height - 0.035, 0.22), this.group, false);
      const light = new THREE.PointLight(color(p.lamp), 0, 3, 1.6);
      light.position.set(...this.place(center, height - 0.25, 0.35));
      this.group.add(light);
      interior.lamps.push({ shade: strip, light });
    }
    void dark;
  }
}

/** A plank floor: staggered boards in two tones with gentle variation, as one instanced mesh. */
function planks(kit: Kit, cols: number, rows: number, p: Palette) {
  const width = 0.34, gap = 0.014, length = 2.2;
  const boards: { x: number; z: number; length: number }[] = [];
  for (let line = 0; line * width < rows; line++) {
    let x = -((line * 0.83) % length);
    const depth = Math.min(width, rows - line * width);
    while (x < cols) {
      const from = Math.max(0, x), to = Math.min(cols, x + length);
      if (to - from > 0.05) boards.push({ x: (from + to) / 2, z: line * width + depth / 2, length: to - from - gap });
      x += length;
    }
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.04, width - gap), kit.material([255, 255, 255], { roughness: 0.7 }), boards.length);
  const matrix = new THREE.Matrix4(), tint = new THREE.Color();
  boards.forEach((board, index) => {
    matrix.makeScale(board.length, 1, 1).setPosition(board.x, 0, board.z);
    mesh.setMatrixAt(index, matrix);
    const n = Math.abs(Math.sin(index * 12.9898) * 43758.5453) % 1;
    mesh.setColorAt(index, tint.copy(color(mix(p.floor, p['floor-alt'], n))));
  });
  mesh.receiveShadow = true;
  kit.parent.add(mesh);
}

function furniture(kit: Kit, object: OfficeObject, p: Palette, owners: Map<string, RGB>, interior: Interior, layout: Layout, metal: THREE.Material, wood: THREE.Material, books: RGB[], dark: boolean) {
  const { x, y, w, d } = object;
  void dark;
  switch (object.kind) {
    case 'desk': {
      const owner = object.owner ? owners.get(object.owner) : undefined;
      // A thick wood top on a black steel frame, a dark drawer unit on the right, the owner's color on a small accent.
      kit.mesh(kit.box(w - 0.08, 0.06, 0.82, 0.015), wood, [x + w / 2, 0.75, y + 0.5]);
      for (const side of [0.07, w - 0.07]) {
        kit.mesh(new THREE.BoxGeometry(0.04, 0.72, 0.04), metal, [x + side, 0.36, y + 0.16]);
        kit.mesh(new THREE.BoxGeometry(0.04, 0.72, 0.04), metal, [x + side, 0.36, y + 0.84]);
        kit.mesh(new THREE.BoxGeometry(0.04, 0.04, 0.68), metal, [x + side, 0.06, y + 0.5]);
      }
      const drawers = kit.material(shade(p.ink, 1.25), { roughness: 0.55 });
      kit.mesh(kit.box(0.46, 0.62, 0.72, 0.015), drawers, [x + w - 0.36, 0.38, y + 0.5]);
      for (const level of [0.2, 0.4, 0.6]) kit.mesh(new THREE.BoxGeometry(0.12, 0.02, 0.02), kit.material(p.trim, { metalness: 0.5, roughness: 0.4 }), [x + w - 0.36, level, y + 0.87], kit.parent, false);
      // Monitor near the front edge facing the seat (behind the desk), its back to the room; keyboard and mouse at the seat side.
      kit.mesh(kit.box(0.7, 0.42, 0.035, 0.012), metal, [x + 0.5, 1.06, y + 0.66]);
      kit.mesh(new THREE.BoxGeometry(0.05, 0.22, 0.05), metal, [x + 0.5, 0.88, y + 0.7]);
      kit.mesh(kit.box(0.26, 0.015, 0.16, 0.005), metal, [x + 0.5, 0.785, y + 0.72]);
      const screen = kit.material(p.screen, { roughness: 0.3, emissive: color([255, 255, 255]), emissiveIntensity: 0, emissiveMap: interior.code ?? undefined, map: interior.code ?? undefined });
      const panel = kit.mesh(new THREE.PlaneGeometry(0.64, 0.36), screen, [x + 0.5, 1.06, y + 0.64], kit.parent, false);
      panel.rotation.y = Math.PI;
      if (object.owner) interior.screens.set(object.owner, screen);
      kit.mesh(kit.box(0.46, 0.02, 0.15, 0.008), kit.material(shade(p.ink, 1.4)), [x + 0.5, 0.79, y + 0.3]);
      kit.mesh(kit.box(0.06, 0.02, 0.09, 0.01), kit.material(shade(p.ink, 1.4)), [x + 0.86, 0.79, y + 0.3]);
      // A mug, a notebook, a small plant and an industrial desk lamp; the first desks' lamps also light their surroundings.
      kit.mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.09, 14), kit.material(owner ?? p.face), [x + 1.05, 0.825, y + 0.55]);
      kit.mesh(kit.box(0.24, 0.025, 0.17, 0.006), kit.material(owner ? mix(owner, p.trim, 0.4) : p.art), [x + 1.3, 0.79, y + 0.3]).rotation.y = -0.25;
      kit.mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.1, 12), kit.material(p.pot), [x + 0.13, 0.83, y + 0.75]);
      kit.mesh(new THREE.IcosahedronGeometry(0.075, 1), kit.material(p.leaf, { flatShading: true }), [x + 0.13, 0.93, y + 0.75]);
      kit.mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.02, 14), metal, [x + 1.7, 0.79, y + 0.72]);
      const arm = kit.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 6), metal, [x + 1.68, 1.0, y + 0.63]); arm.rotation.x = -0.35;
      const hood = kit.mesh(new THREE.ConeGeometry(0.09, 0.12, 16, 1, true), kit.material(p.ink, { side: THREE.DoubleSide, roughness: 0.4, metalness: 0.3 }), [x + 1.66, 1.2, y + 0.53], kit.parent, false);
      hood.rotation.x = 0.7;
      const bulb = kit.material(p.lamp, { emissive: color(p.lamp), emissiveIntensity: 0 });
      kit.mesh(new THREE.SphereGeometry(0.032, 10, 8), bulb, [x + 1.655, 1.16, y + 0.5], kit.parent, false);
      const lit = [...layout.desks.keys()].indexOf(object.owner ?? '') < 6;
      const light = lit ? new THREE.PointLight(color(p.lamp), 0, 2.6, 1.7) : undefined;
      if (light) { light.position.set(x + 1.6, 1.05, y + 0.45); kit.parent.add(light); }
      interior.lamps.push({ shade: bulb, light });
      if (owner) kit.mesh(kit.box(0.35, 0.03, 0.02, 0.008), kit.material(owner, { emissive: color(owner), emissiveIntensity: 0.25 }), [x + w - 0.36, 0.67, y + 0.87], kit.parent, false);
      // Office chair behind the desk: seat, backrest toward the wall, armrests, a gas column and a five-arm base.
      const seat = [x + 0.5, y - 0.45] as const, fabric = kit.material(shade(p.ink, 1.35), { roughness: 0.9 });
      kit.mesh(kit.box(0.48, 0.08, 0.46, 0.04), fabric, [seat[0], 0.45, seat[1]]);
      kit.mesh(kit.box(0.46, 0.5, 0.07, 0.04), fabric, [seat[0], 0.76, seat[1] - 0.25]);
      for (const side of [-0.25, 0.25]) kit.mesh(kit.box(0.04, 0.03, 0.3, 0.012), metal, [seat[0] + side, 0.6, seat[1] - 0.02]);
      kit.mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8), metal, [seat[0], 0.25, seat[1]]);
      for (let i = 0; i < 5; i++) {
        const angle = i / 5 * Math.PI * 2, leg = kit.mesh(new THREE.BoxGeometry(0.26, 0.025, 0.035), metal, [seat[0] + Math.cos(angle) * 0.13, 0.05, seat[1] + Math.sin(angle) * 0.13]);
        leg.rotation.y = -angle;
      }
      break;
    }
    case 'bar': {
      // A wood cabinet against the back wall with a black top, an espresso machine, cups and a plant.
      kit.mesh(kit.box(w - 0.1, 0.86, 0.6, 0.02), wood, [x + w / 2, 0.43, y + 0.33]);
      kit.mesh(kit.box(w - 0.04, 0.04, 0.64, 0.01), kit.material(p.ink, { roughness: 0.35 }), [x + w / 2, 0.88, y + 0.33]);
      for (const door of [0.5, 1.5]) kit.mesh(new THREE.BoxGeometry(0.02, 0.5, 0.02), metal, [x + door + 0.3, 0.5, y + 0.64], kit.parent, false);
      kit.mesh(kit.box(0.36, 0.38, 0.32, 0.03), kit.material(shade(p.ink, 1.2), { metalness: 0.4, roughness: 0.35 }), [x + 0.5, 1.09, y + 0.28]);
      kit.mesh(kit.box(0.2, 0.06, 0.06, 0.01), kit.material(p.trim, { metalness: 0.6, roughness: 0.3 }), [x + 0.5, 1.02, y + 0.46]);
      kit.mesh(new THREE.SphereGeometry(0.02, 8, 6), kit.material(p.ok, { emissive: color(p.ok), emissiveIntensity: 0.8 }), [x + 0.62, 1.18, y + 0.45], kit.parent, false);
      for (const dx of [0.9, 1.05, 1.2]) kit.mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.08, 12), kit.material(p.face), [x + dx, 0.94, y + 0.42]);
      kit.mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.18, 12), kit.material(p.pot), [x + 1.6, 0.99, y + 0.3]);
      for (const [dx, dy, r] of [[0, 1.17, 0.12], [0.08, 1.27, 0.08], [-0.06, 1.25, 0.08]] as const) kit.mesh(new THREE.IcosahedronGeometry(r, 1), kit.material(dx ? p.leaf : p.plant, { flatShading: true }), [x + 1.6 + dx, dy, y + 0.3]);
      break;
    }
    case 'sofa': {
      // Along the left wall, back against it, facing the room (+x).
      const fabric = kit.material(p.fabric, { roughness: 0.95 }), cushion = kit.material(shade(p.fabric, 1.08), { roughness: 1 });
      kit.mesh(kit.box(0.82, 0.3, d - 0.1, 0.08), fabric, [x + 0.45, 0.23, y + d / 2]);
      kit.mesh(kit.box(0.24, 0.62, d - 0.1, 0.08), fabric, [x + 0.14, 0.5, y + d / 2]);
      for (const end of [y + 0.12, y + d - 0.12]) kit.mesh(kit.box(0.82, 0.46, 0.2, 0.08), fabric, [x + 0.45, 0.33, end]);
      for (let i = 0; i < d; i++) kit.mesh(kit.box(0.6, 0.11, 0.86, 0.05), cushion, [x + 0.52, 0.43, y + i + 0.5]);
      for (const [dz, tint] of [[0.55, p.art], [d - 0.55, p.lamp]] as const) kit.mesh(kit.box(0.12, 0.32, 0.34, 0.06), kit.material(tint, { roughness: 1 }), [x + 0.3, 0.62, y + dz]).rotation.x = dz < 1 ? 0.2 : -0.2;
      for (const end of [y + 0.1, y + d - 0.1]) kit.mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.08, 6), metal, [x + 0.8, 0.04, end]);
      break;
    }
    case 'armchair': {
      // Across the table from the sofa, facing it (-x): seat, back on the far side, arms.
      const fabric = kit.material(mix(p.wood, p.ink, 0.35), { roughness: 0.6 });
      kit.mesh(kit.box(0.72, 0.28, 0.74, 0.08), fabric, [x + 0.45, 0.28, y + 0.5]);
      kit.mesh(kit.box(0.2, 0.6, 0.74, 0.08), fabric, [x + 0.78, 0.52, y + 0.5]);
      for (const side of [y + 0.15, y + 0.85]) kit.mesh(kit.box(0.66, 0.36, 0.14, 0.06), fabric, [x + 0.48, 0.4, side]);
      kit.mesh(kit.box(0.5, 0.1, 0.56, 0.05), kit.material(shade(mix(p.wood, p.ink, 0.35), 1.15)), [x + 0.4, 0.46, y + 0.5]);
      kit.mesh(kit.box(0.1, 0.28, 0.3, 0.05), kit.material(p.face, { roughness: 1 }), [x + 0.66, 0.63, y + 0.5]).rotation.z = 0.15;
      break;
    }
    case 'table': {
      kit.mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 32), wood, [x + 0.5, 0.42, y + 0.5]);
      kit.mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.38, 10), metal, [x + 0.5, 0.2, y + 0.5]);
      kit.mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.025, 20), metal, [x + 0.5, 0.012, y + 0.5]);
      kit.mesh(kit.box(0.24, 0.04, 0.17, 0.008), kit.material(books[0]!), [x + 0.42, 0.465, y + 0.4]).rotation.y = 0.4;
      kit.mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.08, 12), kit.material(p.face), [x + 0.62, 0.485, y + 0.6]);
      break;
    }
    case 'rug': {
      kit.mesh(kit.box(w, 0.02, d, 0.01), kit.material(mix(p.fabric, p.ink, dark ? 0.35 : 0.55), { roughness: 1 }), [x + w / 2, 0.032, y + d / 2], kit.parent, false);
      kit.mesh(kit.box(w - 0.24, 0.024, d - 0.24, 0.01), kit.material(mix(p.fabric, p.ink, dark ? 0.2 : 0.4), { roughness: 1 }), [x + w / 2, 0.036, y + d / 2], kit.parent, false);
      break;
    }
    case 'shelf': {
      // An open steel shelf against the left wall: wood boards with books, boxes and a plant.
      for (const [dz, dx] of [[0.06, 0.06], [d - 0.06, 0.06], [0.06, 0.5], [d - 0.06, 0.5]] as const) kit.mesh(new THREE.BoxGeometry(0.035, 2.0, 0.035), metal, [x + dx, 1.0, y + dz]);
      for (let level = 0; level < 4; level++) {
        const h = 0.3 + level * 0.5;
        kit.mesh(kit.box(0.5, 0.04, d - 0.04, 0.01), wood, [x + 0.28, h, y + d / 2]);
        let z = y + 0.12, i = level * 3;
        const stop = y + (level % 2 ? d - 0.5 : d - 0.15);
        while (z < stop) {
          const t = 0.05 + (i % 3) * 0.02, h2 = 0.22 + ((i * 7) % 4) * 0.03;
          kit.mesh(kit.box(0.3, h2, t, 0.006), kit.material(books[i % books.length]!, { roughness: 0.85 }), [x + 0.3, h + 0.02 + h2 / 2, z + t / 2]);
          z += t + 0.01; i++;
        }
        if (level % 2) kit.mesh(kit.box(0.3, 0.2, 0.3, 0.02), kit.material(level === 1 ? p.wood : p.face), [x + 0.3, h + 0.12, y + d - 0.3]);
      }
      kit.mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.14, 12), kit.material(p.pot), [x + 0.3, 1.9, y + 0.5]);
      for (let i = 0; i < 4; i++) {
        const length = 0.3 + i * 0.1;
        kit.mesh(new THREE.BoxGeometry(0.015, length, 0.015), kit.material(shade(p.plant, 0.85)), [x + 0.48, 1.92 - length / 2, y + 0.38 + i * 0.08], kit.parent, false);
        for (let k = 0; k < 3; k++) kit.mesh(new THREE.IcosahedronGeometry(0.04, 0), kit.material(p.leaf, { flatShading: true }), [x + 0.49, 1.88 - k * length / 3, y + 0.38 + i * 0.08], kit.parent, false);
      }
      break;
    }
    case 'plant': {
      kit.mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.34, 14), kit.material(p.pot, { roughness: 0.7 }), [x + 0.5, 0.17, y + 0.5]);
      for (const [dx, dy, dz, r, tone] of [[0, 0.55, 0, 0.24, 0], [0.12, 0.74, 0.05, 0.18, 1], [-0.11, 0.7, -0.05, 0.18, 0], [0.02, 0.9, -0.02, 0.13, 1]] as const)
        kit.mesh(new THREE.IcosahedronGeometry(r, 1), kit.material(tone ? p.leaf : p.plant, { flatShading: true }), [x + 0.5 + dx, dy, y + 0.5 + dz]);
      break;
    }
    case 'monstera': {
      kit.mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.44, 16), kit.material(p.pot, { roughness: 0.7 }), [x + 0.5, 0.22, y + 0.5]);
      const leaf = kit.material(p.plant, { side: THREE.DoubleSide }), young = kit.material(p.leaf, { side: THREE.DoubleSide }), stem = kit.material(shade(p.plant, 0.8));
      for (let i = 0; i < 8; i++) {
        const angle = i / 8 * Math.PI * 2, tilt = 0.5 + (i % 3) * 0.18, height = 0.8 + (i % 4) * 0.2;
        const pivot = new THREE.Group(); pivot.position.set(x + 0.5, 0.44, y + 0.5); pivot.rotation.y = angle; kit.parent.add(pivot);
        const stalk = kit.mesh(new THREE.CylinderGeometry(0.01, 0.014, height, 5), stem, [0, height / 2, 0.1], pivot); stalk.rotation.x = tilt * 0.45;
        const blade = kit.mesh(new THREE.CircleGeometry(0.23, 9), i % 2 ? young : leaf, [0, height, 0.3 + tilt * 0.2], pivot); blade.rotation.set(-Math.PI / 2 + tilt, 0, i);
      }
      break;
    }
    case 'snake': {
      kit.mesh(kit.box(0.32, 0.34, 0.32, 0.04), kit.material(p.face, { roughness: 0.5 }), [x + 0.5, 0.17, y + 0.5]);
      for (let i = 0; i < 7; i++) {
        const h = 0.55 + (i * 37 % 5) * 0.09, a = i * 0.9;
        const blade = kit.mesh(new THREE.ConeGeometry(0.05, h, 4), kit.material(i % 2 ? p.leaf : p.plant), [x + 0.5 + Math.cos(a) * 0.07, 0.34 + h / 2, y + 0.5 + Math.sin(a) * 0.07]);
        blade.rotation.set(Math.sin(a) * 0.14, a, Math.cos(a) * 0.14); blade.scale.set(1, 1, 0.35);
      }
      break;
    }
    case 'lamp': {
      // An industrial floor lamp: weighted base, pole, a black dome over a warm bulb; lit at night.
      kit.mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 20), metal, [x + 0.5, 0.02, y + 0.5]);
      kit.mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.45, 8), metal, [x + 0.5, 0.74, y + 0.5]);
      kit.mesh(new THREE.ConeGeometry(0.2, 0.2, 20, 1, true), kit.material(p.ink, { side: THREE.DoubleSide, roughness: 0.4, metalness: 0.3 }), [x + 0.5, 1.55, y + 0.5], kit.parent, false);
      const bulb = kit.material(p.lamp, { emissive: color(p.lamp), emissiveIntensity: 0 });
      kit.mesh(new THREE.SphereGeometry(0.06, 12, 8), bulb, [x + 0.5, 1.46, y + 0.5], kit.parent, false);
      const light = new THREE.PointLight(color(p.lamp), 0, 6.5, 1.4);
      light.position.set(x + 0.5, 1.35, y + 0.5);
      kit.parent.add(light);
      interior.lamps.push({ shade: bulb, light });
      break;
    }
    case 'board': break; // Hung on its wall.
  }
}
