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
  grip: THREE.Vector3;
  paint: (palette: Palette, tint: RGB) => void;
}

/** An enamel mug with a dark rim and two curls of steam, fitted to the left hand. */
export function makeCoffee(figure: Figure) {
  const mug = joint(figure.body, 0, 0, 0);
  const enamel = vinyl([255,238,203],0.3), espresso = vinyl([66,36,25]);
  part(mug,enamel,[0,0,0],new THREE.CylinderGeometry(0.098,0.087,0.157,24));
  part(mug,espresso,[0,0.08,0],new THREE.CylinderGeometry(0.087,0.087,0.006,24));
  part(mug,enamel,[0,0.078,0],new THREE.TorusGeometry(0.094,0.008,6,24)).rotation.x = Math.PI/2;
  part(mug,enamel,[0,0,-0.102],new THREE.TorusGeometry(0.051,0.015,8,20)).rotation.y = Math.PI/2;
  const steam = joint(mug,0,0.081,0);
  const mist = new THREE.MeshBasicMaterial({ color: 0xfff9ea, transparent: true, opacity: 0.6, depthWrite: false });
  for (const x of [-0.032,0.032])
    seam(steam,mist,[[x,0.026,0],[x-0.015,0.068,0],[x+0.011,0.123,0],[x,0.163+x,0]],0.007);
  return { mug, steam };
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
        const surface = mat.map || mat.vertexColors || mat.metalness || mat.emissive.getHex() ? mat : mat.roughness < 0.32 ? gloss : matte;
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

const costumes = {
  bloom: { cloth: [206,26,41], gloves: [22,21,32], trousers: [43,34,55], shoes: [250,100,152], sole: [255,184,196], trim: [252,199,48] },
  snap: { cloth: [158,157,160], gloves: [245,138,170], trousers: [64,65,76], shoes: [26,25,35], sole: [141,218,94], trim: [239,237,228] },
  onyx: { cloth: [42,41,48], gloves: [39,36,40], trousers: [119,79,55], shoes: [29,26,33], sole: [49,45,46], trim: [122,111,107] },
  orbit: { cloth: [195,201,203], gloves: [238,232,208], trousers: [128,138,145], shoes: [233,230,216], sole: [121,115,105], trim: [200,141,61] },
  dusk: { cloth: [42,44,50], gloves: [29,27,30], trousers: [63,55,55], shoes: [52,42,38], sole: [33,30,29], trim: [155,124,84] },
} satisfies Record<string, Record<string, RGB>>;

function metal(rgb: RGB) {
  const material = vinyl(rgb, 0.33);
  material.metalness = 0.76;
  return material;
}

function flower(parent: THREE.Group, petals: THREE.Material, center: THREE.Material, pos: Point, size: number, turn: number) {
  const sprig = joint(parent, ...pos);
  sprig.rotation.y = turn;
  sprig.scale.setScalar(size);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4;
    oval(sprig, petals, [0.028*Math.sin(a),0.028*Math.cos(a),0], [0.016,0.026,0.009]).rotation.z = -a;
  }
  oval(sprig, center, [0,0,0.008], [0.016,0.016,0.009]);
}

/** A soft outer hood with a raised, elliptical roll around the face. */
function hood(head: THREE.Group, cloth: THREE.Material, edge: THREE.Material) {
  oval(head, cloth, [0,0.252,-0.055], [0.405,0.366,0.365], v => {
    v.x *= 1 - 0.14*v.y; v.z -= 0.19*Math.max(0,v.y)**2;
  });
  const rim = part(head, cloth, [0,0.235,0.137], new THREE.TorusGeometry(0.328,0.062,12,52));
  rim.scale.set(1.04,0.915,1.24);
  const piping = part(head, edge, [0,0.235,0.196], new THREE.TorusGeometry(0.309,0.009,6,48));
  piping.scale.set(1.04,0.915,1);
}

function bloom(head: THREE.Group, body: THREE.Group, eyes: THREE.Group[], cloth: THREE.Material) {
  const fur = vinyl([20,18,29],0.36), yellow = vinyl([255,197,18]), pink = vinyl([255,121,177]), ink = vinyl([9,8,15]);
  hood(head, cloth, pink);
  oval(head, fur, [0,0.232,0.118], [0.331,0.28,0.245], v => { v.x *= 1 - 0.17*v.y; });
  for (const side of [-1,1]) {
    const ear = joint(head, side*0.23,0.49,0.026);
    ear.rotation.z = -side*0.34;
    const taper = (v: THREE.Vector3) => { v.x *= 1-0.74*v.y; v.z *= 1-0.65*v.y; };
    oval(ear, fur, [0,0.04,0], [0.115,0.219,0.084], taper);
    oval(ear, vinyl([66,36,56]), [0,0.084,0.048], [0.072,0.133,0.036], taper);
    const eye = joint(head, side*0.145,0.214,0.341);
    eye.rotation.y = side*0.41; eyes.push(eye);
    const shape = new THREE.Shape();
    shape.moveTo(-0.109,0.008); shape.quadraticCurveTo(-0.018,0.033,0.114,0.095);
    shape.bezierCurveTo(0.112,-0.093,-0.064,-0.126,-0.109,0.008);
    badge(eye, ink, shape, 0, side, 1.09, 0.008);
    badge(eye, yellow, shape, 0.013, side, 1, 0.005);
    oval(eye, ink, [side*0.009,-0.007,0.023], [0.021,0.059,0.009]);
    seam(head, vinyl([147,100,117]), [[0,0.105,0.346],[side*0.027,0.094,0.337],[side*0.053,0.103,0.333]], 0.005);
    seam(body, pink, [[side*0.131,0.697,0.195],[side*0.102,0.572,0.218],[side*0.114,0.422+side*0.025,0.244]],0.015);
    oval(body, pink, [side*0.114,0.422+side*0.025,0.244], [0.024,0.03,0.023]);
    flower(head, yellow, ink, [side*0.339,0.312,0.213],0.85,side*0.42);
    flower(head, yellow, ink, [side*0.395,0.189,-0.079],1.27,side*1.58);
    flower(head, yellow, ink, [side*0.178,0.343,-0.373],1.25,side*2.7);
    flower(body, yellow, ink, [side*0.182,0.407+side*0.041,0.168],0.95,side*0.7);
  }
  oval(head, pink, [0,0.122,0.349], [0.02,0.011,0.01]);
  flower(head, yellow, ink, [-0.124,0.518,0.218],1.13,-0.32);
  flower(head, yellow, ink, [0.02,0.176,-0.415],1.05,Math.PI);
  flower(body, yellow, ink, [-0.017,0.536,0.215],0.94,0);
  seam(body, fur, [[0,0.318,-0.128],[0.18,0.16,-0.297],[0.39,0.184,-0.277],[0.474,0.313,-0.206]],0.043);
  oval(body, fur, [0.474,0.313,-0.206], [0.044,0.044,0.044]);
}

function snap(head: THREE.Group, body: THREE.Group, hand: THREE.Group, eyes: THREE.Group[], skin: THREE.Material, hat: RGB) {
  const cap = felt(hat), black = vinyl([25,22,32]), coral = vinyl([215,51,46]), cream = vinyl([248,238,208]);
  const alloy = metal([180,176,164]), glass = vinyl([12,26,41],0.09);
  oval(head, skin, [0,0.23,0], [0.354,0.293,0.312], v => { v.x *= 1-0.17*v.y; });
  for (const side of [-1,1]) {
    const ear = joint(head, side*0.332,0.326,-0.008);
    ear.rotation.z = side*0.26;
    const droop = (v: THREE.Vector3) => { v.x += side*(0.47-0.64*v.y*v.y); v.z -= 0.42*v.y; };
    oval(ear, skin, [0,-0.143,0], [0.106,0.253,0.093],droop);
    oval(ear, vinyl([209,73,119]), [side*0.01,-0.183,0.075], [0.062,0.167,0.033],droop);
    const eye = joint(head, side*0.146,0.192,0.283);
    eye.rotation.y = side*0.38; eyes.push(eye);
    oval(eye, black, [0,0,0], [0.064,0.082,0.027]);
    oval(eye, cream, [-0.016,0.025,0.026], [0.013,0.014,0.005]);
    oval(head, vinyl([239,91,129]), [side*0.226,0.124,0.217], [0.052,0.026,0.012]).rotation.y = side*0.72;
    seam(body, black, [[side*0.175,0.706,0.131],[side*0.155,0.607,0.185],[side*0.112,0.477,0.261]],0.017);
  }
  oval(head, vinyl([255,181,192]), [0,0.109,0.274], [0.1,0.066,0.055]);
  oval(head, black, [0,0.137,0.325], [0.037,0.023,0.018]);
  seam(head, black, [[-0.024,0.092,0.327],[0,0.087,0.33],[0.029,0.099,0.327]],0.006);
  const crown = joint(head,0,0.391,-0.013);
  crown.rotation.set(-0.11,0,-0.07);
  knit(crown, cap, [0,0,0], [[0.295,0],[0.352,0.04],[0.35,0.104],[0.316,0.187],[0.238,0.248],[0.124,0.281],[0,0.295]],48).scale.z = 0.95;
  knit(crown, cap, [0,0,0], [[0.28,-0.081],[0.349,-0.081],[0.371,-0.064],[0.377,0.042],[0.366,0.087],[0.331,0.095]],50).scale.z = 0.94;
  const label = joint(crown,0.183,0.002,0.316); label.rotation.y = 0.5;
  box(label, cream, [0,0,0], [0.09,0.077,0.012],0.005);
  for (const angle of [-0.8,0.8]) box(label, coral, [0,0,0.008], [0.059,0.015,0.008],0.003).rotation.z = angle;
  const camera = joint(body,0,0.447,0.263); camera.rotation.z = -0.09;
  box(camera, black, [0,0,0], [0.277,0.173,0.106],0.022);
  box(camera, alloy, [0,0.056,0], [0.28,0.052,0.111],0.011);
  box(camera, black, [-0.033,0.092,0], [0.102,0.055,0.081],0.014);
  box(camera, coral, [0.091,0.088,0], [0.044,0.021,0.041],0.009);
  for (const [z,radius,mat] of [[0.058,0.083,alloy],[0.077,0.071,black],[0.098,0.055,alloy],[0.103,0.046,glass]] as const)
    part(camera, mat, [-0.016,-0.011,z],new THREE.CylinderGeometry(radius,radius,0.031,28)).rotation.x = Math.PI/2;
  oval(camera, cream, [-0.031,0.005,0.119], [0.01,0.009,0.003]);
  const parcel = joint(hand,0.124,-0.409,0.179);
  box(parcel, coral, [0,0,0], [0.193,0.168,0.123],0.012);
  box(parcel, vinyl([249,75,56]), [0,0.062,0], [0.206,0.052,0.132],0.009);
  box(parcel, cream, [0,0,0], [0.032,0.18,0.137],0.004);
}

function onyx(head: THREE.Group, body: THREE.Group, cloth: THREE.Material) {
  const bone = vinyl([231,217,189]), black = vinyl([13,12,17]), horn = vinyl([45,38,44]), nickel = metal([194,183,165]);
  const aged = vinyl([119,100,87]), thread = vinyl([153,133,108]);
  hood(head, cloth, horn);
  oval(head, bone, [0,0.255,0.168], [0.315,0.269,0.184], v => { v.x *= 1 + Math.min(0,v.y)*0.23; });
  box(head, bone, [0,0.099,0.252], [0.316,0.189,0.149],0.071);
  for (const side of [-1,1]) {
    const base = joint(head,side*0.23,0.49,-0.023);
    base.scale.x = side;
    garment(base,horn,[[-0.042,0,0,0.109,0.095],[0.019,0.053,0,0.11,0.092],[0.07,0.105,0,0.085,0.082],
      [0.129,0.133,-0.009,0.051,0.059],[0.184,0.137,-0.018,0.028,0.029],[0.239,0.114,-0.021,0,0]]);
    oval(head, bone, [side*0.187,0.135,0.245], [0.071,0.053,0.051]);
    oval(head, black, [side*0.134,0.238,0.334], [0.108,0.118,0.033],v=>{v.x*=1+v.y*0.1;}).rotation.set(0.04,side*0.31,side*0.19);
    oval(head, black, [side*0.014,0.13,0.337], [0.017,0.032,0.011]).rotation.z = side*0.37;
    for (let i=0;i<3;i++) {
      const tooth = joint(head,side*(0.024+i*0.048),0.046+i*0.006,0.304-i*i*0.006);
      box(tooth,bone,[0,0,0],[0.044,0.084-i*0.008,0.054],0.019);
      if (i<2) box(tooth,aged,[side*0.023,-0.018,-0.007],[0.006,0.038,0.054],0.002);
    }
    const tear = joint(body,side*0.138,0.381+side*0.038,0.197);
    tear.rotation.set(0,side*0.49,side*0.46);
    oval(tear,black,[0,0,0],[0.062,0.011,0.01]);
    for (let i=-1;i<=1;i++) {
      box(tear,thread,[i*0.026,0,0.009],[0.007,0.038-i*0.007,0.006],0.003).rotation.z=0.22*i;
    }
  }
  seam(head, aged, [[-0.096,0.504,0.222],[-0.047,0.446,0.293],[-0.077,0.414,0.308],[-0.014,0.347,0.345]],0.005);
  seam(head, aged, [[-0.057,0.43,0.304],[-0.116,0.421,0.292],[-0.141,0.397,0.305]],0.003);
  seam(head, aged, [[0.242,0.245,0.29],[0.265,0.207,0.268],[0.25,0.186,0.273],[0.257,0.143,0.244]],0.004);
  for (let i=-8;i<=8;i++) {
    const a = i*0.163;
    const link = part(body,nickel,[0.205*Math.sin(a),0.714-0.192*Math.cos(a),0.127+0.115*Math.cos(a)],new THREE.TorusGeometry(0.023,0.007,6,14));
    link.rotation.set(0,i%2 ? 1.05 : 0,a,'ZXY');
    link.scale.x = 1.42;
  }
  part(body,nickel,[0,0.46,0.247],new THREE.TorusGeometry(0.049,0.012,8,22));
  for (const [x,y,w] of [[-0.056,0.302,0.061],[0.005,0.323,0.024],[0.103,0.278,0.032]]) {
    const rip = joint(body,x,y,0.219-1.42*x*x);
    rip.rotation.y=3.5*x;
    oval(rip,black,[0,0,0],[w,0.012,0.009]);
    seam(rip,aged,[[-w,0,0],[0,-0.014,0.004],[w,0,0]],0.004);
  }
}

let enamelMap: THREE.Texture | undefined;
function enamel(rgb: RGB) {
  if (!enamelMap) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,512,256);
    // A fixed seed keeps chips in the same places on the model and in its portrait.
    let seed = 75;
    const sample = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 190; i++) {
      const x = sample()*512, y = sample()*256;
      ctx.fillStyle = i % 3 ? '#79695899' : '#514e46ba';
      for (let j = 0; j < 5; j++) ctx.fillRect(x+sample()*5, y+sample()*4, 0.5+sample()*1.8, 0.5+sample()*1.8);
    }
    enamelMap = new THREE.CanvasTexture(canvas);
    enamelMap.colorSpace = THREE.SRGBColorSpace;
  }
  const paint = vinyl(rgb);
  paint.map = enamelMap;
  return paint;
}

function orbit(head: THREE.Group, body: THREE.Group, eyes: THREE.Group[], shell: THREE.Material) {
  const inset = vinyl([34,39,45]), gold = metal([234,170,69]), wear = vinyl([147,130,106]);
  const light = vinyl([255,187,24],0.18);
  light.emissive.setRGB(1,0.45,0.014); light.emissiveIntensity = 1.38;
  oval(head, shell, [0,0.241,0], [0.354,0.308,0.302],v=>{v.y=Math.sign(v.y)*Math.abs(v.y)**0.84;});
  oval(head, inset, [0,0.215,0.123], [0.33,0.239,0.226],v=>{v.x*=1-0.14*v.y;});
  for (const side of [-1,1]) {
    const ear = joint(head,side*0.145,0.469,0);
    ear.rotation.z = side<0 ? 0.17 : -0.72;
    ear.rotation.x = side<0 ? -0.09 : -0.38;
    if (side>0) ear.scale.y = 0.77;
    const taper = (v: THREE.Vector3) => { v.x*=1+v.y*0.27; v.y=Math.sign(v.y)*Math.abs(v.y)**0.84; };
    oval(ear, shell, [0,0.176,0], [0.091,0.245,0.072],taper);
    oval(ear, inset, [0,0.195,0.047], [0.057,0.192,0.032],taper);
    oval(ear, gold, [0,0.207,0.064], [0.044,0.162,0.018],taper);
    knit(ear, gold, [0,0.065,0], [[0.065,0],[0.085,0.009],[0.085,0.041],[0.067,0.044]]).scale.z=0.91;
    const earphone = joint(head,side*0.339,0.243,0.014);
    earphone.rotation.z = -side*Math.PI/2;
    for (const [y,r,m] of [[0,0.131,inset],[0.028,0.115,gold],[0.048,0.087,shell],[0.064,0.035,gold]] as const)
      part(earphone,m,[0,y,0],new THREE.CylinderGeometry(r,r,0.034,28));
    const eye = joint(head,side*0.142,0.235,0.325);
    eye.rotation.y = side*0.31; eyes.push(eye);
    oval(eye, gold, [0,0,0], [0.075,0.1,0.023]);
    oval(eye, light, [0,0,0.013], [0.06,0.085,0.021]);
    const plate = joint(head,side*0.176,0.077,0.235);
    plate.rotation.set(0.19,side*0.52,side*0.54);
    oval(plate, shell, [0,0,0], [0.133,0.073,0.044]);
    for (const x of [-0.027,0,0.027]) box(plate, inset, [x,0,0.044], [0.011,0.054,0.009],0.003).rotation.z=side*0.25;
    oval(plate,gold,[side*0.081,0,0.036],[0.014,0.014,0.007]);
    for (const delta of [0,0.029]) seam(head,wear,[[side*(0.204+delta),0.445,0.128],[side*(0.19+delta),0.423,0.178],[side*(0.159+delta),0.407,0.21]],0.004);
    seam(body,gold,[[side*0.173,0.657,0.153],[side*0.14,0.543,0.19],[side*0.096,0.432,0.217]],0.014);
  }
  box(head, shell, [0,0.058,0.273], [0.155,0.092,0.077],0.034);
  box(head, gold, [0,0.084,0.31], [0.065,0.024,0.015],0.007);
  box(body,shell,[0,0.5,0.211],[0.232,0.173,0.057],0.034);
  for (const [z,r,m] of [[0.244,0.076,inset],[0.254,0.063,gold],[0.264,0.035,light]] as const)
    part(body,m,[0,0.508,z],new THREE.CylinderGeometry(r,r,0.021,24)).rotation.x=Math.PI/2;
}

function dusk(head: THREE.Group, body: THREE.Group, cloth: THREE.Material, wrap: RGB) {
  const canvas = felt([81,78,76]), leather = vinyl([102,65,44]), scarf = felt(wrap), rope = vinyl([188,153,109]);
  const brass = metal([191,144,84]), voidFace = vinyl([6,5,10],1);
  hood(head,cloth,canvas);
  oval(head,voidFace,[0,0.23,0.102],[0.317,0.288,0.231]);
  // Overlapping linen strips follow the face, leaving a narrow, unlit slit.
  const linen = [felt([124,119,113]),felt([96,95,96]),felt([158,149,134])];
  for (const [y,tilt,i] of [[0.419,0.05,1],[0.368,-0.13,0],[0.319,-0.1,2],[0.161,0.091,1],[0.118,-0.11,0],[0.079,0.1,2]]) {
    const band = joint(head,0,y,0.11);
    band.rotation.z=tilt;
    const width = 0.335-1.25*(y-0.236)**2;
    knit(band,linen[i],[0,0,0],[[width-0.034,-0.047],[width,-0.041],[width+0.006,-0.02],[width,0.034],[width-0.028,0.046]]).scale.z=0.727;
  }
  for (const [y,tilt,m] of [[0.653,0.13,leather],[0.717,-0.1,scarf],[0.783,0.12,scarf]] as const) {
    knit(body,m,[0,y,0.058],[[0.207,-0.073],[0.293,-0.06],[0.328,-0.026],[0.322,0.032],[0.29,0.058],[0.183,0.063]]).rotation.z=tilt;
  }
  const flap = joint(body,-0.178,0.629,0.219); flap.rotation.z=-0.19;
  box(flap,scarf,[0,-0.115,0],[0.105,0.275,0.047],0.019);
  for (let i=-2;i<=2;i++) box(flap,rope,[i*0.02,-0.259,0],[0.009,0.038,0.013],0.004);
  knit(body,leather,[0,0.352,0],[[0.23,-0.046],[0.276,-0.042],[0.279,0.038],[0.223,0.042]]).scale.z=0.89;
  box(body,brass,[0,0.351,0.248],[0.107,0.083,0.026],0.01);
  box(body,leather,[0,0.351,0.259],[0.073,0.054,0.016],0.004);
  for (const side of [-1,1]) {
    const pouch = joint(body,side*0.166,0.32,0.206); pouch.rotation.set(0,side*0.52,-side*0.13);
    box(pouch,leather,[0,0,0],[0.145,0.166,0.068],0.022);
    box(pouch,canvas,[0,0.046,0.033],[0.15,0.077,0.034],0.015);
    oval(pouch,brass,[0,0.024,0.054],[0.014,0.014,0.007]);
    seam(body,rope,[[side*0.211,0.639,0.177],[side*0.132,0.476,0.203],[side*0.02,0.41,0.24],[-side*0.166,0.468,0.195]],0.012);
  }
}

export function makeFigure(index: number, tint: RGB, palette: Palette): Figure {
  const { style, set } = avatars[index];
  const costume = style === 'cat' || style === 'beanie' ? undefined : costumes[style];
  const animal = style !== 'beanie';
  const feline = style === 'cat';
  const group = new THREE.Group(), body = joint(group, 0, 0, 0), head = joint(body, 0, animal ? 0.762 : 0.833, 0.035);
  if (!animal) head.scale.setScalar(0.83);
  const eyes: THREE.Group[] = [];
  // Dye the fabric, keeping each character's signature materials and the original set intact.
  const dye = style === 'onyx' || style === 'dusk' ? shade(tint, 0.63) : tint;
  const shell = style === 'orbit' ? enamel(set ? tint : [235,233,221]) : undefined;
  const jacket = felt(costume ? (set ? mix(costume.cloth, dye, 0.9) : costume.cloth) : tint);
  const hat = felt(palette.tee), scarf = felt(palette.art);
  jacket.side = THREE.DoubleSide;
  if (feline) {
    jacket.map = checks();
    scarf.roughness = 0.49;
    scarf.bumpScale = 0.24;
  }
  const skin = vinyl(costume?.gloves ?? palette.skins[0], feline ? 0.36 : 0.46), tee = vinyl(palette.tee), pants = vinyl(costume?.trousers ?? palette.pants);
  const accent = vinyl(costume?.trim ?? palette.alert, 0.24), cup = vinyl(palette.glow, 0.3);
  const ink = vinyl([19, 18, 36], 0.33), lens = vinyl([13, 20, 34], 0.12), sole = vinyl(costume?.sole ?? palette.sole);
  const shoes = costume ? vinyl(costume.shoes) : ink;
  const iris = vinyl([255, 117, 31], 0.28);
  const print = vinyl([245, 46, 42]), patchColor = vinyl(costume?.trim ?? tint);
  const piping = vinyl(shade(tint, 0.69));
  const blush = vinyl([251, 119, 121]);

  function leg(side: number) {
    const hip = joint(body, side * 0.115, HIP, 0);
    hip.rotation.y = side * 0.12;
    knit(hip, pants, [0, 0, 0], [[0,-0.174],[0.068,-0.17],[0.077,-0.121],[0.101,-0.119],[0.103,-0.108],[0.094,-0.083],[0.09,0.022],[0.075,0.066],[0,0.09]]);
    const boot = joint(hip, 0, -0.3, 0);
    garment(boot, sole, [[0,0,0.039,0,0],[0,0,0.039,0.093,0.149],[0.008,0,0.039,0.106,0.159],[0.04,0,0.039,0.104,0.157],[0.05,0,0.039,0.09,0.142]]);
    garment(boot, shoes, [[0.038,0,0.039,0.095,0.142],[0.074,0,0.039,0.093,0.14],[0.091,0,0.028,0.09,0.127],
      [0.119,0,0.006,0.082,0.1],[0.146,0,0,0.083,0.09],[0.156,0,0,0.063,0.072]]);
    if (animal) {
      knit(boot, shoes, [0, 0.139, 0], [[0.08,-0.014],[0.093,-0.01],[0.094,0.017],[0.081,0.02]]);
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
  const armL = arm(-1), armR = arm(1);
  const grip = animal ? new THREE.Vector3(-0.126,-0.37,0.106) : new THREE.Vector3(0.012,-0.337,0.102);
  const rig = { group, body, head, armL, armR, legL, legR, eyes, grip };
  if (costume) {
    garment(body, jacket, [[0.243,0,0,0.132,0.124],[0.246,0,0,0.242,0.207],[0.261,0,0,0.257,0.217],
      [0.306,0,0,0.254,0.211],[0.332,0,0,0.271,0.228],[0.399,0,0,0.268,0.23],[0.537,0,0,0.241,0.209],
      [0.625,0,0,0.252,0.202],[0.694,0,-0.01,0.224,0.191],[0.753,0,0,0.151,0.148],[0.77,0,0,0,0]]);
    knit(body,jacket,[0,0.27,0],[[0.224,-0.029],[0.259,-0.021],[0.258,0.026],[0.228,0.03]],28).scale.z = 0.86;
    oval(body,jacket,[0,0.697,-0.106],[0.272,0.143,0.191]);
    knit(body,jacket,[0,0.691,0],[[0.193,-0.059],[0.269,-0.048],[0.277,0.021],[0.226,0.066],[0.145,0.061]],20).scale.z=0.93;
    switch (style) {
      case 'bloom': bloom(head,body,eyes,jacket); break;
      case 'snap': snap(head,body,armR,eyes,skin,set ? shade(tint, 0.77) : [30,29,37]); break;
      case 'onyx': onyx(head,body,jacket); break;
      case 'orbit': orbit(head,body,eyes,shell!); break;
      case 'dusk': dusk(head,body,jacket,set ? tint : [120,78,52]); break;
    }
    const paint = assemble(group, [body, head, armL, armR, legL, legR, ...eyes]);
    paint();
    return { ...rig, paint };
  }

  // The tee flares below the open jacket. Round the shoulders out over a narrower waist.
  garment(body, feline ? ink : tee, [[0.216,0,0,0.12,0.10],[0.22,0,0,0.226,0.167],[0.239,0,0,0.228,0.171],[0.248,0,0,0.224,0.17],
    [0.395,0,0.012,0.191,0.167],[0.55,0,0.01,0.172,0.157],[0.69,0,0,0.18,0.144],[0.751,0,0,0.117,0.117],[0.78,0,0,0.101,0.102]]);
  if (!animal) oval(body, skin, [0,0.796,0.01], [0.103,0.129,0.103]);
  if (feline) {
    knit(body,accent,[0,0.231,0],[[0.208,-0.015],[0.231,-0.012],[0.231,0.018],[0.22,0.025]],20).scale.z=0.764;
    for (const [y,mat] of [[0.593,sole],[0.53,vinyl([60,201,103])]] as const) {
      const pin = joint(body,0.169,y,0.136);
      pin.rotation.y = 0.79;
      oval(pin,mat,[0,0,0],[0.031,0.028,0.011]);
      for (const x of [-0.009,0.009]) oval(pin,ink,[x,0,0.011],[0.005,0.007,0.003]);
    }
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
      for (const y of [0.503,0.571]) {
        const loop = part(body,print,[side*0.038,y,0.173],new THREE.TorusGeometry(0.035,0.013,6,16));
        loop.scale.set(0.89,1,0.5);
      }
      box(body,print,[side*0.066,0.537,0.172],[0.022,0.155,0.01],0.004);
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
      if (shell) {
        oval(pivot,shell,[side*0.085,-0.069,0],[0.154,0.127,0.15]);
        knit(cuff,metal([217,165,72]),[0,0,0],[[0.086,-0.034],[0.102,-0.026],[0.104,0.024],[0.089,0.035]]);
        for (const y of [-0.082,-0.049]) box(pivot,accent,[side*0.089,y,0.15],[0.068,0.011,0.01],0.005);
      }
      if (style === 'onyx' || style === 'dusk') {
        for (let i=0;i<3;i++) {
          const wrap = knit(pivot,accent,[side*0.126,-0.218+i*0.036,0.069-i*0.019],[[0.102,-0.011],[0.132,-0.009],[0.132,0.011],[0.103,0.012]]);
          wrap.rotation.set(-0.36,0,side*(0.15-i*0.17));
        }
      }
      if (style === 'bloom') {
        flower(pivot,accent,ink,[side*0.081,-0.221,0.184],0.83,-side*0.28);
        flower(pivot,accent,ink,[side*0.204,-0.168,-0.045],1.05,side*2.31);
      }
      if (costume && style !== 'bloom') return pivot;
      const patch = joint(pivot, side * 0.168,-0.13,0.12);
      patch.rotation.set(-0.54,side * 0.58,0);
      oval(patch, ink, [0,0,0], [0.066,0.062,0.029]);
      box(patch, ink, [0,-0.051,0], [0.069,0.067,0.045], 0.019);
      for (const x of [-0.029,0.029]) oval(patch, patchColor, [x,-0.003,0.026], [0.019,0.024,0.007]);
      if (feline) {
        box(patch,accent,[0,-0.116,0.004],[0.098,0.041,0.026],0.012);
        for (const x of [-0.025,0,0.025]) oval(patch,sole,[x,-0.116,0.018],[0.007,0.008,0.004]);
      }
    }
    return pivot;
  }

  // Broad cheeks taper gently into the forehead. Keep small details proud of the curved face.
  oval(head, skin, [0, 0.252, 0], [animal ? 0.365 : 0.326, 0.293, 0.307], v => {
    v.x *= 1 - 0.12 * v.y; v.z *= 1 - 0.07 * v.y;
    v.y = Math.sign(v.y) * Math.abs(v.y) ** 0.85;
  });
  if (feline) {
    oval(head,skin,[-0.068,0.519,0.058],[0.043,0.091,0.043],v => {
      v.x *= 1 - 0.55*v.y; v.z *= 1 - 0.55*v.y;
    }).rotation.z=0.88;
    for (const side of [-1, 1]) {
      const ear = joint(head, side * 0.218, 0.49, -0.036);
      ear.rotation.z = -side * 0.245;
      const taper = (v: THREE.Vector3) => { v.x *= 1 - 0.64 * v.y; v.z *= 1 - 0.58 * v.y; };
      oval(ear, skin, [0, 0.036, 0], [0.137, 0.252, 0.093], taper);
      oval(ear, ink, [0, 0.073, 0.053], [0.086, 0.152, 0.036], taper);
      const eye = joint(head, side * 0.16, 0.199, 0.277);
      eye.rotation.y = side * 0.43; eyes.push(eye);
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
      box(head, accent, [0, 0.394, 0.276], [0.064, 0.247, 0.016], 0.008).rotation.set(-0.55, 0, side * 0.78);
      oval(head, skin, [side * 0.349, 0.318, 0.017], [0.059, 0.11, 0.069], v => {
        v.x *= 1 - v.y * 0.74; v.z *= 1 - v.y * 0.74;
      }).rotation.z = -side * 1.06;
    }
    const muzzle = joint(head, 0, 0.066, 0.246);
    oval(muzzle, tee, [0,0,0], [0.142,0.089,0.057], v => { v.x *= 1 - v.y * 0.39; });
    oval(muzzle, ink, [0,0.033,0.056], [0.027,0.016,0.012]);
    for (const side of [-1, 1]) box(muzzle, ink, [side * 0.017,-0.006,0.057], [0.041,0.008,0.008], 0.004).rotation.z = -side * 0.5;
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
  }

  const refresh = assemble(group, [body, head, armL, armR, legL, legR, ...eyes]);
  const paint = (p: Palette, jacketTint: RGB) => {
    const fur: RGB = [22, 25, 44];
    const hats = [p.tee, p.pants, p.agents[1], p.agents[3], p.agents[4]];
    const hatTint = hats[(set * 2) % hats.length];
    const trim = p.agents[(set + 5) % p.agents.length];
    skin.color.copy(color(feline ? (set % 2 ? mix(fur, p.tee, 0.73) : fur) : p.skins[(set * 2) % p.skins.length]));
    jacket.color = color(jacketTint); jacket.sheenColor = color(mix(jacketTint, p.tee, 0.26));
    piping.color.copy(color(shade(jacketTint, 0.68)));
    patchColor.color.copy(color(jacketTint));
    hat.color = color(hatTint); hat.sheenColor = color(mix(hatTint, p.tee, 0.26));
    scarf.color = color(trim); scarf.sheenColor = color(trim);
    tee.color.copy(color(p.tee)); sole.color.copy(color(p.sole)); pants.color.copy(color(p.pants));
    accent.color.copy(color(feline || set % 2 ? trim : p.alert));
    cup.color.copy(color([19, 131, 235]));
    refresh();
  };
  paint(palette, tint);
  return { ...rig, paint };
}
