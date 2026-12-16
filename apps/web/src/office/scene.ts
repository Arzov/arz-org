/**
 * The agent office in 3D (three.js), drawn as pixel art: the scene renders at a fraction of the canvas resolution with depth and
 * normal outlines (RenderPixelatedPass) and is scaled up without smoothing; the camera snaps to that pixel grid so nothing shimmers.
 * A soft low-poly interior seen through an isometric orthographic camera, with friendly robots
 * that walk A* paths between their desk, the approvals board and the lounge as their state changes. Name tags are HTML laid
 * over the canvas, so they use the app's own styles and theme.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPixelatedPass } from 'three/examples/jsm/postprocessing/RenderPixelatedPass.js';
import { intentFor, type Effect, type OfficeAgent, type OfficeState, type Pose } from './behavior';
import { walkable, type Layout, type OfficeObject } from './layout';
import { findPath } from './path';
import { lightness, type Palette, type RGB } from './palette';

export interface SceneAgent { key: string; name: string; color: RGB }

const WALL_H = 2.3;
const SPEED = 2.2; // tiles per second
/** Robots are a bit larger than life next to the furniture, so faces and poses read from afar. */
const ROBOT_SCALE = 1.4;
const SEAT_LIFT = 0.07;
const color = ([r, g, b]: RGB) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
const at = (x: number, y: number) => new THREE.Vector3(x + 0.5, 0, y + 0.5);

interface Robot {
  key: string; name: string; tint: RGB;
  group: THREE.Group; body: THREE.Group; head: THREE.Group;
  armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group;
  eyes: THREE.Mesh[]; bang: THREE.Group; dots: THREE.Group; swirl: THREE.Mesh;
  materials: { body: THREE.MeshStandardMaterial; light: THREE.MeshStandardMaterial; shell: THREE.MeshStandardMaterial; eye: THREE.MeshStandardMaterial };
  tag: HTMLElement;
  x: number; y: number; path: [number, number][]; arrive?: () => void;
  heading: number; pose: Pose; effect: Effect; state: OfficeState;
  spot: number | null; until: number; cheerUntil: number; blinkAt: number; phase: number;
}

export class OfficeScene {
  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private pixelPass: RenderPixelatedPass | null = null;
  /** Canvas pixels per art pixel. */
  private pixel = 3;
  /** Lamp shades and their lights: lit in the dark theme. */
  private lamps: { shade: THREE.MeshStandardMaterial; light?: THREE.PointLight }[] = [];
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 200);
  private room = new THREE.Group();
  private walls: { group: THREE.Group; normal: THREE.Vector3 }[] = [];
  private screens = new Map<string, THREE.MeshStandardMaterial>();
  private boardNotes: THREE.Mesh[] = [];
  private robots = new Map<string, Robot>();
  private states = new Map<string, OfficeAgent>();
  private links = new THREE.Group();
  private confetti: { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number; age: number }[] = [];
  private hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  private sun = new THREE.DirectionalLight(0xfff1dc, 1.6);
  private layout: Layout | null = null;
  private target = new THREE.Vector3();
  private azimuth = Math.PI / 4;
  private turn = { from: Math.PI / 4, to: Math.PI / 4, t: 1 };
  private frame = 0;
  private last = 0;
  private time = 0;
  private settled = false;
  private selected: string | null = null;
  private hovered: string | null = null;
  private drag: { x: number; y: number; target: THREE.Vector3; moved: boolean } | null = null;
  private listeners: (() => void)[] = [];
  private raycaster = new THREE.Raycaster();

  constructor(private canvas: HTMLCanvasElement, private overlay: HTMLElement, private palette: Palette, private options: { onSelect: (key: string | null) => void; reducedMotion: () => boolean }) {
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
    } catch { this.renderer = null; }
    if (!this.renderer) return;
    this.renderer.setPixelRatio(1);
    this.composer = new EffectComposer(this.renderer);
    this.pixelPass = new RenderPixelatedPass(this.pixel, this.scene, this.camera, { normalEdgeStrength: 0.3, depthEdgeStrength: 0.35 });
    this.composer.addPass(this.pixelPass);
    this.composer.addPass(new OutputPass());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 4;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.room, this.links);
    this.bind();
  }

  get drawable() { return !!this.renderer; }

  setScene(layout: Layout, agents: SceneAgent[]) {
    this.layout = layout;
    this.target.set(layout.cols / 2, 0.4, layout.rows / 2);
    const keep = new Set(agents.map(entry => entry.key));
    for (const [key, robot] of this.robots) if (!keep.has(key)) { this.scene.remove(robot.group); robot.tag.remove(); this.robots.delete(key); }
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
    for (const entry of agents) this.states.set(entry.key, entry);
    for (const entry of agents) {
      const robot = this.robots.get(entry.key);
      if (!robot || (!first && robot.state === entry.state)) continue;
      const celebrate = entry.state === 'done' && robot.state !== 'done' && !first;
      robot.state = entry.state;
      this.plan(robot, first, celebrate);
      robot.tag.dataset.state = entry.state;
    }
    this.updateLinks();
  }

  select(key: string | null) {
    this.selected = key;
    for (const robot of this.robots.values()) robot.tag.classList.toggle('is-selected', robot.key === key);
  }

  /** Frames the whole room in the canvas. */
  fit() {
    if (!this.renderer || !this.layout) return;
    const width = this.canvas.clientWidth || 640, height = this.canvas.clientHeight || 420;
    this.renderer.setSize(width, height, false);
    // Smaller screens get smaller pixels, so the office stays legible on a phone.
    this.pixel = width < 640 ? 2 : 3;
    this.pixelPass?.setPixelSize(this.pixel);
    this.composer?.setSize(width, height);
    this.target.set(this.layout.cols / 2, 0.4, this.layout.rows / 2);
    this.camera.zoom = 1;
    this.placeCamera();
    // Fit the room's corners in view space.
    const corners: THREE.Vector3[] = [];
    for (const x of [0, this.layout.cols]) for (const z of [0, this.layout.rows]) for (const y of [0, WALL_H]) corners.push(new THREE.Vector3(x, y, z));
    this.camera.updateMatrixWorld();
    const view = corners.map(corner => corner.applyMatrix4(this.camera.matrixWorldInverse));
    const xs = view.map(point => point.x), ys = view.map(point => point.y);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    const aspect = width / height, margin = 1.08;
    const halfH = Math.max(h, w / aspect) * margin / 2;
    Object.assign(this.camera, { left: -halfH * aspect, right: halfH * aspect, top: halfH, bottom: -halfH });
    // Center on the room's middle in view space.
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.target.addScaledVector(right, cx).addScaledVector(up, cy);
    this.camera.updateProjectionMatrix();
    this.placeCamera();
  }

  zoom(direction: 1 | -1) { this.camera.zoom = Math.min(4, Math.max(0.6, this.camera.zoom * (direction > 0 ? 1.25 : 1 / 1.25))); this.camera.updateProjectionMatrix(); this.placeCamera(); }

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
      const dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 0);
      this.last = now;
      if (document.visibilityState === 'hidden') return;
      this.time += dt;
      this.update(dt);
      this.composer!.render(dt);
      this.placeTags();
    };
    this.frame = requestAnimationFrame(loop);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    for (const off of this.listeners) off();
    this.listeners = [];
    for (const robot of this.robots.values()) robot.tag.remove();
    this.scene.traverse(object => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) material.forEach(entry => entry.dispose()); else material?.dispose();
    });
    this.composer?.dispose();
    this.renderer?.dispose();
  }

  // ——— Camera ———

  private placeCamera() {
    const elevation = 0.78, distance = 40;
    this.camera.position.set(this.target.x + Math.sin(this.azimuth) * distance, this.target.y + distance * elevation, this.target.z + Math.cos(this.azimuth) * distance);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
    // Move the camera only by whole art pixels across the view, so edges do not crawl while panning.
    const width = this.canvas.clientWidth || 640;
    const texel = (this.camera.right - this.camera.left) / this.camera.zoom / Math.max(1, width / this.pixel);
    if (texel > 0 && Number.isFinite(texel)) {
      const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
      const r = this.camera.position.dot(right), u = this.camera.position.dot(up);
      this.camera.position.addScaledVector(right, Math.round(r / texel) * texel - r).addScaledVector(up, Math.round(u / texel) * texel - u);
      this.camera.updateMatrixWorld();
    }
    // Only the walls on the far side stay up, so nothing stands between the camera and the room.
    const toCamera = new THREE.Vector3(Math.sin(this.azimuth), 0, Math.cos(this.azimuth));
    for (const wall of this.walls) wall.group.visible = wall.normal.dot(toCamera) < -0.01;
    if (this.layout) {
      this.sun.position.set(this.layout.cols * 0.85, 14, this.layout.rows * 1.15);
      this.sun.target.position.set(this.layout.cols / 2, 0, this.layout.rows / 2);
      const reach = Math.max(this.layout.cols, this.layout.rows);
      Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 40 });
      this.sun.shadow.camera.updateProjectionMatrix();
    }
  }

  // ——— Room ———

  private material(rgb: RGB, extra: THREE.MeshStandardMaterialParameters = {}) {
    return new THREE.MeshStandardMaterial({ color: color(rgb), roughness: 0.85, metalness: 0, flatShading: true, ...extra });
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
    this.room.traverse(object => { const mesh = object as THREE.Mesh; mesh.geometry?.dispose(); (mesh.material as THREE.Material | undefined)?.dispose?.(); });
    this.room.clear();
    this.walls = []; this.screens.clear(); this.boardNotes = []; this.lamps = [];
    this.scene.background = color(p.backdrop);
    // Day: bright sky light through the windows. Night: a cool moon, low fill, and the lamps do the rest.
    this.hemi.color = color(dark ? p.window : [255, 250, 240]);
    this.hemi.groundColor = color(p.floor);
    this.hemi.intensity = dark ? 1.25 : 1.5;
    this.sun.intensity = dark ? 0.55 : 1.6;
    this.sun.color = new THREE.Color(dark ? 0xb8c8ff : 0xfff0d8);

    const { cols, rows } = layout;
    this.mesh(this.rounded(cols + 0.3, 0.3, rows + 0.3, 0.12), this.material(p.trim), [cols / 2, -0.17, rows / 2]);
    this.planks(cols, rows);
    const lounge = cols - 5;
    this.mesh(this.rounded(3.4, 0.02, 2.6, 0.01), this.material(mix(p.fabric, p.floor, 0.45), { roughness: 1 }), [lounge + 1.5, 0.03, rows - 2], this.room, false);
    this.mesh(this.rounded(3.0, 0.025, 2.2, 0.01), this.material(mix(p.fabric, p.face, 0.35), { roughness: 1 }), [lounge + 1.5, 0.04, rows - 2], this.room, false);

    // Four walls (only the two on the far side show at a time): wainscot, chair rail, windows, art.
    const wallMaterial = this.material(p.wall, { roughness: 0.95 }), trim = this.material(p.trim), panel = this.material(mix(p.wall, p.trim, 0.55));
    const glass = this.material(p.window, { roughness: 0.15, emissive: color(p.window), emissiveIntensity: dark ? 0.85 : 0.55 });
    const wall = (normal: THREE.Vector3, build: (group: THREE.Group) => void) => { const group = new THREE.Group(); build(group); this.room.add(group); this.walls.push({ group, normal }); };
    const dressing = (group: THREE.Group, length: number, along: 'x' | 'z', at0: number, inward: number, skipEnd = 0) => {
      const place = (offset: number, height: number, out = 0): [number, number, number] => along === 'x' ? [offset, height, at0 + inward * out] : [at0 + inward * out, height, offset];
      const span = (w: number, h: number, d: number) => along === 'x' ? this.rounded(w, h, d, 0.02) : this.rounded(d, h, w, 0.02);
      this.mesh(span(length, 0.8, 0.04), panel, place(length / 2, 0.4, 0.02), group, false);
      this.mesh(span(length, 0.06, 0.07), trim, place(length / 2, 0.82, 0.035), group, false);
      this.mesh(span(length, 0.1, 0.06), trim, place(length / 2, 0.05, 0.03), group, false);
      for (let offset = 1.5; offset + 1.5 <= length - skipEnd; offset += 3.5) {
        this.mesh(span(2.1, 1.15, 0.08), trim, place(offset + 0.5, 1.5, 0.02), group, false);
        this.mesh(span(1.9, 0.95, 0.02), glass, place(offset + 0.5, 1.5, 0.06), group, false);
        this.mesh(span(0.05, 0.95, 0.03), trim, place(offset + 0.5, 1.5, 0.075), group, false);
        // Framed art between windows.
        const art = offset + 2.35;
        if (art + 0.5 < length - skipEnd) {
          this.mesh(span(0.62, 0.78, 0.05), this.material(p.wood), place(art, 1.55, 0.03), group, false);
          this.mesh(span(0.5, 0.66, 0.02), this.material(p.face), place(art, 1.55, 0.06), group, false);
          this.mesh(span(0.3, 0.24, 0.02), this.material(p.art), place(art - 0.05, 1.62, 0.075), group, false);
          this.mesh(span(0.18, 0.18, 0.02), this.material(p.agents[0]!), place(art + 0.1, 1.42, 0.08), group, false);
        }
      }
    };
    wall(new THREE.Vector3(0, 0, -1), group => {
      this.mesh(this.rounded(cols + 0.3, WALL_H, 0.16, 0.04), wallMaterial, [cols / 2, WALL_H / 2, -0.08], group);
      dressing(group, cols, 'x', 0, 1, 6);
      this.board(group, lounge);
    });
    wall(new THREE.Vector3(-1, 0, 0), group => {
      this.mesh(this.rounded(0.16, WALL_H, rows + 0.3, 0.04), wallMaterial, [-0.08, WALL_H / 2, rows / 2], group);
      dressing(group, rows - 5, 'z', 0, 1);
      // A wall clock above the bookshelf.
      this.mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 20), this.material(p.face), [0.04, 2.0, rows - 3], group, false).rotation.z = Math.PI / 2;
      const hand = this.mesh(new THREE.BoxGeometry(0.02, 0.14, 0.02), this.material(p.ink), [0.08, 2.04, rows - 3], group, false); hand.rotation.x = 0.6;
    });
    wall(new THREE.Vector3(0, 0, 1), group => { this.mesh(this.rounded(cols + 0.3, WALL_H, 0.16, 0.04), wallMaterial, [cols / 2, WALL_H / 2, rows + 0.08], group); dressing(group, cols, 'x', rows, -1); });
    wall(new THREE.Vector3(1, 0, 0), group => { this.mesh(this.rounded(0.16, WALL_H, rows + 0.3, 0.04), wallMaterial, [cols + 0.08, WALL_H / 2, rows / 2], group); dressing(group, rows, 'z', cols, -1); });

    for (const object of layout.objects) this.furniture(object);
    this.lightLamps(dark);
    this.placeCamera();
    this.paintScreens();
    this.paintBoard();
  }

  /** A wood plank floor: staggered boards in two tones with a little variation, as one instanced mesh. */
  private planks(cols: number, rows: number) {
    const p = this.palette, width = 0.5, gap = 0.02;
    const boards: { x: number; z: number; length: number }[] = [];
    for (let line = 0; line < rows / width; line++) {
      let x = -((line * 1.3) % 2.6);
      while (x < cols) {
        const from = Math.max(0, x), to = Math.min(cols, x + 2.6);
        if (to - from > 0.05) boards.push({ x: (from + to) / 2, z: line * width + width / 2, length: to - from - gap });
        x += 2.6;
      }
    }
    const geometry = new THREE.BoxGeometry(1, 0.04, width - gap);
    const instanced = new THREE.InstancedMesh(geometry, this.material([255, 255, 255], { roughness: 0.75 }), boards.length);
    const matrix = new THREE.Matrix4(), tint = new THREE.Color();
    boards.forEach((board, index) => {
      matrix.makeScale(board.length, 1, 1).setPosition(board.x, 0, board.z);
      instanced.setMatrixAt(index, matrix);
      const n = Math.abs(Math.sin(index * 12.9898) * 43758.5453) % 1;
      instanced.setColorAt(index, tint.copy(color(mix(p.floor, p['floor-alt'], n * 0.7))));
    });
    instanced.receiveShadow = true;
    this.room.add(instanced);
  }

  /** Lamps glow at night: shades light up and the lights warm the room around them. */
  private lightLamps(dark: boolean) {
    for (const lamp of this.lamps) {
      lamp.shade.emissiveIntensity = dark ? 1.6 : 0.15;
      if (lamp.light) lamp.light.intensity = dark ? 2.4 : 0;
    }
  }

  /** The approvals board on the back wall: notes in three columns; red ones stand for clicks the person owes. */
  private board(group: THREE.Group, x: number) {
    const p = this.palette;
    this.mesh(this.rounded(2.8, 1.3, 0.06, 0.03), this.material(p.trim), [x + 1.5, 1.3, 0.04], group, false);
    this.mesh(new THREE.BoxGeometry(2.65, 1.15, 0.03), this.material(p.desk, { roughness: 0.6 }), [x + 1.5, 1.3, 0.08], group, false);
    for (let column = 0; column < 3; column++) for (let row = 0; row < 3; row++) {
      const note = this.mesh(new THREE.BoxGeometry(0.32, 0.22, 0.02), this.material(p.trim), [x + 0.72 + column * 0.78, 1.66 - row * 0.33, 0.1], group, false);
      this.boardNotes.push(note);
    }
  }

  private paintBoard() {
    const p = this.palette;
    const waiting = [...this.states.values()].filter(entry => entry.state === 'waiting').length;
    const calm = [p.agents[0]!, p.agents[1]!, p.warn, p.agents[3]!, p.ok, p.agents[2]!, p.agents[4]!, p.ok, p.agents[5]!];
    const notes = [...Array.from({ length: Math.min(3, waiting) }, () => p.alert), ...calm];
    this.boardNotes.forEach((note, index) => {
      const material = note.material as THREE.MeshStandardMaterial, tint = notes[index % notes.length]!;
      material.color = color(tint); material.emissive = color(tint); material.emissiveIntensity = index < Math.min(3, waiting) ? 0.35 : 0.05;
    });
  }

  private furniture(object: OfficeObject) {
    const p = this.palette, { x, y, w, d } = object;
    switch (object.kind) {
      case 'desk': {
        const owner = object.owner ? this.robots.get(object.owner)?.tint : undefined;
        const top = this.material(p.desk, { roughness: 0.55 }), leg = this.material(p.trim);
        this.mesh(this.rounded(w - 0.1, 0.07, d - 0.2, 0.03), top, [x + w / 2, 0.72, y + 0.5]);
        for (const [lx, lz] of [[0.12, 0.2], [w - 0.12, 0.2], [0.12, 0.8], [w - 0.12, 0.8]] as const) this.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 8), leg, [x + lx, 0.35, y + lz]);
        // A strip in the owner's color, so each desk says whose it is.
        if (owner) this.mesh(this.rounded(w - 0.2, 0.05, 0.04, 0.02), this.material(owner), [x + w / 2, 0.68, y + 0.92], this.room, false);
        // A laptop on the first half facing the seat (behind the desk), low enough to see the robot's face over it; a mug and a notebook beside.
        const shellMaterial = this.material(p.trim, { roughness: 0.4 });
        this.mesh(this.rounded(0.5, 0.025, 0.34, 0.01), shellMaterial, [x + 0.5, 0.77, y + 0.45]);
        const lid = this.mesh(this.rounded(0.5, 0.32, 0.02, 0.01), shellMaterial, [x + 0.5, 0.92, y + 0.63]);
        lid.rotation.x = 0.28;
        const screen = this.material(p.screen, { roughness: 0.3, emissive: color(p.glow), emissiveIntensity: 0 });
        const glow = this.mesh(new THREE.BoxGeometry(0.44, 0.27, 0.005), screen, [x + 0.5, 0.92, y + 0.615], this.room, false);
        glow.rotation.x = 0.28;
        if (object.owner) this.screens.set(object.owner, screen);
        this.mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 12), this.material(owner ?? p.face), [x + 1.2, 0.8, y + 0.65]);
        this.mesh(this.rounded(0.34, 0.03, 0.26, 0.01), this.material(p.face), [x + 1.05, 0.77, y + 0.35], this.room, false).rotation.y = 0.2;
        // A small succulent and a desk lamp at the far end; the lamp only lights at night (the first desks also cast light).
        this.mesh(this.rounded(0.12, 0.1, 0.12, 0.02), this.material(p.pot), [x + 1.45, 0.8, y + 0.7]);
        this.mesh(new THREE.IcosahedronGeometry(0.08, 0), this.material(p.leaf), [x + 1.45, 0.9, y + 0.7]);
        const metal = this.material(p.ink, { roughness: 0.45 });
        this.mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.025, 12), metal, [x + 1.75, 0.77, y + 0.3]);
        const arm = this.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 5), metal, [x + 1.72, 0.97, y + 0.38]); arm.rotation.x = 0.35;
        const head = this.mesh(new THREE.ConeGeometry(0.09, 0.13, 12, 1, true), this.material(p.ink, { side: THREE.DoubleSide }), [x + 1.68, 1.15, y + 0.48], this.room, false); head.rotation.x = -0.6;
        const bulb = this.material(p.lamp, { emissive: color(p.lamp), emissiveIntensity: 0 });
        this.mesh(new THREE.SphereGeometry(0.035, 8, 6), bulb, [x + 1.67, 1.11, y + 0.51], this.room, false);
        const lit = [...this.layout!.desks.keys()].indexOf(object.owner ?? '') < 4;
        const light = lit ? new THREE.PointLight(color(p.lamp), 0, 2.2, 1.8) : undefined;
        if (light) { light.position.set(x + 1.6, 1.0, y + 0.55); this.room.add(light); }
        this.lamps.push({ shade: bulb, light });
        // Chair behind the desk, its back to the wall.
        const chair = this.material(shade(p.trim, 0.8), { roughness: 0.7 });
        this.mesh(this.rounded(0.46, 0.08, 0.44, 0.04), chair, [x + 0.5, 0.42, y - 0.5]);
        this.mesh(this.rounded(0.44, 0.42, 0.07, 0.04), chair, [x + 0.5, 0.68, y - 0.74]);
        this.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8), leg, [x + 0.5, 0.2, y - 0.5]);
        this.mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 16), leg, [x + 0.5, 0.02, y - 0.5], this.room, false);
        break;
      }
      case 'coffee': {
        this.mesh(this.rounded(0.8, 0.9, d - 0.15, 0.05), this.material(p.wood, { roughness: 0.65 }), [x + 0.5, 0.45, y + d / 2]);
        this.mesh(this.rounded(0.42, 0.45, 0.4, 0.05), this.material(p.ink, { roughness: 0.35 }), [x + 0.5, 1.12, y + 0.5]);
        this.mesh(new THREE.SphereGeometry(0.035, 12, 8), this.material(p.alert, { emissive: color(p.alert), emissiveIntensity: 0.8 }), [x + 0.28, 1.2, y + 0.5], this.room, false);
        for (const offset of [1.1, 1.35]) this.mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 12), this.material(p.face), [x + 0.5, 0.95, y + offset]);
        this.mesh(this.rounded(0.16, 0.14, 0.16, 0.03), this.material(p.pot), [x + 0.5, 0.97, y + 1.75]);
        for (const [dy, r] of [[1.1, 0.11], [1.2, 0.08]] as const) this.mesh(new THREE.IcosahedronGeometry(r, 0), this.material(p.leaf), [x + 0.5, dy, y + 1.75]);
        break;
      }
      case 'sofa': {
        const fabric = this.material(p.fabric, { roughness: 0.95 });
        this.mesh(this.rounded(w - 0.1, 0.32, 0.8, 0.12), fabric, [x + w / 2, 0.2, y + 0.55]);
        this.mesh(this.rounded(w - 0.1, 0.55, 0.22, 0.1), fabric, [x + w / 2, 0.45, y + 0.12]);
        for (const side of [0.12, w - 0.12]) this.mesh(this.rounded(0.22, 0.45, 0.8, 0.1), fabric, [x + side, 0.3, y + 0.55]);
        for (let seat = 0; seat < w; seat++) this.mesh(this.rounded(0.86, 0.1, 0.62, 0.05), this.material(shade(p.fabric, 1.08), { roughness: 1 }), [x + seat + 0.5, 0.4, y + 0.6]);
        for (const [cx, tint] of [[0.45, p.art], [w - 0.45, p.lamp]] as const) this.mesh(this.rounded(0.32, 0.3, 0.12, 0.06), this.material(tint, { roughness: 1 }), [x + cx, 0.6, y + 0.3]).rotation.z = cx < 1 ? 0.2 : -0.2;
        break;
      }
      case 'table':
        this.mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 32), this.material(p.wood, { roughness: 0.6 }), [x + 0.5, 0.42, y + 0.5]);
        this.mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.4, 10), this.material(p.trim), [x + 0.5, 0.2, y + 0.5]);
        this.mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 12), this.material(p.face), [x + 0.3, 0.5, y + 0.4]);
        {
          // A small table lamp, lit at night.
          this.mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.16, 10), this.material(p.pot), [x + 0.62, 0.53, y + 0.6]);
          const glow = this.material(p.lamp, { emissive: color(p.lamp), emissiveIntensity: 0, side: THREE.DoubleSide, roughness: 1 });
          this.mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.16, 12, 1, true), glow, [x + 0.62, 0.7, y + 0.6], this.room, false);
          const light = new THREE.PointLight(color(p.lamp), 0, 3, 1.6);
          light.position.set(x + 0.62, 0.7, y + 0.6);
          this.room.add(light);
          this.lamps.push({ shade: glow, light });
        }
        break;
      case 'shelf': {
        const wood = this.material(p.wood, { roughness: 0.7 });
        this.mesh(this.rounded(0.45, 1.8, d - 0.1, 0.03), wood, [x + 0.25, 0.9, y + d / 2]);
        for (let level = 0; level < 4; level++) for (let i = 0; i < 5; i++) {
          const book = this.mesh(this.rounded(0.24, 0.3 + ((i * 7 + level * 3) % 4) * 0.03, 0.12, 0.015), this.material(p.agents[(i + level) % p.agents.length]!, { roughness: 0.8 }), [x + 0.42, 0.32 + level * 0.42, y + 0.25 + i * 0.3], this.room, false);
          book.rotation.x = ((i + level) % 3 - 1) * 0.06;
        }
        // A trailing plant on top, its vines hanging over the front.
        this.mesh(this.rounded(0.2, 0.16, 0.2, 0.03), this.material(p.pot), [x + 0.25, 1.88, y + 0.5]);
        const vine = this.material(p.leaf);
        for (let i = 0; i < 4; i++) {
          const length = 0.35 + i * 0.12, z = y + 0.35 + i * 0.12;
          this.mesh(new THREE.BoxGeometry(0.02, length, 0.02), this.material(shade(p.plant, 0.85)), [x + 0.47, 1.9 - length / 2, z], this.room, false);
          for (let k = 0; k < 3; k++) this.mesh(new THREE.IcosahedronGeometry(0.045, 0), vine, [x + 0.48, 1.85 - k * length / 3, z + (k % 2 ? 0.03 : -0.03)], this.room, false);
        }
        break;
      }
      case 'plant': {
        this.mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.36, 10), this.material(p.pot, { roughness: 0.7 }), [x + 0.5, 0.18, y + 0.5]);
        const leaves = this.material(p.plant), light = this.material(p.leaf);
        for (const [dx, dy, dz, r, tone] of [[0, 0.58, 0, 0.27, 0], [0.13, 0.78, 0.06, 0.2, 1], [-0.12, 0.74, -0.05, 0.2, 0], [0.02, 0.95, -0.02, 0.15, 1]] as const)
          this.mesh(new THREE.IcosahedronGeometry(r, 0), tone ? light : leaves, [x + 0.5 + dx, dy, y + 0.5 + dz]).rotation.set(dx * 4, dy * 3, dz * 5);
        break;
      }
      case 'monstera': {
        // A big floor plant: a wide pot and broad split leaves on stems, fanned out.
        this.mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.42, 12), this.material(p.pot, { roughness: 0.7 }), [x + 0.5, 0.21, y + 0.5]);
        this.mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 12), this.material(p.wood), [x + 0.5, 0.42, y + 0.5], this.room, false);
        const leaf = this.material(p.plant, { side: THREE.DoubleSide }), young = this.material(p.leaf, { side: THREE.DoubleSide }), stem = this.material(shade(p.plant, 0.8));
        for (let i = 0; i < 7; i++) {
          const angle = i / 7 * Math.PI * 2, tilt = 0.5 + (i % 3) * 0.18, height = 0.85 + (i % 4) * 0.2;
          const pivot = new THREE.Group(); pivot.position.set(x + 0.5, 0.42, y + 0.5); pivot.rotation.set(0, angle, 0); this.room.add(pivot);
          const stalk = this.mesh(new THREE.CylinderGeometry(0.012, 0.016, height, 4), stem, [0, height / 2, 0.12], pivot); stalk.rotation.x = tilt * 0.5;
          const blade = this.mesh(new THREE.CircleGeometry(0.24, 7), i % 2 ? young : leaf, [0, height, 0.32 + tilt * 0.2], pivot); blade.rotation.set(-Math.PI / 2 + tilt, 0, i);
        }
        break;
      }
      case 'snake': {
        this.mesh(this.rounded(0.34, 0.36, 0.34, 0.04), this.material(p.face, { roughness: 0.6 }), [x + 0.5, 0.18, y + 0.5]);
        const blade = this.material(p.plant), edge = this.material(p.leaf);
        for (let i = 0; i < 6; i++) {
          const h = 0.6 + (i * 37 % 5) * 0.09, a = i * 1.1;
          const part = this.mesh(new THREE.ConeGeometry(0.05, h, 4), i % 2 ? edge : blade, [x + 0.5 + Math.cos(a) * 0.08, 0.36 + h / 2, y + 0.5 + Math.sin(a) * 0.08]);
          part.rotation.set(Math.sin(a) * 0.15, a, Math.cos(a) * 0.15); part.scale.set(1, 1, 0.35);
        }
        break;
      }
      case 'lamp': {
        // A floor lamp: base, pole and a fabric shade with a bulb; lit at night.
        const metal = this.material(p.ink, { roughness: 0.4 });
        this.mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.04, 16), metal, [x + 0.5, 0.02, y + 0.5]);
        this.mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.36, 6), metal, [x + 0.5, 0.7, y + 0.5]);
        const shadeMaterial = this.material(p.lamp, { emissive: color(p.lamp), emissiveIntensity: 0, side: THREE.DoubleSide, roughness: 1 });
        this.mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.3, 14, 1, true), shadeMaterial, [x + 0.5, 1.48, y + 0.5], this.room, false);
        const light = new THREE.PointLight(color(p.lamp), 0, 5, 1.5);
        light.position.set(x + 0.5, 1.35, y + 0.5);
        this.room.add(light);
        this.lamps.push({ shade: shadeMaterial, light });
        break;
      }
      case 'board': break; // Built with its wall.
    }
  }

  private paintScreens() {
    for (const [key, screen] of this.screens) {
      const state = this.robots.get(key)?.state;
      const on = state === 'working' || state === 'stuck';
      screen.color = color(on ? (state === 'stuck' ? this.palette.warn : this.palette.glow) : this.palette.screen);
      screen.emissive = color(state === 'stuck' ? this.palette.warn : this.palette.glow);
      screen.emissiveIntensity = on ? 0.7 : 0;
    }
  }

  // ——— Robots ———

  private makeRobot(entry: SceneAgent, seat: [number, number]): Robot {
    const p = this.palette;
    const materials = {
      body: this.material(entry.color, { roughness: 0.45 }),
      light: this.material(entry.color, { emissive: color(entry.color), emissiveIntensity: 0.9, roughness: 0.3 }),
      shell: this.material(p.face, { roughness: 0.35 }),
      eye: this.material(p.glow, { emissive: color(p.glow), emissiveIntensity: 1.2 }),
    };
    const visor = this.material(p.ink, { roughness: 0.15, metalness: 0.1 });
    const eyeMaterial = materials.eye;
    const group = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
    group.add(body);
    const limb = (radius: number, length: number, material: THREE.Material, pivot: [number, number, number]) => {
      const joint = new THREE.Group(); joint.position.set(...pivot);
      const part = this.mesh(new THREE.CapsuleGeometry(radius, length, 4, 10), material, [0, -length / 2 - radius * 0.6, 0], joint);
      part.userData.robot = entry.key;
      body.add(joint);
      return joint;
    };
    const legL = limb(0.055, 0.14, materials.body, [-0.08, 0.27, 0]), legR = limb(0.055, 0.14, materials.body, [0.08, 0.27, 0]);
    const torso = this.mesh(new THREE.CapsuleGeometry(0.17, 0.14, 6, 16), materials.body, [0, 0.45, 0], body);
    this.mesh(new THREE.SphereGeometry(0.045, 12, 10), materials.light, [0, 0.47, 0.16], body, false);
    const armL = limb(0.045, 0.17, materials.body, [-0.22, 0.56, 0]), armR = limb(0.045, 0.17, materials.body, [0.22, 0.56, 0]);
    head.position.set(0, 0.84, 0);
    body.add(head);
    const shell = this.mesh(new THREE.SphereGeometry(0.21, 24, 18), materials.shell, [0, 0, 0], head);
    shell.scale.set(1.08, 0.94, 1);
    const face = this.mesh(this.rounded(0.3, 0.18, 0.08, 0.06), visor, [0, -0.01, 0.17], head, false);
    const eyes = [-0.06, 0.06].map(dx => this.mesh(new THREE.CapsuleGeometry(0.022, 0.03, 4, 8), eyeMaterial, [dx, 0, 0.215], head, false));
    this.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6), materials.shell, [0, 0.25, 0], head, false);
    this.mesh(new THREE.SphereGeometry(0.04, 12, 10), materials.light, [0, 0.32, 0], head, false);
    for (const side of [-1, 1]) this.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 14), materials.body, [side * 0.225, 0, 0], head, false).rotation.z = Math.PI / 2;
    for (const part of [torso, shell, face, ...eyes]) part.userData.robot = entry.key;
    // Over-the-head signs: "!" when a click is awaited, three dots while working, a swirl when stuck.
    const bang = new THREE.Group();
    const alert = this.material(p.alert, { emissive: color(p.alert), emissiveIntensity: 0.6 });
    this.mesh(this.rounded(0.07, 0.22, 0.07, 0.03), alert, [0, 0.08, 0], bang, false);
    this.mesh(new THREE.SphereGeometry(0.045, 12, 10), alert, [0, -0.1, 0], bang, false);
    bang.position.set(0, 1.45, 0); bang.visible = false; group.add(bang);
    const dots = new THREE.Group();
    for (let i = 0; i < 3; i++) this.mesh(new THREE.SphereGeometry(0.035, 10, 8), this.material(p.glow, { emissive: color(p.glow), emissiveIntensity: 1 }), [(i - 1) * 0.1, 0, 0], dots, false);
    dots.position.set(0, 1.35, 0); dots.visible = false; group.add(dots);
    const swirl = this.mesh(new THREE.TorusGeometry(0.12, 0.022, 8, 24, Math.PI * 1.5), this.material(p.warn, { emissive: color(p.warn), emissiveIntensity: 0.5 }), [0, 1.38, 0], group, false);
    swirl.rotation.x = Math.PI / 2; swirl.visible = false;
    group.position.copy(at(...seat));
    group.scale.setScalar(ROBOT_SCALE);
    const tag = document.createElement('div');
    tag.className = 'office-tag';
    tag.dataset.state = 'idle';
    tag.innerHTML = '<i aria-hidden="true"></i><span></span>';
    tag.querySelector('span')!.textContent = entry.name;
    tag.addEventListener('click', () => { this.select(entry.key); this.options.onSelect(entry.key); });
    this.overlay.appendChild(tag);
    return { key: entry.key, name: entry.name, tint: entry.color, group, body, head, armL, armR, legL, legR, eyes, bang, dots, swirl, materials, tag,
      x: seat[0], y: seat[1], path: [], heading: 0, pose: 'sit', effect: null, state: 'idle', spot: null, until: 0, cheerUntil: 0, blinkAt: Math.random() * 4, phase: Math.random() * 6 };
  }

  private paintRobot(robot: Robot) {
    const tint = color(robot.tint);
    robot.materials.body.color = tint;
    robot.materials.light.color = tint; robot.materials.light.emissive = tint;
    robot.materials.shell.color = color(this.palette.face);
    robot.materials.eye.color = color(this.palette.glow); robot.materials.eye.emissive = color(this.palette.glow);
  }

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
      // At the desk the robot faces the room over its laptop; at the board it faces the board.
      robot.heading = robot.state === 'waiting' ? Math.PI : 0;
      if (celebrate) { robot.heading = 0; this.burst(robot); }
    };
    if (intent.target) this.walk(robot, intent.target, instant || this.options.reducedMotion(), settle);
    else settle();
  }

  private wander(robot: Robot, instant: boolean) {
    const layout = this.layout!;
    const taken = new Set([...this.robots.values()].filter(other => other !== robot && other.spot !== null).map(other => other.spot));
    const free = layout.idle.map((_, index) => index).filter(index => !taken.has(index));
    const home = layout.desks.get(robot.key)?.seat;
    if (!free.length || Math.random() < 0.3 || this.options.reducedMotion() || instant) {
      if (home) this.walk(robot, home, instant || this.options.reducedMotion(), () => { robot.pose = 'sit'; robot.heading = 0; });
      robot.until = this.time + 8 + Math.random() * 10;
      return;
    }
    const spot = free[Math.floor(Math.random() * free.length)]!;
    robot.spot = spot;
    const place = layout.idle[spot]!;
    this.walk(robot, place.at, false, () => { robot.pose = place.sit ? 'sit' : 'stand'; robot.heading = place.sit ? 0 : Math.random() * Math.PI * 2; });
    robot.until = this.time + 7 + Math.random() * 10;
  }

  private walk(robot: Robot, target: [number, number], instant: boolean, then: () => void) {
    const layout = this.layout!;
    robot.pose = 'stand';
    if (instant) { robot.x = target[0]; robot.y = target[1]; robot.path = []; then(); return; }
    const path = findPath(layout.cols, layout.rows, (x, y) => walkable(layout, x, y), [Math.round(robot.x), Math.round(robot.y)], target);
    robot.path = path ?? []; robot.arrive = then;
    if (!path) { robot.x = target[0]; robot.y = target[1]; then(); } else if (!path.length) then();
  }

  private burst(robot: Robot) {
    if (this.options.reducedMotion()) return;
    const colors = [...this.palette.agents, this.palette.warn, this.palette.ok];
    const origin = robot.group.position.clone().setY(1.2 * ROBOT_SCALE);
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
      } else if (robot.state === 'idle' && this.time > robot.until) this.wander(robot, false);
      this.pose(robot, moving, still, dt);
    }
    for (const line of this.links.children as THREE.Line[]) {
      const from = this.robots.get(line.userData.from), to = this.robots.get(line.userData.to);
      if (!from || !to) continue;
      line.geometry.setFromPoints([from.group.position.clone().setY(1.15 * ROBOT_SCALE), to.group.position.clone().setY(1.15 * ROBOT_SCALE)]);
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
    // Seated at a desk, the robot sits a little back on the chair.
    if (sitting && this.layout?.desks.get(robot.key)?.seat.join() === `${robot.x},${robot.y}`) position.z -= 0.02;
    robot.group.position.copy(position);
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
      if (robot.effect === 'type') { armL = armR = -1.2; if (!still) { armL += Math.sin(t * 18) * 0.12; armR += Math.sin(t * 18 + 1.6) * 0.12; } }
      if (robot.effect === 'hand') { armR = -Math.PI * 0.92 + (still ? 0 : Math.sin(t * 6) * 0.15); armRz = 0.15; }
      if (robot.effect === 'sweat') { armL = armR = -0.3; }
      if (cheering) { armL = armR = -Math.PI * 0.85; armLz = -0.4; armRz = 0.4; }
    }
    robot.armL.rotation.set(armL, 0, armLz);
    robot.armR.rotation.set(armR, 0, armRz);
    robot.head.rotation.z = robot.effect === 'sweat' && !moving && !still ? Math.sin(t * 2.5) * 0.12 : 0;
    robot.head.rotation.x = robot.effect === 'type' && !moving ? 0.12 : 0;
    // Blink now and then.
    const blinking = !still && (t % 4.2) > 4.05;
    for (const eye of robot.eyes) eye.scale.y = blinking ? 0.15 : 1;
    const sign = robot.effect === 'hand' && !moving;
    robot.bang.visible = sign;
    if (sign) { robot.bang.position.y = 1.48 + (still ? 0 : Math.sin(t * 4) * 0.05); robot.bang.rotation.y = -robot.group.rotation.y + this.azimuth; }
    robot.dots.visible = robot.effect === 'type' && !moving;
    if (robot.dots.visible) {
      robot.dots.position.y = 1.36 + (sitting ? SEAT_LIFT : 0);
      robot.dots.rotation.y = -robot.group.rotation.y + this.azimuth;
      robot.dots.children.forEach((dot, index) => { dot.position.y = still ? 0 : Math.max(0, Math.sin(t * 6 - index * 0.9)) * 0.06; });
    }
    robot.swirl.visible = robot.effect === 'sweat' && !moving;
    if (robot.swirl.visible) { robot.swirl.rotation.z = still ? 0 : t * 4; robot.swirl.position.y = 1.38 + (sitting ? SEAT_LIFT : 0); }
  }

  // ——— Tags and input ———

  private placeTags() {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
    const point = new THREE.Vector3();
    const placed: [number, number, number, number][] = [];
    const order = [...this.robots.values()].sort((left, right) => Number(right.key === this.selected) - Number(left.key === this.selected) || rank(right.state) - rank(left.state));
    for (const robot of order) {
      point.copy(robot.group.position).setY((robot.body.position.y + 1.72) * ROBOT_SCALE);
      point.project(this.camera);
      const visible = point.z < 1 && point.x > -1.2 && point.x < 1.2 && point.y > -1.2 && point.y < 1.2;
      robot.tag.hidden = !visible;
      if (!visible) continue;
      const w = robot.tag.offsetWidth || 70, h = robot.tag.offsetHeight || 22;
      const sx = (point.x + 1) / 2 * width - w / 2;
      let sy = (1 - point.y) / 2 * height - h;
      for (let tries = 0; tries < 5 && placed.some(([px, py, pw, ph]) => sx < px + pw && sx + w > px && sy < py + ph && sy + h > py); tries++) sy -= h + 3;
      placed.push([sx, sy, w, h]);
      robot.tag.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy)}px)`;
    }
  }

  private bind() {
    const on = <K extends keyof HTMLElementEventMap>(type: K, handler: (event: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
      this.canvas.addEventListener(type, handler as EventListener, options);
      this.listeners.push(() => this.canvas.removeEventListener(type, handler as EventListener));
    };
    const pick = (event: PointerEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      this.raycaster.setFromCamera(ndc, this.camera);
      const hit = this.raycaster.intersectObjects([...this.robots.values()].map(robot => robot.group), true).find(entry => entry.object.userData.robot);
      return (hit?.object.userData.robot as string | undefined) ?? null;
    };
    on('pointerdown', event => { this.drag = { x: event.clientX, y: event.clientY, target: this.target.clone(), moved: false }; this.canvas.setPointerCapture?.(event.pointerId); });
    on('pointermove', event => {
      if (this.drag) {
        const dx = event.clientX - this.drag.x, dy = event.clientY - this.drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) this.drag.moved = true;
        if (!this.drag.moved) return;
        // Move the look-at point across the floor so the room follows the pointer.
        const perPixel = (this.camera.right - this.camera.left) / this.camera.zoom / (this.canvas.clientWidth || 1);
        const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).setY(0).normalize();
        const forward = new THREE.Vector3(-Math.sin(this.azimuth), 0, -Math.cos(this.azimuth));
        this.target.copy(this.drag.target).addScaledVector(right, -dx * perPixel).addScaledVector(forward, dy * perPixel * 1.4);
        this.placeCamera();
      } else {
        this.hovered = pick(event);
        this.canvas.style.cursor = this.hovered ? 'pointer' : 'grab';
      }
    });
    on('pointerup', event => {
      const drag = this.drag; this.drag = null;
      if (drag && !drag.moved) { const key = pick(event); this.select(key); this.options.onSelect(key); }
    });
    on('wheel', event => { event.preventDefault(); this.zoom(event.deltaY < 0 ? 1 : -1); }, { passive: false });
  }
}

const rank = (state: OfficeState) => ({ waiting: 4, working: 3, stuck: 2, done: 1, idle: 0 })[state];
const shade = ([r, g, b]: RGB, factor: number): RGB => [Math.round(r * factor), Math.round(g * factor), Math.round(b * factor)];
const mix = (a: RGB, b: RGB, t: number): RGB => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
