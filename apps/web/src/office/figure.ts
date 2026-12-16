/**
 * The agents as chibi toy figures: a big head under a felt hat, sunglasses, sometimes headphones, a puffy jacket with a
 * popped collar over a tee, shorts and chunky sneakers. Cloth uses a sheen and a felt grain, so it reads as soft fabric.
 * Each agent's jacket is its color; hat, glasses and the rest vary by its place in the team, so no two look alike.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { color, grainTexture, mix, shade } from './interior';
import type { Palette, RGB } from './palette';

/** Feet to hips, in figure units; the scene scales the whole figure. */
export const HIP = 0.3;
/** How far the body rises to sit on a chair or armchair. */
export const SEAT_LIFT = 0.15;
/** Where the signs over the head float, and where the name tag sits. */
export const SIGN_Y = 1.62;
export const TAG_Y = 1.9;

export interface Figure {
  group: THREE.Group; body: THREE.Group; head: THREE.Group;
  armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group;
  /** Visible eyes that blink; behind sunglasses there are none. */
  eyes: THREE.Mesh[];
  /** Recolors the figure for a new agent color or theme. */
  paint: (palette: Palette, tint: RGB) => void;
}

type Hat = 'beanie' | 'cap' | 'bucket' | 'pompom';
const HATS: Hat[] = ['beanie', 'cap', 'pompom', 'bucket'];

const felt = (rgb: RGB, extra: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({
  color: color(rgb), roughness: 0.9, sheen: 1, sheenRoughness: 0.45, sheenColor: color(mix(rgb, [255, 255, 255], 0.45)),
  bumpMap: grainTexture() ?? undefined, bumpScale: 1.2, ...extra,
});
const smooth = (rgb: RGB, extra: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ color: color(rgb), roughness: 0.5, ...extra });

export function makeFigure(index: number, tint: RGB, palette: Palette): Figure {
  const hat = HATS[index % HATS.length]!;
  const headphones = index % 3 !== 1;
  const materials = {
    jacket: felt(tint), tee: felt(palette.tee, { sheen: 0.5 }), print: smooth(palette.alert, { roughness: 0.7 }), pants: felt(palette.pants),
    skin: smooth(palette.skins[0]!, { roughness: 0.55, sheen: 0.3, sheenColor: new THREE.Color(1, 0.9, 0.85) }), lip: smooth(palette.skins[0]!),
    hat: felt(palette.tee), frame: smooth(palette.alert, { roughness: 0.3, clearcoat: 0.6 }),
    lens: smooth([18, 20, 24], { roughness: 0.05, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 }),
    cup: smooth(palette.glow, { roughness: 0.35, clearcoat: 0.5 }), pad: smooth(palette.ink, { roughness: 0.6 }),
    sole: smooth(palette.sole, { roughness: 0.6 }), upper: felt(palette.tee, { sheen: 0.3 }), panel: smooth(palette.metal, { roughness: 0.5 }),
  };
  const group = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  group.add(body);
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], parent: THREE.Object3D, shadow = true) => {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(...position);
    part.castShadow = shadow; part.receiveShadow = true;
    parent.add(part);
    return part;
  };
  const rounded = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) * 0.49));
  const joint = (pivot: [number, number, number]) => { const group = new THREE.Group(); group.position.set(...pivot); body.add(group); return group; };

  // Legs: shorts, a bit of ankle, and a chunky two-tone sneaker with a white sole.
  const leg = (side: number) => {
    const hip = joint([side * 0.075, HIP, 0]);
    mesh(new THREE.CapsuleGeometry(0.072, 0.1, 6, 14), materials.pants, [0, -0.08, 0], hip);
    mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 10), materials.skin, [0, -0.19, 0], hip, false);
    mesh(rounded(0.13, 0.1, 0.2, 0.045), materials.upper, [0, -0.24, 0.025], hip);
    mesh(rounded(0.135, 0.045, 0.09, 0.02), materials.panel, [0, -0.225, 0.055], hip, false);
    mesh(rounded(0.145, 0.04, 0.21, 0.018), materials.sole, [0, -0.282, 0.03], hip);
    return hip;
  };
  const legL = leg(-1), legR = leg(1);

  // Torso: the tee under a puffy jacket worn open, its two fronts parting over the tee's print, and a big popped collar.
  mesh(new THREE.CapsuleGeometry(0.15, 0.14, 8, 20), materials.tee, [0, 0.43, 0], body).scale.set(1, 1, 0.92);
  mesh(rounded(0.06, 0.07, 0.01, 0.005), materials.print, [0, 0.5, 0.14], body, false);
  for (const side of [-1, 1]) {
    const front = mesh(new THREE.CapsuleGeometry(0.16, 0.12, 10, 24), materials.jacket, [side * 0.07, 0.5, -0.01], body);
    front.scale.set(0.98, 1, 0.92); front.rotation.z = -side * 0.2;
  }
  // The popped collar: two plump lapels standing up to the cheeks, joined by a roll behind the neck.
  for (const side of [-1, 1]) {
    const lapel = mesh(new THREE.CapsuleGeometry(0.07, 0.13, 8, 16), materials.jacket, [side * 0.135, 0.73, 0.01], body);
    lapel.rotation.set(-0.15, side * 0.5, side * 0.32); lapel.scale.set(1, 1, 0.75);
  }
  mesh(new THREE.CapsuleGeometry(0.075, 0.2, 8, 16), materials.jacket, [0, 0.72, -0.09], body).rotation.z = Math.PI / 2;

  // Arms: puffy sleeves with the hands peeking out.
  const arm = (side: number) => {
    const shoulder = joint([side * 0.215, 0.64, 0]);
    mesh(new THREE.CapsuleGeometry(0.072, 0.16, 8, 16), materials.jacket, [0, -0.13, 0], shoulder);
    mesh(new THREE.SphereGeometry(0.048, 14, 10), materials.skin, [0, -0.29, 0.005], shoulder);
    return shoulder;
  };
  const armL = arm(-1), armR = arm(1);

  // Head: big and round, a small nose and a pout, sunglasses, a hat and maybe headphones.
  head.position.set(0, 0.74, 0);
  head.scale.setScalar(1.08);
  body.add(head);
  mesh(new THREE.SphereGeometry(0.23, 32, 24), materials.skin, [0, 0.2, 0], head).scale.set(1.05, 0.95, 0.98);
  mesh(new THREE.SphereGeometry(0.034, 12, 10), materials.skin, [0, 0.15, 0.225], head, false);
  mesh(new THREE.CapsuleGeometry(0.012, 0.045, 4, 8), materials.lip, [0, 0.085, 0.205], head, false).rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    const rim = mesh(rounded(0.165, 0.1, 0.03, 0.025), materials.frame, [side * 0.088, 0.22, 0.2], head, false);
    rim.rotation.set(0, side * 0.3, side * -0.12);
    const lens = mesh(rounded(0.14, 0.075, 0.02, 0.02), materials.lens, [side * 0.09, 0.218, 0.214], head, false);
    lens.rotation.set(0, side * 0.3, side * -0.12);
    mesh(new THREE.BoxGeometry(0.014, 0.014, 0.2), materials.frame, [side * 0.18, 0.235, 0.09], head, false);
  }
  mesh(new THREE.BoxGeometry(0.05, 0.02, 0.02), materials.frame, [0, 0.235, 0.228], head, false);
  if (headphones) {
    for (const side of [-1, 1]) {
      mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 24), materials.cup, [side * 0.235, 0.19, -0.01], head).rotation.z = Math.PI / 2;
      mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.065, 20), materials.pad, [side * 0.24, 0.19, -0.01], head, false).rotation.z = Math.PI / 2;
    }
    mesh(new THREE.TorusGeometry(0.245, 0.02, 8, 28, Math.PI), materials.pad, [0, 0.2, -0.01], head);
  }
  if (hat === 'cap') {
    mesh(new THREE.SphereGeometry(0.245, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), materials.hat, [0, 0.27, 0], head).scale.set(1, 0.85, 1);
    const brim = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 24), materials.hat, [0, 0.29, 0.2], head);
    brim.scale.set(1, 1, 0.9); brim.rotation.x = 0.12;
  } else if (hat === 'bucket') {
    mesh(new THREE.CylinderGeometry(0.2, 0.245, 0.2, 32), materials.hat, [0, 0.4, 0], head);
    mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.02, 32), materials.hat, [0, 0.3, 0], head).rotation.x = 0.06;
  } else {
    // A slouchy beanie: a folded cuff low on the forehead and a soft crown that flops back.
    mesh(new THREE.CylinderGeometry(0.25, 0.252, 0.11, 32), materials.hat, [0, 0.33, 0], head);
    mesh(new THREE.SphereGeometry(0.245, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), materials.hat, [0, 0.38, 0], head).scale.set(1, 1.15, 1);
    mesh(new THREE.SphereGeometry(0.12, 18, 14), materials.hat, [0, 0.6, -0.08], head);
    if (hat === 'pompom') mesh(new THREE.SphereGeometry(0.075, 18, 14), materials.hat, [0, 0.69, -0.04], head);
  }

  const paint = (p: Palette, jacketTint: RGB) => {
    const agents = p.agents;
    materials.jacket.color = color(jacketTint); materials.jacket.sheenColor = color(mix(jacketTint, [255, 255, 255], 0.45));
    materials.tee.color = color(p.tee); materials.pants.color = color(p.pants); materials.sole.color = color(p.sole);
    materials.panel.color = color(index % 2 ? p.metal : agents[(index + 3) % agents.length]!);
    materials.upper.color = color(mix(p.tee, p.metal, index % 2 ? 0.15 : 0.4));
    const skin = p.skins[index % p.skins.length]!;
    materials.skin.color = color(skin); materials.lip.color = color(shade(skin, 0.72));
    const hats: RGB[] = [mix(p.tee, p.wall, 0.1), agents[(index + 2) % agents.length]!, p.pants, mix(p.tee, p.lamp, 0.3)];
    const hatTint = hats[Math.floor(index / HATS.length + index) % hats.length]!;
    materials.hat.color = color(hatTint); materials.hat.sheenColor = color(mix(hatTint, [255, 255, 255], 0.5));
    const frames: RGB[] = [p.alert, p.metal, p.tee, p.warn];
    materials.frame.color = color(frames[index % frames.length]!);
    materials.print.color = color(index % 2 ? p.alert : agents[(index + 1) % agents.length]!);
    materials.cup.color = color(agents[(index + 1) % agents.length]!);
    materials.pad.color = color(p.ink);
  };
  paint(palette, tint);
  return { group, body, head, armL, armR, legL, legR, eyes: [], paint };
}
