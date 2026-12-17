/** Articulated vinyl and felt mascots. All styles share the same pivots for walking, typing and waving. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { color, mix, shade, weave } from './interior';
import { avatars } from './avatars';
import type { Palette, RGB } from './palette';

const HIP = 0.3;
export const SEAT_LIFT = 0.14;
export const SIGN_Y = 1.63;
export const TAG_Y = 1.67;

export interface Figure {
  group: THREE.Group; body: THREE.Group; head: THREE.Group;
  armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group;
  eyes: THREE.Group[];
  paint: (palette: Palette, tint: RGB) => void;
}

type Point = [number, number, number];
const felt = (rgb: RGB) => new THREE.MeshPhysicalMaterial({
  color: color(rgb), roughness: 0.88, sheen: 0.85, sheenRoughness: 0.41, sheenColor: color(mix(rgb, [255, 255, 255], 0.25)),
  map: weave(), bumpMap: weave(), bumpScale: 0.82,
});
const vinyl = (rgb: RGB, roughness = 0.46) => new THREE.MeshStandardMaterial({ color: color(rgb), roughness });

function joint(parent: THREE.Group, ...position: Point) {
  const group = new THREE.Group();
  group.position.set(...position); parent.add(group);
  return group;
}

function part(parent: THREE.Group, mat: THREE.Material, pos: Point, geometry: THREE.BufferGeometry, cast = true) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...pos); mesh.castShadow = cast; mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function box(parent: THREE.Group, mat: THREE.Material, pos: Point, [w, h, d]: Point, radius: number) {
  return part(parent, mat, pos, new RoundedBoxGeometry(w, h, d, radius > 0.04 ? 2 : 1, radius));
}

/** Revolve a tailored profile. Subtle fluting makes the cuffs and scarf read as rib knit. */
function knit(parent: THREE.Group, mat: THREE.Material, pos: Point, profile: [number, number][], ribs = 0) {
  const shape = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), ribs ? ribs * 4 : 24);
  if (ribs) {
    const p = shape.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const r = 1 + 0.027 * Math.cos(Math.floor(i / profile.length) * Math.PI / 2);
      p.setXYZ(i, p.getX(i) * r, p.getY(i), p.getZ(i) * r);
    }
    shape.computeVertexNormals();
  }
  return part(parent, mat, pos, shape);
}

/** Tailor horizontal rings around a moving centerline. The front opening can flare independently
 * at each height, so the collar, hem and shoulders flow into the same piece of fabric. */
type Ring = [y: number, x: number, z: number, width: number, depth: number, opening?: number, tilt?: number];
function garment(parent: THREE.Group, mat: THREE.Material, rings: Ring[], segments = 28) {
  const geo = new THREE.LatheGeometry(rings.map(([y, , , w]) => new THREE.Vector2(w, y)), segments);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const [y, x, z, w, d, gap = 0, tilt = 0] = rings[i % rings.length];
    const u = Math.floor(i / rings.length) / segments;
    const a = gap + u * 2 * (Math.PI - gap);
    position.setXYZ(i, x + w * Math.sin(a), y + tilt * Math.cos(a), z + d * Math.cos(a));
    uv.setXY(i, u, (y - rings[0][0]) / (rings[rings.length - 1][0] - rings[0][0]));
  }
  geo.computeVertexNormals();
  return part(parent, mat, [0, 0, 0], geo);
}

let checkMap: THREE.Texture | undefined;
function checks() {
  if (checkMap) return checkMap;
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fffef6'; ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#f24a20a0';
  for (let x = 0; x < 512; x += 64) ctx.fillRect(x, 0, 13, 256);
  for (let y = 25; y < 256; y += 62) ctx.fillRect(0, y, 512, 15);
  checkMap = new THREE.CanvasTexture(canvas);
  checkMap.colorSpace = THREE.SRGBColorSpace;
  return checkMap;
}

function badge(parent: THREE.Group, mat: THREE.Material, shape: THREE.Shape, z: number, side: number, size: number, bevel: number) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: bevel, bevelSegments: 2, bevelSize: bevel, bevelThickness: bevel, curveSegments: 14,
  });
  const mesh = part(parent, mat, [0, 0, z], geo, false);
  mesh.scale.set(side * size, size, 1);
  return mesh;
}

function seam(parent: THREE.Group, mat: THREE.Material, points: Point[], radius: number) {
  const line = new THREE.CatmullRomCurve3(points.map(v => new THREE.Vector3(...v)));
  return part(parent, mat, [0, 0, 0], new THREE.TubeGeometry(line, 10, radius, 6), false);
}

/** Combine rigid parts in joint space. A moving hand or a blink stays independent, but details
 * like laces, buttons and headphone pads no longer take a draw call each, per pass, per agent. */
function assemble(root: THREE.Group, joints: THREE.Group[]) {
  const pivots = new Set(joints);
  const paintRuns: { colors: THREE.BufferAttribute; tint: THREE.Color; start: number; end: number }[] = [];
  const matte = vinyl([255, 255, 255]);
  const gloss = vinyl([255, 255, 255], 0.22);
  root.updateMatrixWorld(true);
  for (const pivot of joints) {
    const buckets = new Map<THREE.MeshStandardMaterial, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]>();
    const collect = (object: THREE.Object3D) => {
      if (object !== pivot && pivots.has(object as THREE.Group)) return;
      if (object instanceof THREE.Mesh) {
        const mat = object.material as THREE.MeshStandardMaterial;
        const surface = mat.map || mat.vertexColors ? mat : mat.roughness < 0.32 ? gloss : matte;
        if (!buckets.has(surface)) buckets.set(surface, []);
        buckets.get(surface)!.push(object);
      }
      object.children.forEach(collect);
    };
    collect(pivot);
    const inverse = pivot.matrixWorld.clone().invert();
    for (const [mat, parts] of buckets) {
      if (parts.length < 2) continue;
      const colored = mat === matte || mat === gloss;
      const geometries = parts.map(mesh => {
        mesh.removeFromParent();
        const geo = mesh.geometry;
        if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i));
        const transform = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
        // Mirrored lenses and frames lose their negative scale once baked into the joint.
        if (transform.determinant() < 0) {
          const indices = geo.index!.array;
          for (let i = 0; i < indices.length; i += 3) [indices[i], indices[i + 1]] = [indices[i + 1], indices[i]];
        }
        return geo.applyMatrix4(transform);
      });
      const merged = mergeGeometries(geometries);
      if (colored) {
        mat.vertexColors = true;
        const colors = new THREE.BufferAttribute(new Float32Array(merged.attributes.position.count * 3), 3);
        merged.setAttribute('color', colors);
        let start = 0;
        for (const mesh of parts) {
          const end = start + mesh.geometry.attributes.position.count;
          paintRuns.push({ colors, tint: mesh.material.color, start, end });
          start = end;
        }
      }
      part(pivot, mat, [0, 0, 0], merged);
    }
  }
  return () => {
    for (const { colors, tint, start, end } of paintRuns) {
      for (let i = start; i < end; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
      colors.needsUpdate = true;
    }
  };
}

/** Sculpt a smooth silhouette by changing the cross-section along the height of a sphere. */
function oval(parent: THREE.Group, mat: THREE.Material, pos: Point, radii: Point, sculpt?: (v: THREE.Vector3) => void) {
  const segments = Math.max(...radii) > 0.2 ? 32 : sculpt ? 20 : 14;
  const geometry = new THREE.SphereGeometry(1, segments, Math.round(segments * 0.7));
  if (sculpt) {
    const vertex = new THREE.Vector3(), points = geometry.attributes.position;
    for (let i = 0; i < points.count; i++) {
      vertex.fromBufferAttribute(points, i);
      sculpt(vertex);
      points.setXYZ(i, vertex.x, vertex.y, vertex.z);
    }
    geometry.computeVertexNormals();
  }
  const mesh = part(parent, mat, pos, geometry);
  mesh.scale.set(...radii);
  return mesh;
}

export function makeFigure(index: number, tint: RGB, palette: Palette): Figure {
  const { style, set } = avatars[index];
  const animal = style !== 'beanie' && style !== 'cap' && style !== 'pompom';
  const feline = style === 'cat';
  const group = new THREE.Group(), body = joint(group, 0, 0, 0), head = joint(body, 0, animal ? 0.762 : 0.833, 0.035);
  if (!animal) head.scale.setScalar(0.83);
  const eyes: THREE.Group[] = [];
  const jacket = felt(tint), hat = felt(palette.tee), scarf = felt(palette.art);
  jacket.side = THREE.DoubleSide;
  if (feline) {
    jacket.map = checks();
    scarf.roughness = 0.49;
    scarf.bumpScale = 0.24;
  }
  const skin = vinyl(palette.skins[0], feline ? 0.36 : 0.46), tee = vinyl(palette.tee), pants = vinyl(palette.pants);
  const accent = vinyl(palette.alert, 0.24), cup = vinyl(palette.glow, 0.3);
  const ink = vinyl([19, 18, 36], 0.33), lens = vinyl([13, 20, 34], 0.12), sole = vinyl(palette.sole);
  const iris = vinyl(feline ? [255, 117, 31] : [85, 218, 198], 0.28);
  const print = vinyl([245, 46, 42]), patchColor = vinyl(tint);
  const piping = vinyl(shade(tint, 0.69));
  const blush = vinyl([251, 119, 121]);

  function leg(side: number) {
    const hip = joint(body, side * 0.115, HIP, 0);
    hip.rotation.y = side * 0.12;
    knit(hip, pants, [0, 0, 0], [[0,-0.174],[0.068,-0.17],[0.077,-0.121],[0.101,-0.119],[0.103,-0.108],[0.094,-0.083],[0.09,0.022],[0.075,0.066],[0,0.09]]);
    const boot = joint(hip, 0, -0.3, 0);
    garment(boot, sole, [[0,0,0.039,0,0],[0,0,0.039,0.093,0.149],[0.008,0,0.039,0.106,0.159],[0.04,0,0.039,0.104,0.157],[0.05,0,0.039,0.09,0.142]]);
    garment(boot, ink, [[0.038,0,0.039,0.095,0.142],[0.074,0,0.039,0.093,0.14],[0.091,0,0.028,0.09,0.127],
      [0.119,0,0.006,0.082,0.1],[0.146,0,0,0.083,0.09],[0.156,0,0,0.063,0.072]]);
    if (animal) {
      knit(boot, ink, [0, 0.139, 0], [[0.08,-0.014],[0.093,-0.01],[0.094,0.017],[0.081,0.02]]);
      box(boot, accent, [0, 0.145, 0.094], [0.052, 0.019, 0.01], 0.004);
      oval(boot, accent, [side * 0.092, 0.066, 0.042], [0.008, 0.022, 0.022]);
    } else {
      oval(boot, tee, [0, 0.062, 0.113], [0.086, 0.04, 0.076]);
      seam(boot, tee, [[side * 0.09,0.089,0.049],[side * 0.096,0.067,0.012],[side * 0.079,0.103,-0.043]], 0.009);
    }
    for (const z of [0.092, 0.117, 0.142]) {
      const y = 0.191 - 0.63 * z;
      seam(boot, animal ? accent : tee, [[-0.054,y-0.024,z],[0,y,z],[0.054,y-0.024,z]], animal ? 0.01 : 0.006);
    }
    return hip;
  }
  const legL = leg(-1), legR = leg(1);

  // The tee flares below the open jacket. Round the shoulders out over a narrower waist.
  garment(body, feline ? ink : tee, [[0.216,0,0,0.12,0.10],[0.22,0,0,0.226,0.167],[0.239,0,0,0.228,0.171],[0.248,0,0,0.224,0.17],
    [0.395,0,0.012,0.191,0.167],[0.55,0,0.01,0.172,0.157],[0.69,0,0,0.18,0.144],[0.751,0,0,0.117,0.117],[0.78,0,0,0.101,0.102]]);
  if (!animal) oval(body, skin, [0,0.796,0.01], [0.103,0.129,0.103]);
  if (feline) {
    oval(body, print, [0,0.502,0.173], [0.074,0.069,0.009]);
    box(body, print, [0,0.453,0.18], [0.078,0.058,0.012], 0.006);
    for (const side of [-1,1]) {
      oval(body, ink, [side*0.036,0.501,0.183], [0.019,0.022,0.005]);
      box(body, ink, [side*0.013,0.43,0.187], [0.006,0.023,0.006], 0.002);
    }
    seam(body, skin, [[0,0.31,-0.108],[0.095,0.134,-0.222],[0.236,0.063,-0.23],[0.376,0.057,-0.173]], 0.05);
    oval(body, skin, [0.376,0.057,-0.173], [0.051,0.051,0.051]);
  }
  const coat: Ring[] = [
    [0.281,0,0,0.202,0.178,0.47],[0.282,0,0,0.243,0.206,0.42],[0.295,0,0,0.252,0.213,0.4],
    [0.325,0,0,0.25,0.214,0.39],[0.333,0,0,0.245,0.212,0.39],[0.348,0,0,0.259,0.22,0.39],
    [0.41,0,0.002,0.263,0.219,0.36],[0.525,0,0,0.226,0.201,0.33],[0.614,0,-0.009,0.221,0.197,0.33],
    [0.671,0,-0.016,0.246,0.199,0.37],
  ];
  if (animal) coat.push([0.718,0,-0.025,0.216,0.173,0.45],[0.75,0,-0.02,0.147,0.124,0.5]);
  else coat.push([0.723,0,-0.021,0.252,0.214,0.43],[0.79,0,-0.02,0.279,0.249,0.52],
    [0.862,0,-0.016,0.337,0.275,0.7,-0.035],[0.891,0,-0.016,0.339,0.274,0.72,-0.046],
    [0.902,0,-0.016,0.326,0.266,0.72,-0.05],[0.895,0,-0.016,0.298,0.245,0.72,-0.051]);
  garment(body, jacket, coat, 40);
  for (const side of [-1, 1]) {
    const edge = coat.map(([y, , z, w, d, gap = 0, tilt = 0]): Point => [side * w * Math.sin(gap), y + tilt * Math.cos(gap), z + d * Math.cos(gap)]);
    seam(body, animal ? sole : jacket, edge, animal ? 0.007 : 0.014);
    if (feline) {
      const zipper = new THREE.CatmullRomCurve3(edge.map(point => new THREE.Vector3(...point)));
      for (let i = 1; i <= 8; i++) {
        const tooth = zipper.getPointAt(i / 12);
        box(body, sole, [tooth.x, tooth.y, tooth.z + 0.006], [0.023,0.019,0.014], 0.003);
      }
    } else {
      box(body, style === 'beanie' ? print : accent, [0,0.55,0.171], [0.141,0.04,0.016], 0.007).rotation.z = side * 0.77;
    }
    seam(body, piping, [[side * 0.125,0.435,0.19],[side * 0.171,0.39,0.168],[side * 0.203,0.354,0.142]], 0.009);
    if (animal) {
      seam(body, scarf, [[side * 0.136,0.672,0.18],[side * 0.126,0.561,0.201],[side * 0.123,0.45,0.216]], 0.018);
      oval(body, accent, [side * 0.123,0.46,0.216], [0.032,0.024,0.026]);
      for (const dx of [-0.014,0.014]) oval(body, scarf, [side * 0.123 + dx,0.433,0.216], [0.014,0.025,0.014]);
    }
  }
  if (animal) {
    oval(body, jacket, [0,0.66,-0.123], [0.254,0.135,0.173]);
    const wrap = knit(body, scarf, [0,0.685,0], [[0.17,-0.085],[0.237,-0.092],[0.266,-0.078],[0.273,-0.047],[0.268,-0.018],
      [0.259,-0.012],[0.281,0.002],[0.29,0.048],[0.284,0.077],[0.264,0.09],[0.165,0.09]], 17);
    wrap.scale.z = 0.94; wrap.rotation.set(0.067,0,0.081);
  }
  function arm(side: number) {
    const pivot = joint(body, side * 0.203, animal ? 0.635 : 0.676, -0.017);
    // Broad dropped shoulder, compressed fold at the elbow, curved return toward the pockets.
    const sleeve: Ring[] = animal ? [
      [-0.3,0.126,0.099,0.075,0.07],[-0.282,0.126,0.096,0.115,0.11],[-0.276,0.127,0.094,0.127,0.121],
      [-0.264,0.128,0.09,0.129,0.122],[-0.23,0.127,0.073,0.128,0.121],[-0.177,0.119,0.04,0.12,0.117],
      [-0.11,0.093,0.012,0.115,0.116],[-0.055,0.064,0,0.119,0.114],
    ] : [
      [-0.325,0.037,0.138,0.065,0.069],[-0.314,0.055,0.132,0.093,0.099],[-0.297,0.079,0.113,0.109,0.119],
      [-0.275,0.096,0.098,0.118,0.139],[-0.247,0.104,0.082,0.129,0.151,0,0.006],
      [-0.218,0.11,0.063,0.131,0.157,0,0.012],[-0.195,0.112,0.05,0.13,0.155,0,0.021],
      [-0.171,0.111,0.035,0.124,0.137,0,0.032],[-0.15,0.105,0.019,0.113,0.114,0,0.028],
      [-0.144,0.104,0.013,0.12,0.122,0,0.024],[-0.131,0.101,0.01,0.128,0.135,0,0.019],
      [-0.113,0.096,0.003,0.13,0.133,0,0.011],[-0.085,0.084,0,0.128,0.126],[-0.041,0.057,0,0.124,0.115],
    ];
    sleeve.push([0.012,0.021,0,0.108,0.106],[0.049,-0.006,0,0.084,0.085],[0.068,-0.021,0,0.05,0.049],[0.077,-0.025,0,0,0]);
    const cloth = garment(pivot, jacket, sleeve, 24);
    cloth.scale.x = side;
    const cuff = joint(pivot, side * (animal ? 0.126 : 0.028), -0.301, animal ? 0.098 : 0.143);
    cuff.rotation.set(animal ? -0.17 : 0.25, 0, animal ? 0 : -side * 1.16);
    knit(cuff, jacket, [0,0,0], [[0.05,-0.034],[0.089,-0.033],[0.096,-0.024],[0.102,0.031],[0.071,0.04]], 14);
    oval(cuff, skin, [0,-0.062,animal ? 0 : -0.041], [0.072,0.064,0.071]);
    if (animal) {
      for (const x of [-0.037,0,0.037]) oval(cuff, skin, [x,-0.099,0.014], [0.028,0.037,0.044]);
      const patch = joint(pivot, side * 0.168,-0.13,0.12);
      patch.rotation.set(-0.54,side * 0.58,0);
      oval(patch, ink, [0,0,0], [0.066,0.062,0.029]);
      box(patch, ink, [0,-0.051,0], [0.069,0.067,0.045], 0.019);
      for (const x of [-0.029,0.029]) oval(patch, patchColor, [x,-0.003,0.026], [0.019,0.024,0.007]);
    }
    return pivot;
  }
  const armL = arm(-1), armR = arm(1);

  // Broad cheeks taper gently into the forehead. Keep small details proud of the curved face.
  oval(head, skin, [0, 0.252, 0], [animal ? 0.365 : 0.326, 0.293, 0.307], v => {
    v.x *= 1 - 0.12 * v.y; v.z *= 1 - 0.07 * v.y;
    v.y = Math.sign(v.y) * Math.abs(v.y) ** 0.85;
  });
  if (animal) {
    for (const side of [-1, 1]) {
      const ear = joint(head, side * 0.218, 0.49, -0.036);
      ear.rotation.z = -side * (feline ? 0.245 : 0.32);
      if (style === 'bear' || style === 'panda') {
        oval(ear, style === 'panda' ? ink : skin, [0, 0, 0], [0.132, 0.132, 0.088]);
        oval(ear, blush, [0, 0, 0.062], [0.079, 0.078, 0.029]);
      } else if (style === 'rabbit') {
        oval(ear, skin, [0, 0.067, 0], [0.091, 0.259, 0.074]);
        oval(ear, blush, [0, 0.09, 0.049], [0.055, 0.187, 0.032]);
      } else {
        const taper = (v: THREE.Vector3) => { v.x *= 1 - 0.64 * v.y; v.z *= 1 - 0.58 * v.y; };
        oval(ear, skin, [0, 0.036, 0], [0.137, feline ? 0.252 : 0.224, 0.093], taper);
        oval(ear, feline ? ink : accent, [0, 0.073, 0.053], [0.086, 0.152, 0.036], taper);
      }
      const eye = joint(head, side * 0.16, feline ? 0.199 : 0.237, 0.277);
      eye.rotation.y = side * 0.43; eyes.push(eye);
      if (feline) {
        const lid = new THREE.Shape();
        lid.moveTo(-0.119, 0.008); lid.lineTo(0.119, 0.1);
        lid.bezierCurveTo(0.15,-0.125,-0.072,-0.138,-0.119,0.008);
        badge(eye, ink, lid, 0.002, side, 1.04, 0.011);
        badge(eye, iris, lid, 0.021, side, 0.985, 0.004);
        const band = new THREE.Shape();
        band.moveTo(-0.117,0.008); band.lineTo(0.116,0.098); band.lineTo(0.119,0.055); band.lineTo(-0.098,-0.028);
        badge(eye, print, band, 0.03, side, 1, 0.001);
        oval(eye, lens, [side * 0.012, -0.002, 0.032], [0.034,0.073,0.011], v => {
          v.y = Math.min(v.y, 0.86 + side * v.x * 0.18);
        });
        box(head, accent, [0, 0.394, 0.276], [0.063, 0.213, 0.016], 0.008).rotation.set(-0.55, 0, side * 0.78);
        oval(head, skin, [side * 0.349, 0.318, 0.017], [0.059, 0.11, 0.069], v => {
          v.x *= 1 - v.y * 0.74; v.z *= 1 - v.y * 0.74;
        }).rotation.z = -side * 1.06;
      } else {
        eye.rotation.z = side * 0.15;
        if (style === 'panda') oval(eye, ink, [0, 0, -0.01], [0.138, 0.145, 0.043]);
        oval(eye, ink, [0, 0, 0], [0.103, 0.108, 0.039]);
        oval(eye, iris, [0, -0.004, 0.014], [0.089, 0.093, 0.038]);
        oval(eye, lens, [-side * 0.009, 0.003, 0.037], [0.05, 0.078, 0.024]);
        oval(eye, sole, [-0.021, 0.023, 0.058], [0.014, 0.016, 0.008]);
      }
    }
    const muzzle = joint(head, 0, feline ? 0.066 : 0.109, feline ? 0.246 : 0.259);
    oval(muzzle, tee, [0,0,0], [0.123,0.077,0.057], v => { v.x *= 1 - v.y * 0.39; });
    oval(muzzle, ink, [0,0.033,0.056], [0.027,0.016,0.012]);
    for (const side of [-1, 1]) box(muzzle, ink, [side * 0.017,-0.006,0.057], [0.041,0.008,0.008], 0.004).rotation.z = side * (feline ? -0.5 : 0.44);
  } else {
    oval(head, skin, [0, 0.093, 0.224], [0.153, 0.104, 0.099]);
    oval(head, skin, [0, 0.181, 0.316], [0.047, 0.036, 0.045]);
    seam(head, blush, [[-0.057, 0.106, 0.315], [0, 0.119, 0.322], [0.057, 0.106, 0.315]], 0.008);
    const profile = new THREE.Shape();
    profile.moveTo(-0.119, 0.032);
    profile.quadraticCurveTo(-0.043, 0.076, 0.151, 0.093);
    profile.lineTo(0.098, -0.063);
    profile.quadraticCurveTo(0.077, -0.083, -0.043, -0.077);
    profile.quadraticCurveTo(-0.115, -0.046, -0.119, 0.032);
    for (const side of [-1, 1]) {
      const glasses = joint(head, side * 0.144, 0.215, 0.312);
      glasses.rotation.set(-0.09, side * 0.42, 0);
      badge(glasses, accent, profile, 0, side, 1, 0.016);
      badge(glasses, lens, profile, 0.031, side, 0.81, 0.006);
      box(head, accent, [side * 0.304, 0.254, 0.15], [0.038, 0.065, 0.237], 0.018).rotation.y = -side * 0.32;
      const headphones = joint(head, side * 0.325, 0.203, 0);
      headphones.scale.setScalar(0.89);
      headphones.rotation.z = side * -Math.PI / 2;
      for (const [radius, y, mat] of [[0.123, 0, ink], [0.106, 0.044, cup], [0.077, 0.067, ink]] as const)
        part(headphones, mat, [0, y, 0], new THREE.CylinderGeometry(radius, radius, 0.048, 32));
      for (const angle of [-0.78, 0.78]) box(headphones, cup, [0, 0.093, 0], [0.081, 0.012, 0.024], 0.006).rotation.y = angle;
    }
    box(head, accent, [0, 0.234, 0.373], [0.094, 0.04, 0.036], 0.016);
    const crown = joint(head, 0, 0.419, -0.005);
    crown.rotation.x = -0.075;
    if (style === 'cap') {
      oval(crown, hat, [0, 0.014, 0], [0.364, 0.22, 0.336]);
      oval(crown, hat, [0, -0.046, 0.278], [0.301, 0.028, 0.213]);
      oval(crown, cup, [0, 0.232, 0], [0.032, 0.019, 0.032]);
    } else if (style === 'beanie') {
      // Soft felt brim, dipping over the ears, and a heavy fold hanging off the back.
      garment(crown, hat, [
        [-0.135,0,0,0.31,0.292,0,0.052],[-0.135,0,0,0.347,0.339,0,0.052],
        [-0.121,0,0,0.357,0.345,0,0.052],[-0.064,0,0,0.368,0.35,0,0.044],
        [0.013,0,-0.013,0.371,0.353,0,0.03],[0.064,0,-0.024,0.359,0.349,0,0.024],
        [0.085,0,-0.038,0.35,0.342,0,0.023],[0.101,0,-0.041,0.347,0.34,0,0.018],
        [0.124,-0.012,-0.071,0.346,0.359,0,0.047],[0.142,-0.029,-0.11,0.343,0.379,0,0.057],
        [0.162,-0.039,-0.123,0.339,0.383,0,0.058],[0.185,-0.043,-0.122,0.329,0.382,0,0.054],
        [0.216,-0.049,-0.109,0.312,0.357,0,0.049],[0.269,-0.047,-0.072,0.25,0.289,0,0.037],
        [0.315,-0.031,-0.04,0.162,0.192,0,0.019],[0.338,-0.018,-0.035,0.075,0.094],[0.344,0,-0.03,0,0],
      ], 44);
    } else {
      oval(crown, hat, [-0.019, 0.082, -0.016], [0.343, 0.221, 0.335], v => {
        const slouch = Math.max(0, v.y) ** 1.65;
        v.x -= 0.55 * slouch; v.z -= 0.37 * slouch;
        v.y += 0.07 * v.x;
      });
      knit(crown, hat, [0, 0, 0], [[0.26,-0.081],[0.33,-0.083],[0.353,-0.067],[0.364,-0.037],[0.367,0.018],[0.361,0.05],[0.347,0.07],[0.306,0.074]], 48).scale.z = 0.957;
      box(crown, accent, [0.187, 0.002, 0.303], [0.054, 0.067, 0.014], 0.006).rotation.y = 0.54;
      oval(crown, tee, [-0.15, 0.319, -0.1], [0.099, 0.099, 0.099]);
    }
  }

  const refresh = assemble(group, [body, head, armL, armR, legL, legR, ...eyes]);
  const paint = (p: Palette, jacketTint: RGB) => {
    const fur: RGB = feline ? [22, 25, 44] : style === 'fox' ? [235, 101, 45] : style === 'bear' ? [156, 95, 69] : p.tee;
    const hats = [p.tee, p.pants, p.agents[1], p.agents[3], p.agents[4]];
    const hatTint = hats[((style === 'beanie' ? 0 : style === 'cap' ? 1 : 2) + set * 2) % hats.length];
    const trim = p.agents[(set + 5) % p.agents.length];
    skin.color.copy(color(animal ? (set % 2 ? mix(fur, p.tee, 0.73) : fur) : p.skins[index % p.skins.length]));
    jacket.color = color(jacketTint); jacket.sheenColor = color(mix(jacketTint, p.tee, 0.26));
    piping.color.copy(color(shade(jacketTint, 0.68)));
    patchColor.color.copy(color(jacketTint));
    hat.color = color(hatTint); hat.sheenColor = color(mix(hatTint, p.tee, 0.26));
    scarf.color = color(style === 'fox' ? p.pants : trim); scarf.sheenColor = color(trim);
    tee.color.copy(color(p.tee)); sole.color.copy(color(p.sole)); pants.color.copy(color(p.pants));
    accent.color.copy(color(animal || set % 2 ? trim : style === 'beanie' ? p.alert : p.tee));
    cup.color.copy(color(style === 'beanie' ? [19, 131, 235] : shade(jacketTint, 0.85)));
    refresh();
  };
  paint(palette, tint);
  return { group, body, head, armL, armR, legL, legR, eyes, paint };
}
