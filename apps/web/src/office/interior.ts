/** A cutaway studio. Local +z is the front of a piece of furniture or the inside of a wall. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FACE, type Layout, type OfficeObject } from './layout';
import type { Palette, RGB } from './palette';

export const WALL_H = 3.65;
const THICK = 0.21;
export const SIT_IN = 0.27;
export interface Interior {
  walls: { group: THREE.Group; normal: THREE.Vector3 }[];
  screens: Map<string, THREE.MeshStandardMaterial>;
  notes: THREE.Mesh[];
  code: THREE.Texture;
  wallpaper: THREE.Texture;
}

export const color = ([r, g, b]: RGB) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
export const shade = (rgb: RGB, factor: number) => rgb.map(value => Math.round(Math.min(255, value * factor))) as RGB;
export const mix = (a: RGB, b: RGB, t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t)) as RGB;
const css = (rgb: RGB) => `rgb(${rgb.join(' ')})`;
const hash = (seed: number) => Math.abs(Math.sin(seed * 12.9898 + 78.233) * 43758.5453) % 1;

/** Paint only when building the room. No external assets or per-frame texture uploads. */
function paint(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

let grain: THREE.Texture | undefined;
export function grainTexture() {
  if (!grain) {
    const data = Uint8Array.from({ length: 128 * 128 }, (_, i) => 128 + (hash(i) - 0.5) * 90);
    grain = new THREE.DataTexture(data, 128, 128, THREE.RedFormat);
    grain.magFilter = THREE.LinearFilter; grain.generateMipmaps = true;
    grain.minFilter = THREE.LinearMipmapLinearFilter;
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    grain.needsUpdate = true;
  }
  return grain;
}

/** Layered fibres at different frequencies. A sample can cover a whole worktop without tiling. */
function oak() {
  return paint(768, 384, ctx => {
    const image = ctx.createImageData(768, 384);
    const bands = Array.from({ length: 512 }, (_, i) => hash(i) - 0.5);
    for (let y = 0; y < 384; y++) for (let x = 0; x < 768; x++) {
      const knot = Math.hypot((x - 252) * 0.28, y - 214);
      const wave = 48 + y + 4 * Math.sin(x * 0.014 + y * 0.035) + 9 * Math.sin(x * 0.005 + y * 0.018)
        + (y - 214) * 1.2 * Math.exp(-knot / 32);
      const value = 213 + 16 * Math.sin(wave * 0.29) + 10 * Math.sin(wave * 0.76)
        + 29 * bands[Math.floor(wave)] + 13 * (hash(x + y * 768) - 0.5) - 48 * Math.exp(-knot / 10);
      image.data.set([value, value, value, 255], (x + y * 768) * 4);
    }
    ctx.putImageData(image, 0, 0);
  });
}

/** A fine heathered textile. The broad threads survive mipmapping, the loops show up close. */
let textileMap: THREE.Texture | undefined;
export function weave() {
  return textileMap ??= paint(256, 256, ctx => {
    const pixels = ctx.createImageData(256, 256);
    for (let i = 0; i < 65536; i++) {
      const row = Math.floor(i / 256), x = i % 256;
      const thread = 212 + (hash(i) - 0.5) * 64 + (hash(row) - 0.5) * 22 + 15 * Math.cos((x + 0.5 * (row % 4)) * Math.PI / 2);
      pixels.data.set([thread, thread, thread, 255], i * 4);
    }
    ctx.putImageData(pixels, 0, 0);
  });
}

function plaster(p: Palette, length: number) {
  return paint(1024, 384, ctx => {
    const wash = ctx.createLinearGradient(0, 0, 0, 384);
    wash.addColorStop(0, css(p.wall)); wash.addColorStop(0.48, css(mix(p.wall, p.lamp, 0.11)));
    wash.addColorStop(1, css(shade(p.wall, 0.62)));
    ctx.fillStyle = wash; ctx.fillRect(0, 0, 1024, 384);
    const corner = ctx.createLinearGradient(0, 0, 1100 / length, 0);
    corner.addColorStop(0, '#44152855'); corner.addColorStop(1, '#44152800');
    ctx.fillStyle = corner; ctx.fillRect(0, 0, 1024, 384);
    for (let i = 0; i < 45000; i++) {
      ctx.fillStyle = i % 2 ? '#fffceb34' : '#71482c16';
      ctx.fillRect(hash(i) * 1024, hash(i * 3) * 384, 1.5, 1.5);
    }
  });
}

/** Staggered oak with a fine, slightly wavy grain and soft contact shadows. */
function parquet(layout: Layout, p: Palette, dark: boolean) {
  const { cols, rows } = layout;
  const scale = Math.min(160, 2048 / Math.max(cols, rows));
  return paint(cols * scale, rows * scale, ctx => {
    ctx.scale(scale, scale);
    ctx.fillStyle = css(shade(p['floor-alt'], 0.62)); ctx.fillRect(0, 0, cols, rows);
    for (let row = 0; row < rows * 3; row++) {
      const y = row / 3;
      for (let x = -hash(row) * 2; x < cols; x += 2.3) {
        const n = hash(row * 31 + x);
        ctx.fillStyle = css(shade(mix(p.floor, p['floor-alt'], n), 1 - n * 0.12));
        ctx.fillRect(x, y, 2.29, 0.325);
        for (let j = 0; j < 27; j++) {
          const v = y + hash(x + j) * 0.315;
          ctx.strokeStyle = j % 2 ? '#7224092a' : '#ffe9cc38'; ctx.lineWidth = 0.004 + hash(j) * 0.009;
          ctx.beginPath(); ctx.moveTo(x, v); ctx.bezierCurveTo(x + 1, v + 0.05 * n, x + 1.2, v - 0.06 * n, x + 2.29, v); ctx.stroke();
        }
      }
    }
    // Sun through the tall divided windows.
    ctx.save(); ctx.transform(1, -0.32, 0, 1, 0, 0);
    const light = ctx.createLinearGradient(0, 0, 5.5, 0);
    light.addColorStop(0, dark ? '#a5acff68' : '#fff6cdbc'); light.addColorStop(1, '#ffcd9300');
    ctx.filter = `blur(${scale * 0.045}px)`;
    ctx.fillStyle = light;
    for (let z = 0.6; z < rows; z += 1.1) {
      ctx.fillRect(0.8, z, 2.1, 1.02); ctx.fillRect(3, z, 2.5, 1.02);
    }
    ctx.restore();
    for (const { x, y, w, d, kind } of layout.objects) {
      if (kind === 'board') continue;
      ctx.save();
      ctx.translate(x + w / 2, y + d / 2);
      ctx.scale(w * 0.7 + 0.25, d * 0.7 + 0.25);
      const occlusion = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      occlusion.addColorStop(0, '#411531c9'); occlusion.addColorStop(1, '#4e1a2300');
      ctx.fillStyle = occlusion; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
    }
    for (const axis of ['x', 'z']) {
      const edge = ctx.createLinearGradient(0, 0, axis === 'x' ? 0.8 : 0, axis === 'z' ? 0.8 : 0);
      edge.addColorStop(0, '#461b2cac'); edge.addColorStop(1, '#461b2c00');
      ctx.fillStyle = edge; ctx.fillRect(0, 0, cols, rows);
    }
  });
}

function masonry(length: number, p: Palette, dark: boolean) {
  const columns = Math.round(length * 2);
  return paint(columns * 80, 640, ctx => {
    const clay = mix(p.art, p.ink, dark ? 0.53 : 0.31);
    ctx.fillStyle = css(mix(clay, p.wall, 0.38)); ctx.fillRect(0, 0, columns * 80, 640);
    for (let i = 0; i < 16; i++) for (let j = -1; j < columns; j++) {
      const x = j * 80 + (i % 2) * 40;
      ctx.fillStyle = css(shade(clay, 0.85 + hash(i * 31 + j) * 0.34));
      ctx.beginPath(); ctx.roundRect(x, i * 40, 77, 37, 4); ctx.fill();
      ctx.fillStyle = '#4a202338'; ctx.fillRect(x + 3, i * 40 + 34, 72, 3);
    }
  });
}

/** The skyline is painted continuously across the mullions, with lit windows at dusk. */
function view(p: Palette, dark: boolean, seed: number) {
  return paint(512, 512, ctx => {
    const sky = ctx.createLinearGradient(0, 0, 0, 440);
    sky.addColorStop(0, css(p.window)); sky.addColorStop(0.62, dark ? '#ad81cc' : '#ffe4cf'); sky.addColorStop(1, '#ffbf95');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#fff9df';
    if (seed === 0) { ctx.beginPath(); ctx.arc(320, 150, 49, 0, 2 * Math.PI); ctx.fill(); }
    if (dark) for (let i = 0; i < 38; i++) ctx.fillRect(hash(i) * 512, hash(i + 6) * 245, 2, 2);
    for (let layer = 0; layer < 2; layer++) {
      for (let i = 0; i < 11; i++) {
        const x = i * 52 - 25 * layer, y = 255 + layer * 110 + hash(i * 7 + seed * 29 + layer) * 125;
        ctx.fillStyle = dark ? (layer ? '#454574' : '#826fa6') : (layer ? '#8da6cd' : '#b6bbd9');
        ctx.fillRect(x, y, 54, 280); ctx.fillRect(x + 10, y - 8, 21, 9);
        ctx.fillStyle = dark ? '#ffdaa8' : '#fff8e9';
        for (let k = 0; k < 20; k++) if (hash(i * 41 + k) < 0.38) ctx.fillRect(x + (k % 3) * 14 + 6, y + Math.floor(k / 3) * 20 + 10, 6, 9);
      }
    }
  });
}

function textile(p: Palette) {
  return paint(512, 640, ctx => {
    ctx.fillStyle = css(mix(p.tee, p.wood, 0.23)); ctx.fillRect(0, 0, 512, 640);
    for (let i = 0; i < 8; i++) {
      ctx.strokeStyle = css([p.art, p.wood, p.fabric, p.ink][i % 4]);
      ctx.lineWidth = i % 2 ? 9 : 24;
      ctx.beginPath(); ctx.arc(i < 4 ? 50 : 462, i < 4 ? 200 : 440, 70 + (i % 4) * 34, 0, 2 * Math.PI); ctx.stroke();
    }
    ctx.strokeStyle = css(p.wood); ctx.lineWidth = 4; ctx.strokeRect(12, 12, 488, 616);
    // Soft contact under the sofa, armchair and coffee table.
    for (const [x, y, rx, ry] of [[458, 320, 139, 318], [188, 602, 119, 123], [188, 320, 110, 99], [469, 36, 84, 84]]) {
      ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry);
      const shadow = ctx.createRadialGradient(0, 0, 0.28, 0, 0, 1);
      shadow.addColorStop(0, '#431028bb'); shadow.addColorStop(1, '#43102800');
      ctx.fillStyle = shadow; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
    }
  });
}

function codeTexture(p: Palette) {
  return paint(128, 80, ctx => {
    ctx.fillStyle = css(p.screen); ctx.fillRect(0, 0, 128, 80);
    const tones = [p.glow, p.ok, p.warn, p.face, p.glow, p.art];
    for (let row = 0; row < 10; row++) {
      let x = 6 + (row % 3) * 6;
      for (let token = 0; token < 4; token++) {
        const w = 6 + ((row * 7 + token * 13) % 24);
        if (x + w > 122) break;
        ctx.fillStyle = css(tones[(row + token) % tones.length]); ctx.fillRect(x, 6 + row * 7, w, 3);
        x += w + 4;
      }
    }
  });
}

const material = (rgb: RGB, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color: color(rgb), roughness: 0.72, ...extra });
const cloth = (rgb: RGB) => new THREE.MeshPhysicalMaterial({
  color: color(rgb), roughness: 0.92, sheen: 0.53, sheenColor: color(rgb), map: weave(), bumpMap: weave(), bumpScale: 0.85,
});
type Point = [number, number, number];
class Kit {
  constructor(readonly group: THREE.Group) {}
  at(x: number, y: number, z: number, face = 0) {
    const group = new THREE.Group();
    group.position.set(x, y, z); group.rotation.y = face; this.group.add(group);
    return new Kit(group);
  }
  mesh(geo: THREE.BufferGeometry, mat: THREE.Material, pos: Point, cast = true) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos); mesh.castShadow = cast; mesh.receiveShadow = true; this.group.add(mesh);
    return mesh;
  }
  box([w, h, d]: Point, mat: THREE.Material, pos: Point, r = 0, cast = true) {
    return this.mesh(r ? new RoundedBoxGeometry(w, h, d, r > 0.05 ? 3 : 1, r) : new THREE.BoxGeometry(w, h, d), mat, pos, cast);
  }
  drum(top: number, base: number, h: number, mat: THREE.Material, pos: Point) {
    return this.mesh(new THREE.CylinderGeometry(top, base, h, 32), mat, pos);
  }
  panel(w: number, h: number, mat: THREE.Material, pos: Point) {
    return this.mesh(new THREE.PlaneGeometry(w, h), mat, pos, false);
  }
  light(pos: Point, tint: RGB, power: number, reach: number) {
    const light = new THREE.PointLight(color(tint), power, reach, 1.5);
    light.position.set(...pos); this.group.add(light);
  }
}

/** Merge repeated static parts (books, leaves, chair legs…) per material. Walls stay independently switchable. */
function batch(root: THREE.Group) {
  const buckets = new Map<THREE.Material, THREE.Mesh[]>();
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh) || !node.castShadow) return;
    if (!buckets.has(node.material)) buckets.set(node.material, []);
    buckets.get(node.material)!.push(node);
  });
  for (const [mat, parts] of buckets) {
    if (parts.length < 3) continue;
    const shapes = parts.map(part => {
      const geo = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, part.matrixWorld));
      part.removeFromParent();
      return geo;
    });
    new Kit(root).mesh(mergeGeometries(shapes), mat, [0, 0, 0]);
  }
}

function stock(p: Palette, dark: boolean) {
  const shades = [p.art, p.fabric, p.tee, p.wood, p.ink, p.warn, p.glow];
  const timber = oak();
  const wallpaper = aurora();
  return {
    p, dark, wood: material(shade(p.wood, 1.18), { map: timber, bumpMap: timber, bumpScale: 0.28, roughness: 0.52 }),
    metal: material(p.metal, { metalness: 0.32, roughness: 0.38 }),
    cream: material(p.pot), walnut: material(shade(p.wood, 0.55)), brass: material(mix(p.wood, p.lamp, 0.5), { metalness: 0.45 }),
    lit: material(p.lamp, { emissive: color(p.lamp), emissiveIntensity: dark ? 2.1 : 0.8 }),
    leaves: [p.plant, p.leaf, mix(p.leaf, p.lamp, 0.27)].map(tone => material(tone, { side: THREE.DoubleSide })),
    books: shades.map(tone => material(tone)), upholstery: cloth(p.fabric), seat: cloth([55, 57, 87]),
    pad: cloth([74, 73, 98]), carpet: pile(), keyboard: material([255, 255, 255], { map: keys(p) }),
    wallpaper, display: material([255, 255, 255], { map: wallpaper, emissiveMap: wallpaper, emissive: color(p.tee), emissiveIntensity: 0.85 }),
    loungeLights: 0,
  };
}
type Stock = ReturnType<typeof stock>;

export function buildInterior(room: THREE.Group, layout: Layout, p: Palette, owners: Map<string, RGB>, dark: boolean): Interior {
  const k = new Kit(room), s = stock(p, dark), { cols, rows } = layout;
  const interior: Interior = { walls: [], screens: new Map(), notes: [], code: codeTexture(p), wallpaper: s.wallpaper };
  const floor = k.at(cols / 2, 0, rows / 2);
  // Feathered shadow beneath the miniature, following the footprint as it turns.
  const shadow = paint(512, 512, ctx => {
    ctx.shadowColor = '#08090c'; ctx.shadowBlur = 36; ctx.fillStyle = '#08090c'; ctx.fillRect(79, 79, 354, 354);
  });
  floor.panel(cols * 1.4, rows * 1.4, new THREE.MeshBasicMaterial({ map: shadow, transparent: true, opacity: 0.66, depthWrite: false }), [0.16, -0.42, 0.09]).rotation.x = -Math.PI / 2;
  floor.box([cols + 0.32, 0.17, rows + 0.32], s.walnut, [0, -0.32, 0], 0.045);
  floor.box([cols + 2 * THICK, 0.24, rows + 2 * THICK], material(p.trim), [0, -0.126, 0], 0.03);
  floor.panel(cols, rows, material([255, 255, 255], { map: parquet(layout, p, dark) }), [0, 0, 0]).rotation.x = -Math.PI / 2;
  for (const object of layout.objects) furniture(k, object, s, owners, interior);
  batch(room);

  function wall(x: number, z: number, face: number, length: number, brick: boolean) {
    const wall = k.at(x, 0, z, face);
    const surface = material([255, 255, 255], { map: brick ? masonry(length, p, dark) : plaster(p, length) });
    surface.bumpMap = surface.map; surface.bumpScale = brick ? 0.9 : 0.38;
    wall.box([length + THICK * 2, WALL_H, THICK], material(p.trim), [0, WALL_H / 2, -THICK / 2], 0.018, false);
    wall.panel(length, WALL_H - 0.025, surface, [0, WALL_H / 2, 0.002]);
    wall.box([length, 0.15, 0.05], s.walnut, [0, 0.075, 0.03]);
    if (face === FACE.right) {
      // On this wall local +x points toward the back. Fit windows between the media bays.
      let start = 0;
      for (const unit of layout.objects.filter(o => o.kind === 'console')) {
        windows(wall.at((length - start - unit.y) / 2, 0, 0), unit.y - start, s, start);
        television(wall.at(length / 2 - unit.y - unit.d / 2, 0, 0), s);
        start = unit.y + unit.d;
      }
      windows(wall.at(-start / 2, 0, 0), length - start, s, start);
    } else if (brick) windows(wall, length, s);
    else gallery(wall, length, s, interior, face === FACE.down);
    batch(wall.group);
    interior.walls.push({ group: wall.group, normal: new THREE.Vector3(-Math.sin(face), 0, -Math.cos(face)) });
  }
  wall(cols / 2, 0, FACE.down, cols, false);
  wall(0, rows / 2, FACE.right, rows, true);
  wall(cols / 2, rows, FACE.up, cols, false);
  wall(cols, rows / 2, FACE.left, rows, true);
  return interior;
}

function windows(k: Kit, length: number, s: Stock, start = 0) {
  const count = Math.max(1, Math.round(length / 3.8)), span = length / count, w = span - 0.74;
  for (let i = 0; i < count; i++) {
    const win = k.at((i + 0.5) * span - length / 2, 2.04, 0.05);
    win.box([w + 0.16, 2.53, 0.09], s.metal, [0, 0, 0], 0.02, false);
    const map = view(s.p, s.dark, start + i);
    const pane = material([255, 255, 255], { map, emissive: new THREE.Color(0xffffff), emissiveMap: map, emissiveIntensity: s.dark ? 0.72 : 0.6 });
    win.panel(w, 2.38, pane, [0, 0, 0.055]);
    for (const t of [-1, 1]) win.box([0.042, 2.41, 0.07], s.metal, [t * w / 6, 0, 0.08], 0, false);
    win.box([w, 0.045, 0.07], s.metal, [0, 0.49, 0.08], 0, false);
    win.box([w + 0.32, 0.105, 0.31], s.wood, [0, -1.28, 0.095], 0.022);
  }
}

function print(k: Kit, x: number, y: number, w: number, h: number, s: Stock, variant: number) {
  const { p } = s;
  k.box([w, h, 0.075], s.walnut, [x, y, 0.053], 0.015);
  const poster = paint(300, 360, ctx => {
    ctx.fillStyle = css(p.pot); ctx.fillRect(0, 0, 300, 360);
    ctx.beginPath(); ctx.rect(18, 18, 264, 324); ctx.clip();
    ctx.fillStyle = css(variant ? p.fabric : p.art); ctx.fillRect(0, 0, 300, 360);
    ctx.fillStyle = css(p.lamp); ctx.beginPath(); ctx.arc(variant ? 110 : 190, 116, 61, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = css([p.wood, variant ? p.art : p.fabric, p.ink][i]);
      ctx.beginPath(); ctx.moveTo(0, 380); ctx.lineTo(0, 185 + i * 50);
      ctx.bezierCurveTo(100, 45 + i * 95, 210, 340 - i * 48, 300, 140 + i * 76);
      ctx.lineTo(300, 380); ctx.fill();
    }
  });
  k.panel(w - 0.08, h - 0.08, material([255, 255, 255], { map: poster }), [x, y, 0.095]);
}

function gallery(k: Kit, length: number, s: Stock, interior: Interior, back: boolean) {
  const { p } = s, start = -length / 2;
  print(k, start + 1.31, 2.4, 1.19, 1.48, s, 0);
  print(k, start + 2.5, 2.25, 0.92, 1.16, s, 1);
  for (let x = start + 4.12; x < length / 2 - (back ? 4 : 1); x += 2) {
    k.box([1.8, 0.08, 0.34], s.wood, [x, 2.66, 0.19], 0.02);
    k.box([1.62, 0.025, 0.06], s.lit, [x, 2.61, 0.31], 0, false);
    books(k, s, x - 0.78, 2.7, 0.22, 8);
    plant(k.at(x + 0.46, 2.7, 0.18), s, 0.37);
  }
  if (back) {
    const x = length / 2 - 2.5;
    k.box([2.73, 1.49, 0.09], s.walnut, [x, 2.04, 0.065], 0.03);
    k.box([2.61, 1.37, 0.035], material(mix(p.wood, p.tee, 0.42)), [x, 2.04, 0.12]);
    for (let col = -1; col <= 1; col++) {
      k.box([0.47, 0.055, 0.02], s.walnut, [x + col * 0.79, 2.55, 0.16]);
      for (let row = 0; row < 3; row++) {
        const note = k.box([0.43, 0.25, 0.025], material(p.tee), [x + col * 0.79, 2.29 - row * 0.33, 0.16], 0.01);
        note.rotation.z = (hash(col * 3 + row) - 0.5) * 0.23; interior.notes.push(note);
        k.drum(0.022, 0.022, 0.025, s.brass, [note.position.x, note.position.y + 0.08, 0.185]).rotation.x = Math.PI / 2;
      }
    }
  }
  // Brass picture lights wash the wall and worktop rather than lighting each piece individually.
  for (const x of [start + 1.85, length / 2 - (back ? 2.5 : 1)]) {
    k.box([0.07, 0.08, 0.41], s.brass, [x, 3.31, 0.205]);
    k.box([1.15, 0.115, 0.18], s.brass, [x, 3.31, 0.42], 0.05);
    k.box([1.06, 0.04, 0.12], s.lit, [x, 3.25, 0.42]);
    k.light([x, 2.99, 0.6], p.lamp, s.dark ? 3.5 : 1.3, 3.6);
  }
}

function books(k: Kit, s: Stock, x: number, y: number, z: number, count: number) {
  for (let i = 0; i < count; i++) {
    const h = 0.24 + hash(y * 10 + i) * 0.15;
    k.box([0.087, h, 0.23], s.books[(i + Math.round(y * 13)) % s.books.length], [x + i * 0.098, y + h / 2, z], 0.007);
    k.box([0.064, 0.019, 0.01], s.cream, [x + i * 0.098, y + 0.08, z + 0.115]);
  }
}

/** Tapered, arching blades with a central fold, from a little succulent to a floor palm. */
function plant(k: Kit, s: Stock, size: number) {
  k.group.scale.setScalar(size);
  k.drum(0.23, 0.17, 0.39, s.cream, [0, 0.2, 0]);
  k.drum(0.24, 0.24, 0.05, s.cream, [0, 0.385, 0]);
  k.drum(0.216, 0.216, 0.02, s.walnut, [0, 0.406, 0]);
  for (let i = 0; i < 15; i++) {
    const pivot = k.at(0, 0.41, 0, i * 2.4);
    const height = 0.3 + i * 0.044, reach = 0.47 - i * 0.021 + hash(i) * 0.13;
    const blade = new THREE.PlaneGeometry(1, 1, 4, 12);
    const points = blade.attributes.position;
    for (let j = 0; j < points.count; j++) {
      const t = points.getY(j) + 0.5, across = points.getX(j);
      const width = Math.sin(t * Math.PI) ** 0.85 * (0.16 + 0.14 * hash(i * 7));
      points.setXYZ(j, across * width, height * t + Math.sin(Math.PI * t) * 0.26 + Math.abs(across) * width * 0.3, reach * t);
    }
    blade.computeVertexNormals();
    pivot.mesh(blade, s.leaves[i % 3], [0, 0, 0]);
  }
}

function mug(k: Kit, mat: THREE.Material, s: Stock, pos: Point) {
  const cup = k.at(...pos);
  cup.drum(0.061, 0.054, 0.125, mat, [0, 0.063, 0]);
  cup.drum(0.052, 0.052, 0.003, s.walnut, [0, 0.126, 0]);
  cup.mesh(new THREE.TorusGeometry(0.036, 0.009, 8, 20), mat, [0.06, 0.065, 0]);
}

/** A tiny sunset racer on the lounge TV. Drawn once, at the game's native pixel resolution. */
function racingScreen() {
  return paint(160, 90, ctx => {
    const sky = ctx.createLinearGradient(0, 0, 0, 52);
    sky.addColorStop(0, '#212256'); sky.addColorStop(0.55, '#9b56cc'); sky.addColorStop(1, '#ff856e');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 160, 90);
    ctx.fillStyle = '#ffedba';
    for (let i = 0; i < 42; i++) ctx.fillRect(Math.floor(hash(i) * 160), Math.floor(hash(i + 61) * 22), 1, 1);
    for (let y = -18; y < 18; y++) {
      if (y > 2 && y % 4 === 0) continue;
      const width = Math.round(Math.sqrt(324 - y*y));
      ctx.fillStyle = y < 0 ? '#ffe998' : '#ffb068';
      ctx.fillRect(84 - width, 32 + y, 2 * width, 1);
    }
    for (let x = 0; x < 160; x++) {
      const ridge = Math.round(34 + 7*Math.sin(x / 8) + 5*Math.sin(x / 3.4));
      ctx.fillStyle = '#583382'; ctx.fillRect(x, ridge, 1, 56);
      ctx.fillStyle = '#26224d'; ctx.fillRect(x, 40 + Math.floor(hash(Math.floor(x / 4)) * 10), 1, 50);
    }
    for (let i = 0; i < 42; i++) {
      const half = 3 + Math.floor(i * 1.65), center = 80 + Math.round(11 * Math.sin(i / 10));
      ctx.fillStyle = i % 7 === 0 ? '#de56b2' : '#712d89'; ctx.fillRect(0, 48 + i, 160, 1);
      ctx.fillStyle = i % 9 < 5 ? '#ff6184' : '#fff4da'; ctx.fillRect(center-half-3, 48+i, half*2+6, 1);
      ctx.fillStyle = '#27274e'; ctx.fillRect(center-half, 48+i, half*2, 1);
      if (i % 10 < 6) {
        ctx.fillStyle = '#7ee7fb';
        for (const side of [-1,1]) ctx.fillRect(center + side*Math.floor(half/2), 48+i, 2, 1);
      }
    }
    ctx.fillStyle = '#100f2d'; ctx.fillRect(60, 73, 40, 10);
    ctx.fillStyle = '#ff354e'; ctx.fillRect(61, 70, 38, 9); ctx.fillRect(66, 64, 28, 7);
    ctx.fillStyle = '#74e4ed'; ctx.fillRect(68, 65, 24, 5);
    ctx.fillStyle = '#ffe791'; ctx.fillRect(63, 73, 8, 3); ctx.fillRect(89, 73, 8, 3);
  });
}

/** The slatted panel and screen cut away with the wall when the camera rotates. */
function television(k: Kit, s: Stock) {
  k.box([3, 3.45, 0.08], s.walnut, [0, 1.8, 0.052], 0.018);
  for (let i = -9; i <= 9; i++)
    k.box([0.108, 3.4, 0.067], s.wood, [i * 0.156, 1.8, 0.107], 0.012);
  k.box([2.88, 0.065, 0.19], s.wood, [0, 3.45, 0.16], 0.015);
  k.box([2.76, 0.025, 0.05], s.lit, [0, 3.414, 0.2], 0, false);
  k.box([2.57, 1.49, 0.11], s.metal, [0, 1.92, 0.2], 0.05);
  k.panel(2.46, 1.384, new THREE.MeshBasicMaterial({ map: racingScreen(), toneMapped: false }), [0, 1.925, 0.258]);
  k.box([1.39, 0.11, 0.15], s.metal, [0, 0.99, 0.21], 0.04);
  k.box([0.039, 0.017, 0.01], s.lit, [0.56, 0.99, 0.287]);
}

function gameStation(k: Kit, s: Stock) {
  const { wood, walnut, cream, lit } = s;
  const shell = material([33,35,53], { roughness: 0.38 });
  for (const x of [-1.21, 1.21]) for (const z of [-0.22, 0.22])
    k.drum(0.052, 0.04, 0.2, walnut, [x, 0.12, z]);
  k.box([2.81,0.34,0.7], walnut, [0,0.34,0], 0.04);
  k.box([2.87,0.08,0.76], wood, [0,0.54,0], 0.02);
  k.box([0.98,0.245,0.03], shell, [0,0.34,0.35], 0.01);
  k.box([0.79,0.145,0.5], cream, [0,0.304,0.152], 0.035);
  k.box([0.75,0.042,0.024], shell, [0,0.32,0.399], 0.01);
  k.box([0.105,0.016,0.01], lit, [0.26,0.32,0.414]);
  plant(k.at(-1.1, 0.58, -0.055), s, 0.53);
  books(k, s, 0.72, 0.58, -0.038, 6);
  for (const side of [-1,1]) {
    k.box([0.86,0.275,0.035], wood, [side*0.945,0.34,0.356], 0.012);
    k.box([0.187,0.022,0.025], s.brass, [side*0.945,0.4,0.38], 0.006);
    const pad = k.at(side*0.335,0.66,0.073,side*0.23);
    pad.group.rotation.x = 0.16;
    const plastic = material(side < 0 ? [26,175,220] : [247,77,66], { roughness: 0.38 });
    pad.box([0.36,0.1,0.164],plastic,[0,0,0],0.05);
    for (const grip of [-1,1])
      pad.box([0.117,0.114,0.223],plastic,[grip*0.137,-0.003,0.049],0.058).rotation.y = grip*0.23;
    for (const turn of [0, Math.PI / 2]) pad.box([0.101,0.021,0.035],shell,[-0.112,0.056,0],0.006).rotation.y = turn;
    for (const x of [-1,1]) pad.drum(0.024,0.024,0.023,cream,[0.114+x*0.026,0.058,-x*0.019]);
  }
}

function furniture(root: Kit, object: OfficeObject, s: Stock, owners: Map<string, RGB>, interior: Interior) {
  const { x, y, w, d, face, kind, owner } = object;
  const k = root.at(x + w / 2, 0, y + d / 2, face);
  const { p, cream, wood, metal, walnut, brass } = s;
  switch (kind) {
    case 'board': break;
    case 'desk': workstation(k, s, interior, owner!, owners.get(owner!) ?? p.fabric); break;
    case 'rug':
      k.box([w - 0.22, 0.024, d - 0.22], cream, [0, 0.016, 0], 0.012, false);
      k.panel(w - 0.24, d - 0.24, material([255, 255, 255], { map: textile(p), bumpMap: grainTexture(), bumpScale: 0.2 }), [0, 0.03, 0]).rotation.x = -Math.PI / 2;
      break;
    case 'monstera': plant(k, s, 1.43); break;
    case 'plant': plant(k, s, 0.94); break;
    case 'console': gameStation(k, s); break;
    case 'lamp':
      k.drum(0.22, 0.25, 0.07, brass, [0.17, 0.07, 0]);
      k.drum(0.025, 0.025, 1.57, brass, [0.17, 0.85, 0]);
      k.drum(0.26, 0.35, 0.45, s.lit, [0.17, 1.68, 0]);
      k.drum(0.275, 0.275, 0.025, brass, [0.17, 1.9, 0]);
      if (s.loungeLights++ < 2) k.light([0.28, 1.46, 0], p.lamp, s.dark ? 3.2 : 1.25, 4);
      break;
    case 'table':
      k.drum(0.25, 0.34, 0.4, walnut, [0, 0.23, 0]);
      k.drum(0.54, 0.5, 0.09, wood, [0, 0.47, 0]);
      k.box([0.37, 0.055, 0.27], s.books[1], [-0.14, 0.54, 0.05], 0.01).rotation.y = 0.2;
      k.box([0.32, 0.04, 0.24], cream, [-0.12, 0.59, 0.05], 0.007).rotation.y = -0.12;
      mug(k, s.books[0], s, [0.2, 0.515, 0.15]);
      plant(k.at(0.08, 0.515, -0.23), s, 0.32);
      break;
    case 'sofa':
    case 'armchair': {
      const sofa = kind === 'sofa', length = sofa ? 3 : 1.15;
      const clothMat = sofa ? s.upholstery : cloth(p.art);
      k.box([length - 0.14, 0.16, 0.88], walnut, [0, 0.15, 0], 0.055);
      k.box([length, 0.27, 1], clothMat, [0, 0.29, 0], 0.11);
      k.box([length, 0.81, 0.28], clothMat, [0, 0.69, -0.39], 0.13).rotation.x = -0.1;
      for (const side of [-1, 1]) {
        k.box([0.21, 0.48, 1], clothMat, [side * (length / 2 - 0.1), 0.54, 0], 0.1);
        if (sofa) k.box([0.47, 0.46, 0.2], cloth(side < 0 ? p.lamp : p.art), [side * 1.02, 0.8, 0.02], 0.095).rotation.set(-0.33, -side * 0.4, side * 0.25);
      }
      if (sofa) {
        k.box([2.92, 0.095, 0.057], walnut, [0, 0.26, -0.514], 0.02);
        for (const x of [-0.43, 0.43])
          k.box([0.019, 0.64, 0.022], cloth(shade(p.fabric, 0.75)), [x, 0.727, -0.532], 0.009).rotation.x = -0.1;
      }
      const count = sofa ? 3 : 1, span = (length - 0.4) / count;
      for (let i = 0; i < count; i++) {
        const dx = (i - (count - 1) / 2) * span;
        k.box([span - 0.012, 0.19, 0.8], clothMat, [dx, 0.47, 0.1], 0.09);
        k.box([span - 0.012, 0.6, 0.23], clothMat, [dx, 0.82, -0.23], 0.1).rotation.x = -0.16;
      }
      break;
    }
    case 'bookcase':
      k.box([1.99, 2.09, 0.08], walnut, [0, 1.06, -0.45]);
      for (const side of [-0.96, 0.96]) k.box([0.075, 2.11, 0.56], wood, [side, 1.06, -0.21], 0.013);
      for (let i = 0; i <= 4; i++) {
        const h = 0.1 + i * 0.5;
        k.box([2, 0.066, 0.58], wood, [0, h, -0.21], 0.014);
        if (i === 4) break;
        books(k, s, -0.82, h + 0.035, -0.15, i % 2 ? 10 : 17);
        if (i % 2) k.box([0.53, 0.31, 0.4], cream, [0.51, h + 0.19, -0.19], 0.035);
      }
      break;
    case 'bar':
    case 'sideboard': {
      k.box([w - 0.04, 0.75, 0.61], walnut, [0, 0.4, -0.16], 0.02);
      for (let i = 0; i < w; i++) {
        const dx = i + 0.5 - w / 2;
        k.box([0.965, 0.69, 0.065], i % 2 ? wood : cream, [dx, 0.415, 0.17], 0.02);
        k.box([0.22, 0.03, 0.04], brass, [dx, 0.65, 0.22], 0.014);
      }
      k.box([w - 0.01, 0.075, 0.7], wood, [0, 0.81, -0.15], 0.018);
      if (kind === 'bar') {
        k.box([0.54, 0.55, 0.42], metal, [-0.49, 1.125, -0.22], 0.06);
        k.box([0.5, 0.14, 0.13], brass, [-0.49, 1.27, 0.02], 0.035);
        for (const x of [-0.62, -0.5, -0.38])
          k.drum(0.035, 0.035, 0.025, x === -0.5 ? s.lit : metal, [x,1.27,0.091]).rotation.x = Math.PI/2;
        k.drum(0.071,0.045,0.08,metal,[-0.49,1.166,0.073]);
        k.drum(0.116,0.086,0.134,walnut,[-0.51,1.455,-0.201]);
        k.drum(0.122,0.12,0.028,metal,[-0.51,1.53,-0.201]);
        k.box([0.52, 0.045, 0.28], metal, [-0.49, 0.87, 0.05], 0.015);
        mug(k, cream, s, [-0.49, 0.9, 0.09]);
        for (const dx of [0, 0.25]) mug(k, cream, s, [dx, 0.85, 0.055]);
      } else books(k, s, -w / 2 + 0.17, 0.85, -0.1, 6);
      plant(k.at(w / 2 - 0.32, 0.85, -0.18), s, 0.54);
      break;
    }
  }
}

function pile() {
  const map = paint(512, 512, ctx => {
    const falloff = ctx.createRadialGradient(256, 256, 10, 256, 256, 256);
    falloff.addColorStop(0, '#803021'); falloff.addColorStop(0.67, '#ef7715');
    falloff.addColorStop(0.96, '#ff951f'); falloff.addColorStop(1, '#ae451f');
    ctx.fillStyle = falloff; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 85000; i++) {
      ctx.fillStyle = i % 2 ? '#ffe18b65' : '#6c130768';
      ctx.fillRect(hash(i) * 512, hash(i + 97) * 512, 1.6, 1 + hash(i + 44) * 4);
    }
  });
  return material([255, 255, 255], { map, bumpMap: map, bumpScale: 1.4, roughness: 1 });
}

function keys(p: Palette) {
  return paint(384, 132, ctx => {
    ctx.fillStyle = css(p.metal); ctx.fillRect(0, 0, 384, 132);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 15; j++) {
      if (i === 4 && j > 3 && j < 10) continue;
      ctx.fillStyle = css(j === 0 && !i ? p.alert : j >= 13 ? p.fabric : i ? p.tee : p.glow);
      ctx.beginPath(); ctx.roundRect(6 + j * 25, 5 + i * 25, i === 4 && j === 3 ? 172 : 22, 21, 4); ctx.fill();
    }
  });
}

/** Reflected ribbons of light on the tablet, glass computer side and idle screens. */
function aurora() {
  return paint(384, 256, ctx => {
    ctx.fillStyle = '#120f2c'; ctx.fillRect(0, 0, 384, 256);
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 4; i++) {
      const glow = ctx.createRadialGradient(120 + i * 58, 188 - i * 36, 4, 120 + i * 58, 188 - i * 36, 126);
      glow.addColorStop(0, ['#4b38f7', '#b21774', '#e5410b', '#781ab8'][i]); glow.addColorStop(1, '#000000');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, 384, 256);
      ctx.strokeStyle = '#ffd6eeaf'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(210, 125, 142, 27 + 20 * i, -0.7, 0, Math.PI * 2); ctx.stroke();
    }
  });
}

function workstation(k: Kit, s: Stock, interior: Interior, key: string, tint: RGB) {
  const { p, wood, cream, metal, brass } = s;
  const seat = 0.5, accent = material(tint), station = interior.screens.size;
  k.box([1.975, 0.105, 0.932], wood, [0, 0.801, -0.05], 0.038);
  k.box([1.81, 0.147, 0.085], s.walnut, [0, 0.665, -0.368], 0.019);
  k.box([1.74, 0.017, 0.028], s.lit, [0, 0.736, -0.426], 0, false);
  for (const x of [-0.9, 0.9]) {
    for (const z of [-0.38, 0.3]) k.box([0.059, 0.8, 0.059], metal, [x, 0.4, z], 0.012);
    k.box([0.08, 0.05, 0.8], metal, [x, 0.04, -0.04], 0.013);
  }
  k.box([0.53, 0.63, 0.66], s.walnut, [-0.54, 0.405, -0.05], 0.025);
  for (const h of [0.21, 0.41, 0.61]) {
    k.box([0.505, 0.188, 0.025], wood, [-0.54, h, -0.385], 0.01);
    k.box([0.175, 0.025, 0.028], brass, [-0.54, h, -0.411], 0.01);
  }
  k.box([0.92, 0.014, 0.4], s.pad, [0.429, 0.862, 0.18], 0.006);
  k.box([0.49, 0.03, 0.17], metal, [seat, 0.884, 0.22], 0.012);
  k.panel(0.47, 0.156, s.keyboard, [seat, 0.9, 0.22]).rotation.x = -Math.PI / 2;
  k.mesh(new THREE.SphereGeometry(1, 16, 10), metal, [0.142, 0.884, 0.22]).scale.set(0.05, 0.036, 0.071);
  k.box([0.25, 0.021, 0.17], metal, [seat, 0.865, -0.21], 0.01);
  k.box([0.07, 0.28, 0.065], metal, [seat, 1, -0.22], 0.02);
  k.box([0.92, 0.505, 0.064], metal, [seat, 1.225, -0.19], 0.03);
  k.box([0.81, 0.398, 0.044], s.pad, [seat, 1.22, -0.225], 0.022);
  k.box([0.186, 0.018, 0.012], accent, [seat, 1.22, -0.249], 0.006);
  k.box([0.16, 0.05, 0.065], metal, [seat, 1.49, -0.18], 0.024);
  k.drum(0.017, 0.017, 0.012, s.brass, [seat, 1.49, -0.145]).rotation.x = Math.PI / 2;
  const screen = material(p.tee, { roughness: 0.25, map: s.wallpaper, emissiveMap: s.wallpaper });
  k.panel(0.86, 0.452, screen, [seat, 1.225, -0.156]);
  interior.screens.set(key, screen);
  mug(k, accent, s, [-0.13, 0.855, 0.17]);
  // Three repeatable accessory kits: illuminated tower, second display or a small library.
  if (station % 3 === 0) {
    k.box([0.4, 0.48, 0.37], cream, [-0.378, 1.095, -0.255], 0.062);
    k.box([0.36, 0.439, 0.034], metal, [-0.378, 1.09, -0.44], 0.017);
    k.panel(0.31, 0.385, s.display, [-0.378, 1.09, -0.458]).rotation.y = Math.PI;
    for (let i = 0; i < 5; i++) k.box([0.224, 0.005, 0.013], metal, [-0.378, 1.336, -0.34 + i * 0.041]);
    k.drum(0.019, 0.019, 0.015, s.lit, [-0.58, 1.2, -0.34]).rotation.z = Math.PI / 2;
  } else if (station % 3 === 1) {
    const tablet = k.at(-0.38, 0.866, -0.3, Math.PI + 0.24);
    tablet.box([0.485, 0.022, 0.254], metal, [0, 0, 0.009], 0.01);
    const lid = tablet.at(0, 0.14, -0.025);
    lid.group.rotation.x = -0.28;
    lid.box([0.49, 0.292, 0.032], metal, [0, 0, 0], 0.014);
    lid.panel(0.45, 0.258, s.display, [0, 0, 0.018]);
  } else {
    books(k, s, -0.54, 0.855, -0.26, 3);
    plant(k.at(-0.164, 0.855, -0.29), s, 0.33);
  }
  k.box([0.34, 0.044, 0.235], s.books[station % s.books.length], [-0.61, 0.88, 0.16], 0.008).rotation.y = 0.12;
  k.box([0.32, 0.026, 0.22], cream, [-0.6, 0.915, 0.16], 0.008).rotation.y = -0.1;
  k.drum(0.1, 0.12, 0.028, brass, [-0.79, 0.87, -0.27]);
  k.drum(0.016, 0.016, 0.55, brass, [-0.79, 1.15, -0.27]);
  k.box([0.03, 0.03, 0.34], brass, [-0.79, 1.415, -0.11]);
  k.drum(0.06, 0.14, 0.17, metal, [-0.79, 1.36, 0.055]);
  k.drum(0.128, 0.12, 0.027, s.lit, [-0.79, 1.27, 0.055]);
  if (station < 4) k.light([-0.79, 1.18, 0.06], p.lamp, s.dark ? 0.76 : 0.24, 1.65);

  const chair = k.at(seat, 0, 1 - SIT_IN);
  chair.mesh(new THREE.CircleGeometry(0.775, 64), s.carpet, [-0.14, 0.017, 0.04]).rotation.x = -Math.PI / 2;
  chair.box([0.71, 0.15, 0.65], s.seat, [0, 0.485, 0], 0.073);
  chair.mesh(new THREE.SphereGeometry(1, 28, 20), s.seat, [0, 0.868, 0.36]).scale.set(0.362, 0.38, 0.116);
  chair.mesh(new THREE.SphereGeometry(1, 16, 12), metal, [0, 0.8, 0.45]).scale.set(0.194, 0.206, 0.066);
  chair.box([0.077, 0.48, 0.07], metal, [0, 0.61, 0.407], 0.025).rotation.x = 0.28;
  for (const side of [-1, 1]) {
    chair.box([0.04, 0.223, 0.049], metal, [side * 0.367, 0.554, 0.001], 0.017);
    chair.box([0.089, 0.064, 0.285], s.seat, [side * 0.367, 0.668, 0.02], 0.03);
  }
  chair.drum(0.042, 0.045, 0.36, metal, [0, 0.27, 0]);
  for (let i = 0; i < 5; i++) {
    const spoke = chair.at(0, 0, 0, i * Math.PI * 0.4);
    spoke.box([0.044, 0.047, 0.33], metal, [0, 0.1, 0.15], 0.013);
    spoke.drum(0.045, 0.045, 0.045, metal, [0, 0.049, 0.3]).rotation.z = Math.PI / 2;
  }
}
