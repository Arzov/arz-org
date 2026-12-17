/**
 * The agent office in 3D (three.js): a warm corner-studio diorama seen through an isometric orthographic camera, rendered with
 * filmic tone mapping, soft shadows, ambient occlusion and a soft environment light (and a gentle bloom on lamps at night),
 * with chibi figures that walk A* paths between their desk, the approvals board and the lounge as their state changes. The
 * interior is built in `interior.ts`, the figures in `figure.ts`. Name tags are HTML laid over the canvas, so they use the
 * app's own styles and theme.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { breakSpot, intentFor, type Effect, type OfficeAgent, type OfficeState, type Pose } from './behavior';
import { makeCoffee, makeFigure, SEAT_LIFT, SIGN_Y, TAG_Y, type Figure } from './figure';
import { buildInterior, color, SIT_IN, WALL_H, type Interior } from './interior';
import type { Layout } from './layout';
import { officePath } from './path';
import { lightness, type Palette, type RGB } from './palette';
import { CanvasGesture } from '../ui/CanvasGesture';

export interface SceneAgent { key: string; name: string; color: RGB; avatar: number }

const SPEED = 2.2; // tiles per second
const COFFEE_SECONDS = 9;
/** Figures are a bit larger than life next to the furniture, so faces and poses read from afar. */
const ROBOT_SCALE = 1.5;
const at = (x: number, y: number) => new THREE.Vector3(x + 0.5, 0, y + 0.5);

interface Robot {
  key: string; name: string; tint: RGB; avatar: number;
  group: THREE.Group; body: THREE.Group; head: THREE.Group;
  armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group;
  eyes: THREE.Group[]; bang: THREE.Group; dots: THREE.Group; swirl: THREE.Mesh;
  figure: Figure;
  coffee?: ReturnType<typeof makeCoffee>;
  tag: HTMLElement;
  x: number; y: number; path: [number, number][]; arrive?: () => void;
  heading: number; pose: Pose; effect: Effect; state: OfficeState;
  spot: number | null; until: number; cheerUntil: number; blinkAt: number; phase: number;
}

export class OfficeScene {
  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private ao: GTAOPass | null = null;
  private bloom: UnrealBloomPass | null = null;
  private interior: Interior | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 200);
  private room = new THREE.Group();
  private robots = new Map<string, Robot>();
  private states = new Map<string, OfficeAgent>();
  private links = new THREE.Group();
  private confetti: { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number; age: number }[] = [];
  private hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  private sun = new THREE.DirectionalLight(0xfff1dc, 1.6);
  private fill = new THREE.DirectionalLight(0xffe2d9);
  private rim = new THREE.DirectionalLight();
  private layout: Layout | null = null;
  private target = new THREE.Vector3();
  private azimuth = Math.PI / 4;
  private turn = { from: Math.PI / 4, to: Math.PI / 4, t: 1 };
  private frame = 0;
  private dirty = true;
  private last = 0;
  private time = 0;
  private nextCoffee = 5;
  private settled = false;
  private selected: string | null = null;
  private hovered: string | null = null;
  private listeners: (() => void)[] = [];
  private raycaster = new THREE.Raycaster();

  constructor(private canvas: HTMLCanvasElement, private overlay: HTMLElement, private palette: Palette, private options: { onSelect: (key: string | null) => void; reducedMotion: () => boolean }) {
    try {
      // Leave the background to CSS: the app's canvas color must not be tone mapped or bloom.
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch { this.renderer = null; }
    if (!this.renderer) return;
    this.renderer.setPixelRatio(Math.min(1.75, Math.max(1.25, window.devicePixelRatio || 1)));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 12;
    this.fill.position.set(4, 5, 6);
    this.rim.position.set(2, 3, -5);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.fill, this.rim, this.room, this.links);
    // A soft studio environment for gentle reflections and fill, then ambient occlusion in the corners and under things.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const studio = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(studio, 0.04).texture;
    studio.dispose();
    pmrem.dispose();
    try {
      const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.ao = new GTAOPass(this.scene, this.camera, 1, 1);
      this.ao.updateGtaoMaterial({ radius: 0.57, distanceExponent: 1.35, thickness: 1.6, scale: 1.55, samples: 16 });
      this.ao.blendIntensity = 1;
      this.composer.addPass(this.ao);
      this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.5, 0.82);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    } catch { this.composer = null; }
    this.bind();
  }

  get drawable() { return !!this.renderer; }

  setScene(layout: Layout, agents: SceneAgent[]) {
    if (!this.renderer) return;
    this.layout = layout;
    this.target.set(layout.cols / 2, 0.4, layout.rows / 2);
    const keep = new Map(agents.map(entry => [entry.key, entry.avatar]));
    for (const [key, robot] of this.robots) if (keep.get(key) !== robot.avatar) {
      this.scene.remove(robot.group); dispose(robot.group); robot.tag.remove(); this.robots.delete(key);
    }
    for (const entry of agents) {
      const existing = this.robots.get(entry.key);
      if (existing) { existing.name = entry.name; existing.tint = entry.color; this.paintRobot(existing); existing.tag.querySelector('span')!.textContent = entry.name; continue; }
      const seat = layout.desks.get(entry.key)?.seat ?? [1, 1];
      const robot = this.makeRobot(entry, seat);
      this.robots.set(entry.key, robot);
      this.scene.add(robot.group);
    }
    this.buildRoom();
    this.fit();
    if (this.settled) for (const robot of this.robots.values()) this.plan(robot, true);
  }

  setPalette(palette: Palette) {
    this.palette = palette;
    if (!this.layout) return;
    this.buildRoom();
    for (const robot of this.robots.values()) this.paintRobot(robot);
  }

  setStates(agents: OfficeAgent[]) {
    const first = !this.settled;
    this.settled = true;
    const queue = (entries: OfficeAgent[]) => entries.filter(entry => entry.state === 'waiting').map(entry => entry.key);
    const before = queue([...this.states.values()]), after = queue(agents);
    this.states = new Map(agents.map(entry => [entry.key, entry]));
    for (const entry of agents) {
      const robot = this.robots.get(entry.key);
      const moved = entry.state === 'waiting' && before.indexOf(entry.key) !== after.indexOf(entry.key);
      if (!robot || (!first && !moved && robot.state === entry.state)) continue;
      const celebrate = entry.state === 'done' && robot.state !== 'done' && !first;
      robot.state = entry.state;
      this.plan(robot, first, celebrate);
      robot.tag.dataset.state = entry.state;
    }
    this.dirty = true;
    this.updateLinks();
  }

  select(key: string | null) {
    this.selected = key;
    this.dirty = true;
    for (const robot of this.robots.values()) robot.tag.classList.toggle('is-selected', robot.key === key);
  }

  /** Frames the whole room in the canvas. */
  fit() {
    if (!this.renderer || !this.layout) return;
    const width = this.canvas.clientWidth || 640, height = this.canvas.clientHeight || 420;
    this.renderer.setSize(width, height, false);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(width, height);
    this.target.set(this.layout.cols / 2, 0.4, this.layout.rows / 2);
    this.camera.zoom = 1;
    this.placeCamera();
    // Fit the room's corners in view space.
    const corners: THREE.Vector3[] = [];
    for (const x of [-0.23, this.layout.cols + 0.23]) for (const z of [-0.23, this.layout.rows + 0.23]) for (const y of [-0.42, WALL_H]) corners.push(new THREE.Vector3(x, y, z));
    this.camera.updateMatrixWorld();
    const view = corners.map(corner => corner.applyMatrix4(this.camera.matrixWorldInverse));
    const xs = view.map(point => point.x), ys = view.map(point => point.y);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    const aspect = width / height, margin = 1.085;
    const halfH = Math.max(h, w / aspect) * margin / 2;
    Object.assign(this.camera, { left: -halfH * aspect, right: halfH * aspect, top: halfH, bottom: -halfH });
    // Center on the room's middle in view space.
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.target.addScaledVector(right, cx).addScaledVector(up, cy);
    this.camera.updateProjectionMatrix();
    this.placeCamera();
  }

  zoom(direction: 1 | -1) { this.scale(direction > 0 ? 1.25 : 0.8); }

  private scale(factor: number) {
    // On a phone, a large room needs more magnification to see a single workstation.
    const max = Math.max(6, (this.camera.right - this.camera.left) / 2.5);
    this.camera.zoom = THREE.MathUtils.clamp(this.camera.zoom * factor, 0.6, max);
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  /** Keep the same world point under the moving midpoint, even when zoom is clamped. */
  private navigate(from: [number, number], to: [number, number], scale: number) {
    const rect = this.canvas.getBoundingClientRect();
    const project = ([x, y]: [number, number]) => new THREE.Vector3(
      2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height, 0,
    ).unproject(this.camera);
    const anchor = project(from);
    this.scale(scale);
    const shift = anchor.sub(project(to));
    const view = this.camera.getWorldDirection(new THREE.Vector3());
    this.target.add(shift.addScaledVector(view, -shift.y / view.y));
    this.placeCamera();
  }

  /** Turns the room a quarter, so what a wall hides can be seen. */
  rotate(direction: 1 | -1) {
    const now = this.turn.t < 1 ? this.turn.to : this.azimuth;
    this.turn = { from: this.azimuth, to: now + direction * Math.PI / 2, t: this.options.reducedMotion() ? 1 : 0 };
    if (this.turn.t === 1) { this.azimuth = this.turn.to; this.placeCamera(); }
  }

  start() {
    if (!this.renderer) return;
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      // Do not redraw a still diorama at the screen refresh rate. Input always gets the next frame.
      if (!this.dirty && this.turn.t === 1 && now - this.last < (this.options.reducedMotion() ? 1000 : 32)) return;
      const dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 0);
      this.last = now;
      if (document.visibilityState === 'hidden') return;
      this.time += dt;
      this.update(dt);
      this.dirty = false;
      // The normal pass can reuse the exact same shadow map as the beauty pass.
      this.renderer!.shadowMap.autoUpdate = false;
      this.renderer!.shadowMap.needsUpdate = true;
      if (this.composer) this.composer.render(dt); else this.renderer!.render(this.scene, this.camera);
      this.placeTags();
    };
    this.frame = requestAnimationFrame(loop);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    for (const off of this.listeners) off();
    this.listeners = [];
    for (const robot of this.robots.values()) robot.tag.remove();
    dispose(this.scene);
    this.interior?.code?.dispose();
    this.sun.shadow.dispose();
    this.composer?.passes.forEach(pass => pass.dispose());
    this.composer?.dispose();
    this.scene.environment?.dispose();
    this.renderer?.dispose();
  }

  // ——— Camera ———

  private placeCamera() {
    this.dirty = true;
    const elevation = 0.61, distance = Math.max(40, this.layout?.cols ?? 0);
    this.camera.position.set(this.target.x + Math.sin(this.azimuth) * distance, this.target.y + distance * elevation, this.target.z + Math.cos(this.azimuth) * distance);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
    // Only the walls on the far side stay up, so nothing stands between the camera and the room.
    const toCamera = new THREE.Vector3(Math.sin(this.azimuth), 0, Math.cos(this.azimuth));
    for (const wall of this.interior?.walls ?? []) wall.group.visible = wall.normal.dot(toCamera) < -0.01;
    if (this.layout) {
      this.sun.position.set(this.layout.cols / 2 - 8, 10, this.layout.rows / 2 + 3);
      this.sun.target.position.set(this.layout.cols / 2, 0, this.layout.rows / 2);
      const reach = Math.max(this.layout.cols, this.layout.rows);
      Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 40 });
      this.sun.shadow.camera.updateProjectionMatrix();
    }
  }

  // ——— Room ———

  private material(rgb: RGB, extra: THREE.MeshStandardMaterialParameters = {}) {
    return new THREE.MeshStandardMaterial({ color: color(rgb), roughness: 0.6, metalness: 0, ...extra });
  }

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], parent: THREE.Object3D = this.room, shadow = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private rounded(w: number, h: number, d: number, radius = 0.05) { return new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, Math.min(w, h, d) * 0.49)); }

  private buildRoom() {
    const layout = this.layout!, p = this.palette;
    const dark = lightness(p.backdrop) < 0.5;
    // Replace everything static; robots keep their own meshes.
    dispose(this.room);
    this.interior?.code?.dispose();
    this.room.clear();
    // A broad window key and warm frontal bounce keep faces readable, even at dusk.
    this.hemi.color = color(dark ? [215, 215, 255] : [255, 246, 242]);
    this.hemi.groundColor = color(p.floor);
    this.hemi.intensity = dark ? 0.53 : 0.68;
    this.sun.intensity = dark ? 1.9 : 4.25;
    this.sun.color = new THREE.Color(dark ? 0xa2b4ff : 0xffe5cd);
    this.fill.intensity = dark ? 0.64 : 0.69;
    this.rim.color = new THREE.Color(dark ? 0xff9d76 : 0xffe5bb);
    this.rim.intensity = dark ? 1.65 : 1.17;
    this.scene.environmentIntensity = dark ? 0.28 : 0.37;
    this.renderer!.toneMappingExposure = dark ? 1.02 : 0.88;
    if (this.bloom) { this.bloom.enabled = dark; this.bloom.strength = 0.21; this.bloom.threshold = 1.12; }
    this.interior = buildInterior(this.room, layout, p, new Map([...this.robots.values()].map(robot => [robot.key, robot.tint])), dark);
    this.placeCamera();
    this.paintScreens();
    this.paintBoard();
  }

  /** The board's notes: red ones stand for clicks the person owes. */
  private paintBoard() {
    const p = this.palette;
    const waiting = Math.min(3, [...this.states.values()].filter(entry => entry.state === 'waiting').length);
    const calm = [p.agents[0]!, p.agents[1]!, p.warn, p.agents[3]!, p.ok, p.agents[2]!, p.agents[4]!, p.ok, p.agents[5]!];
    const notes = [...Array.from({ length: waiting }, () => p.alert), ...calm];
    (this.interior?.notes ?? []).forEach((note, index) => {
      const material = note.material as THREE.MeshStandardMaterial, tint = notes[index % notes.length]!;
      material.color = color(tint); material.emissive = color(tint); material.emissiveIntensity = index < waiting ? 0.4 : 0.04;
    });
  }

  /** On a break the display falls back to a dimmer version of the desk's wallpaper. */
  private paintScreens() {
    if (!this.interior) return;
    for (const [key, screen] of this.interior.screens) {
      const state = this.robots.get(key)?.state;
      const on = state === 'working' || state === 'stuck';
      screen.map = screen.emissiveMap = on ? this.interior.code : this.interior.wallpaper;
      screen.color = color(on ? [255, 255, 255] : [108, 103, 151]);
      screen.emissive = color(state === 'stuck' ? this.palette.warn : [255, 255, 255]);
      screen.emissiveIntensity = on ? (state === 'stuck' ? 0.5 : 0.9) : 0.25;
    }
  }

  // ——— Robots ———

  private makeRobot(entry: SceneAgent, seat: [number, number]): Robot {
    const p = this.palette;
    const figure = makeFigure(entry.avatar, entry.color, p);
    const { group, body, head, armL, armR, legL, legR, eyes } = figure;
    group.traverse(object => { object.userData.robot = entry.key; });
    // Over-the-head signs: "!" when a click is awaited, three dots while working, a swirl when stuck.
    const bang = new THREE.Group();
    const alert = this.material(p.alert, { emissive: color(p.alert), emissiveIntensity: 0.6 });
    this.mesh(this.rounded(0.07, 0.22, 0.07, 0.03), alert, [0, 0.08, 0], bang, false);
    this.mesh(new THREE.SphereGeometry(0.045, 12, 10), alert, [0, -0.1, 0], bang, false);
    bang.position.set(0, SIGN_Y + 0.1, 0); bang.visible = false; group.add(bang);
    const dots = new THREE.Group();
    for (let i = 0; i < 3; i++) this.mesh(new THREE.SphereGeometry(0.035, 10, 8), this.material(p.glow, { emissive: color(p.glow), emissiveIntensity: 1 }), [(i - 1) * 0.1, 0, 0], dots, false);
    dots.position.set(0, SIGN_Y, 0); dots.visible = false; group.add(dots);
    const swirl = this.mesh(new THREE.TorusGeometry(0.12, 0.022, 8, 24, Math.PI * 1.5), this.material(p.warn, { emissive: color(p.warn), emissiveIntensity: 0.5 }), [0, SIGN_Y, 0], group, false);
    swirl.rotation.x = Math.PI / 2; swirl.visible = false;
    group.position.copy(at(...seat));
    group.scale.setScalar(ROBOT_SCALE);
    const tag = document.createElement('div');
    tag.className = 'office-tag';
    tag.classList.toggle('is-selected', entry.key === this.selected);
    tag.dataset.state = 'idle';
    tag.innerHTML = '<i aria-hidden="true"></i><span></span>';
    tag.querySelector('span')!.textContent = entry.name;
    tag.dataset.agent = entry.key;
    this.overlay.appendChild(tag);
    return { key: entry.key, name: entry.name, tint: entry.color, avatar: entry.avatar, group, body, head, armL, armR, legL, legR, eyes, bang, dots, swirl, figure, tag,
      x: seat[0], y: seat[1], path: [], heading: 0, pose: 'sit', effect: null, state: 'idle', spot: null, until: 0, cheerUntil: 0, blinkAt: Math.random() * 4, phase: Math.random() * 6 };
  }

  private paintRobot(robot: Robot) { robot.figure.paint(this.palette, robot.tint); }

  /** The way an agent looks when it sits at its desk (or straight at the viewer when it has none). */
  private deskFace(robot: Robot) { return this.layout?.desks.get(robot.key)?.face ?? this.azimuth; }

  // ——— Behavior ———

  private queue(key: string) { return [...this.states.values()].filter(entry => entry.state === 'waiting').map(entry => entry.key).indexOf(key); }

  private plan(robot: Robot, instant: boolean, celebrate = false) {
    const layout = this.layout;
    if (!layout) return;
    const intent = intentFor(robot.state, layout, robot.key, Math.max(0, this.queue(robot.key)));
    robot.effect = null; robot.spot = null;
    if (intent.wander) { robot.until = 0; this.wander(robot, instant); return; }
    if (celebrate) robot.cheerUntil = this.time + 2.6;
    const settle = () => {
      robot.pose = intent.pose; robot.effect = intent.effect;
      // At the desk the agent faces its monitor; waiting by the board or celebrating, it turns to the viewer (the person).
      robot.heading = intent.pose === 'sit' ? this.deskFace(robot) : this.azimuth;
      if (celebrate) { robot.heading = this.azimuth; this.burst(robot); }
    };
    if (intent.target) this.walk(robot, intent.target, instant || this.options.reducedMotion(), settle);
    else settle();
  }

  private wander(robot: Robot, instant: boolean) {
    const layout = this.layout!;
    const still = instant || this.options.reducedMotion();
    const returning = robot.effect === 'coffee';
    robot.effect = null;
    robot.spot = null;
    let spot: number | null = null;
    if (!still && !returning) {
      const taken = new Set<number>();
      for (const other of this.robots.values()) if (other.spot !== null) taken.add(other.spot);
      if (this.time >= this.nextCoffee) spot = breakSpot(layout.idle, taken, true, Math.random());
      if (spot === null && Math.random() < 0.7) spot = breakSpot(layout.idle, taken, false, Math.random());
    }
    const home = layout.desks.get(robot.key)?.seat;
    if (spot === null) {
      if (home) this.walk(robot, home, still, () => {
        robot.pose = 'sit'; robot.heading = this.deskFace(robot);
        robot.until = this.time + (instant ? 5 : 8) + Math.random() * 10;
      });
      return;
    }
    robot.spot = spot;
    const place = layout.idle[spot]!;
    if (place.coffee) this.nextCoffee = this.time + 20 + Math.random() * 18;
    this.walk(robot, place.at, false, () => {
      robot.pose = place.sit ? 'sit' : 'stand'; robot.heading = place.face;
      robot.effect = place.coffee ? 'coffee' : null;
      // Count the break from arrival, even when the desk is far from the machine.
      robot.until = this.time + (place.coffee ? COFFEE_SECONDS : 7 + Math.random() * 10);
    });
  }

  private walk(robot: Robot, target: [number, number], instant: boolean, then: () => void) {
    const layout = this.layout!;
    robot.pose = 'stand';
    if (instant) { robot.x = target[0]; robot.y = target[1]; robot.path = []; then(); return; }
    const path = officePath(layout, [Math.round(robot.x), Math.round(robot.y)], target);
    robot.path = path ?? []; robot.arrive = then;
    if (!path) { robot.x = target[0]; robot.y = target[1]; then(); } else if (!path.length) then();
  }

  private burst(robot: Robot) {
    if (this.options.reducedMotion()) return;
    const colors = [...this.palette.agents, this.palette.warn, this.palette.ok];
    const origin = robot.group.position.clone().setY(1.5 * ROBOT_SCALE);
    for (let i = 0; i < 36; i++) {
      const mesh = this.mesh(new THREE.BoxGeometry(0.05, 0.05, 0.015), this.material(colors[i % colors.length]!, { emissive: color(colors[i % colors.length]!), emissiveIntensity: 0.3 }), [origin.x, origin.y, origin.z], this.scene, false);
      const angle = Math.random() * Math.PI * 2, speed = 1.2 + Math.random() * 1.6;
      this.confetti.push({ mesh, velocity: new THREE.Vector3(Math.cos(angle) * speed * 0.5, 2.2 + Math.random() * 1.5, Math.sin(angle) * speed * 0.5), life: 1.4 + Math.random() * 0.6, age: 0 });
    }
  }

  private updateLinks() {
    this.links.traverse(object => { const line = object as THREE.Line; line.geometry?.dispose(); (line.material as THREE.Material | undefined)?.dispose?.(); });
    this.links.clear();
    for (const entry of this.states.values()) for (const to of entry.sessions[0]?.delegatingTo ?? []) {
      if (!this.robots.has(entry.key) || !this.robots.has(to)) continue;
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: color(this.palette.glow), dashSize: 0.12, gapSize: 0.1, transparent: true, opacity: 0.9 }));
      line.userData = { from: entry.key, to };
      this.links.add(line);
    }
    this.paintScreens();
    this.paintBoard();
  }

  private update(dt: number) {
    const still = this.options.reducedMotion();
    if (this.turn.t < 1) {
      this.turn.t = Math.min(1, this.turn.t + dt * 2.2);
      const ease = 1 - Math.pow(1 - this.turn.t, 3);
      this.azimuth = this.turn.from + (this.turn.to - this.turn.from) * ease;
      this.placeCamera();
    }
    for (const robot of this.robots.values()) {
      const next = robot.path[0];
      let moving = false;
      if (next) {
        moving = true;
        const dx = next[0] - robot.x, dy = next[1] - robot.y, distance = Math.hypot(dx, dy), step = SPEED * dt;
        if (distance > 0.001) robot.heading = Math.atan2(dx, dy);
        if (distance <= step) {
          robot.x = next[0]; robot.y = next[1]; robot.path.shift();
          if (!robot.path.length) { moving = false; robot.arrive?.(); }
        } else { robot.x += dx / distance * step; robot.y += dy / distance * step; }
      } else if (this.settled && robot.state === 'idle' && this.time > robot.until) this.wander(robot, false);
      this.pose(robot, moving, still, dt);
    }
    for (const line of this.links.children as THREE.Line[]) {
      const from = this.robots.get(line.userData.from), to = this.robots.get(line.userData.to);
      if (!from || !to) continue;
      line.geometry.setFromPoints([from.group.position.clone().setY(1.4 * ROBOT_SCALE), to.group.position.clone().setY(1.4 * ROBOT_SCALE)]);
      line.computeLineDistances();
    }
    this.confetti = this.confetti.filter(piece => {
      piece.age += dt;
      piece.velocity.y -= 5 * dt;
      piece.mesh.position.addScaledVector(piece.velocity, dt);
      piece.mesh.rotation.x += dt * 6; piece.mesh.rotation.y += dt * 4;
      if (piece.age < piece.life && piece.mesh.position.y > 0.02) return true;
      this.scene.remove(piece.mesh); piece.mesh.geometry.dispose(); (piece.mesh.material as THREE.Material).dispose();
      return false;
    });
  }

  /** Puts the robot's parts where its pose and effect call for this frame. */
  private pose(robot: Robot, moving: boolean, still: boolean, dt: number) {
    const t = this.time + robot.phase;
    const sitting = robot.pose === 'sit' && !moving;
    const position = at(robot.x, robot.y);
    // Seated at its desk, the agent's chair is pulled in toward the desk.
    const desk = this.layout?.desks.get(robot.key);
    if (sitting && desk && desk.seat[0] === robot.x && desk.seat[1] === robot.y) { position.x += Math.sin(desk.face) * SIT_IN; position.z += Math.cos(desk.face) * SIT_IN; }
    else if (sitting) position.x += Math.sin(robot.heading) * 0.15;
    robot.group.position.copy(position);
    // Face the machine while it brews, then turn back into the room for two sips.
    const elapsed = COFFEE_SECONDS - (robot.until - this.time);
    const brewing = robot.effect === 'coffee' && !moving && elapsed < 1.6;
    const drinking = robot.effect === 'coffee' && !moving && !brewing;
    const sip = drinking && !still ? Math.max(0, Math.sin((elapsed - 2.3) * 1.86)) ** 2 : 0;
    if (drinking) robot.heading = 1.15;
    // Turn smoothly toward the heading.
    const current = robot.group.rotation.y;
    let delta = robot.heading - current;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    robot.group.rotation.y = still ? robot.heading : current + delta * Math.min(1, dt * 10);
    const cheering = robot.state === 'done' && this.time < robot.cheerUntil && !still;
    const swing = moving && !still ? Math.sin(t * 11) : 0;
    robot.body.position.y = (sitting ? SEAT_LIFT : 0) + (moving && !still ? Math.abs(Math.sin(t * 11)) * 0.03 : 0) + (cheering ? Math.abs(Math.sin(t * 9)) * 0.22 : 0)
      + (!moving && !sitting && !still ? Math.sin(t * 2) * 0.008 : 0);
    robot.legL.rotation.x = sitting ? -Math.PI / 2 : swing * 0.6;
    robot.legR.rotation.x = sitting ? -Math.PI / 2 : -swing * 0.6;
    let armL = -swing * 0.5, armR = swing * 0.5, armLz = 0.08, armRz = -0.08;
    if (!moving) {
      if (robot.effect === 'type') {
        // The sleeves already bend forward. Bring both wrists in over the keyboard.
        armL = armR = -0.64; armLz = 0.26; armRz = -0.26;
        if (!still) { armL += Math.sin(t * 18) * 0.09; armR += Math.sin(t * 18 + 1.6) * 0.09; }
      }
      if (robot.effect === 'hand') { armR = -Math.PI * 0.92 + (still ? 0 : Math.sin(t * 6) * 0.15); armRz = 0.15; }
      if (brewing) armL = -1.34;
      if (drinking) {
        armL = -1.34 - sip * 0.5;
        // The wider sleeves start farther from the center of the face.
        armLz = 0.18 + sip * (0.39 - 1.44 * robot.figure.grip.x);
      }
      if (robot.effect === 'sweat') { armL = armR = -0.3; }
      if (cheering) { armL = armR = -Math.PI * 0.85; armLz = -0.4; armRz = 0.4; }
    }
    robot.armL.rotation.set(armL, 0, armLz);
    robot.armR.rotation.set(armR, 0, armRz);
    if (drinking && !robot.coffee) {
      robot.coffee = makeCoffee(robot.figure);
      robot.coffee.mug.traverse(object => { object.userData.robot = robot.key; });
    }
    if (robot.coffee) {
      const { mug, steam } = robot.coffee;
      mug.visible = drinking;
      if (drinking) {
        mug.position.copy(robot.figure.grip).applyQuaternion(robot.armL.quaternion).add(robot.armL.position);
        mug.position.z += 0.112 + 0.03 * sip;
        mug.rotation.x = -0.32 * sip;
        steam.scale.y = still ? 1 : 1 + 0.18 * Math.sin(t * 4);
        steam.rotation.y = still ? 0 : t * 1.8;
        steam.visible = sip < 0.38;
      }
    }
    robot.head.rotation.z = robot.effect === 'sweat' && !moving && !still ? Math.sin(t * 2.5) * 0.12 : robot.state === 'idle' ? -0.05 : 0;
    const lookingUp = !moving && robot.effect !== 'type' && robot.effect !== 'coffee';
    robot.head.rotation.x = drinking ? -0.06 + 0.046 * sip : lookingUp ? -0.235 : 0.04;
    robot.head.rotation.y = lookingUp ? 0.65 * Math.sin(this.azimuth - robot.group.rotation.y) : 0;
    // Blink now and then.
    const blinking = !still && (t % 4.2) > 4.05;
    for (const eye of robot.eyes) eye.scale.y = blinking ? 0.15 : 1;
    const sign = robot.effect === 'hand' && !moving;
    robot.bang.visible = sign;
    if (sign) { robot.bang.position.y = SIGN_Y + 0.12 + (still ? 0 : Math.sin(t * 4) * 0.05); robot.bang.rotation.y = -robot.group.rotation.y + this.azimuth; }
    robot.dots.visible = robot.effect === 'type' && !moving;
    if (robot.dots.visible) {
      robot.dots.position.y = SIGN_Y + (sitting ? SEAT_LIFT : 0);
      robot.dots.rotation.y = -robot.group.rotation.y + this.azimuth;
      robot.dots.children.forEach((dot, index) => { dot.position.y = still ? 0 : Math.max(0, Math.sin(t * 6 - index * 0.9)) * 0.06; });
    }
    robot.swirl.visible = robot.effect === 'sweat' && !moving;
    if (robot.swirl.visible) { robot.swirl.rotation.z = still ? 0 : t * 4; robot.swirl.position.y = SIGN_Y + (sitting ? SEAT_LIFT : 0); }
  }

  // ——— Tags and input ———

  private placeTags() {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
    const point = new THREE.Vector3();
    const placed: [number, number, number, number][] = [];
    const order = [...this.robots.values()].sort((left, right) => Number(right.key === this.selected) - Number(left.key === this.selected) || rank(right.state) - rank(left.state));
    // Reserve space for faces before placing any name. At a crowded zoom level a status pip
    // expands on hover or selection instead of stacking names over another agent's eyes.
    const radius = 0.36 * ROBOT_SCALE * height * this.camera.zoom / (this.camera.top - this.camera.bottom);
    for (const robot of order) {
      point.copy(robot.group.position).setY((robot.body.position.y + 1.02) * ROBOT_SCALE).project(this.camera);
      placed.push([(point.x + 1) * width / 2 - radius, (1 - point.y) * height / 2 - radius, radius * 2, radius * 2]);
    }
    for (const robot of order) {
      const signSpace = robot.bang.visible ? 0.46 : robot.swirl.visible || robot.dots.visible ? 0.24 : 0;
      point.copy(robot.group.position).setY((robot.body.position.y + TAG_Y + signSpace) * ROBOT_SCALE);
      point.project(this.camera);
      const visible = point.z < 1 && point.x > -1.2 && point.x < 1.2 && point.y > -1.2 && point.y < 1.2;
      robot.tag.hidden = !visible;
      if (!visible) continue;
      const w = robot.tag.offsetWidth || 70, h = robot.tag.offsetHeight || 22;
      const sx = (point.x + 1) / 2 * width - w / 2;
      const sy = (1 - point.y) / 2 * height - h;
      const compact = robot.key !== this.selected && robot.key !== this.hovered &&
        placed.some(([px, py, pw, ph]) => sx < px + pw && sx + w > px && sy < py + ph && sy + h > py);
      robot.tag.classList.toggle('is-compact', compact);
      if (!compact) placed.push([sx, sy, w, h]);
      robot.tag.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy)}px)`;
    }
  }

  private bind() {
    const gesture = new CanvasGesture();
    const stage = this.canvas.parentElement!;
    const on = <K extends keyof HTMLElementEventMap>(type: K, handler: (event: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
      stage.addEventListener(type, handler as EventListener, options);
      this.listeners.push(() => stage.removeEventListener(type, handler as EventListener));
    };
    const inScene = (event: Event) => event.target === this.canvas || this.overlay.contains(event.target as Node);
    const pick = (event: PointerEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      this.raycaster.setFromCamera(ndc, this.camera);
      const hit = this.raycaster.intersectObjects([...this.robots.values()].map(robot => robot.group), true).find(entry => entry.object.userData.robot);
      return (hit?.object.userData.robot as string | undefined) ?? null;
    };
    let tapped: string | undefined;
    on('pointerdown', event => {
      if (!inScene(event)) return;
      tapped = (event.target as HTMLElement).closest<HTMLElement>('.office-tag')?.dataset.agent;
      gesture.start(event.pointerId, event.clientX, event.clientY);
      this.canvas.setPointerCapture(event.pointerId);
    });
    on('pointermove', event => {
      const motion = gesture.move(event.pointerId, event.clientX, event.clientY);
      if (motion) this.navigate(motion.from, motion.to, motion.scale);
      else if (event.target === this.canvas && event.pointerType === 'mouse' && !event.buttons) {
        this.hovered = pick(event);
        this.dirty = true;
        this.canvas.style.cursor = this.hovered ? 'pointer' : 'grab';
      }
    });
    on('pointerup', event => {
      if (!gesture.end(event.pointerId)) return;
      const key = tapped ?? pick(event);
      this.select(key); this.options.onSelect(key);
    });
    on('pointercancel', event => gesture.end(event.pointerId));
    on('lostpointercapture', event => gesture.end(event.pointerId));
    on('wheel', event => {
      if (!inScene(event)) return;
      event.preventDefault();
      const point: [number, number] = [event.clientX, event.clientY];
      this.navigate(point, point, event.deltaY < 0 ? 1.25 : 0.8);
    }, { passive: false });
  }
}

const rank = (state: OfficeState) => ({ waiting: 4, working: 3, stuck: 2, done: 1, idle: 0 })[state];

function dispose(group: THREE.Object3D) {
  const materials = new Set<THREE.MeshStandardMaterial>();
  group.traverse(object => {
    const mesh = object as THREE.Mesh;
    mesh.geometry?.dispose();
    if (mesh.material) materials.add(mesh.material as THREE.MeshStandardMaterial);
  });
  const maps = new Set<THREE.Texture>();
  materials.forEach(mat => { if (mat.map) maps.add(mat.map); mat.dispose(); });
  maps.forEach(map => map.dispose());
}
