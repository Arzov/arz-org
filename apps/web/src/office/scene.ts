/**
 * The agent office in 3D (three.js): a soft low-poly room seen through an isometric orthographic camera, with friendly robots
 * that walk A* paths between their desk, the approvals board and the lounge as their state changes. Name tags are HTML laid
 * over the canvas, so they use the app's own styles and theme.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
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
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
    } catch { this.renderer = null; }
    if (!this.renderer) return;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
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

  zoom(direction: 1 | -1) { this.camera.zoom = Math.min(4, Math.max(0.6, this.camera.zoom * (direction > 0 ? 1.2 : 1 / 1.2))); this.camera.updateProjectionMatrix(); }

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
      this.renderer!.render(this.scene, this.camera);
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
    this.renderer?.dispose();
  }

  // ——— Camera ———

  private placeCamera() {
    const elevation = 0.78, distance = 40;
    this.camera.position.set(this.target.x + Math.sin(this.azimuth) * distance, this.target.y + distance * elevation, this.target.z + Math.cos(this.azimuth) * distance);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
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
    return new THREE.MeshStandardMaterial({ color: color(rgb), roughness: 0.78, metalness: 0, ...extra });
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
    this.walls = []; this.screens.clear(); this.boardNotes = [];
    this.scene.background = color(p.backdrop);
    this.hemi.color = color(dark ? p.window : [255, 255, 255]);
    this.hemi.groundColor = color(p.floor);
    // The dark room is lit like an office in the evening: cool fill light, a dimmer sun, glowing windows and screens.
    this.hemi.intensity = dark ? 2.6 : 1.55;
    this.sun.intensity = dark ? 1.5 : 1.45;
    this.sun.color = new THREE.Color(dark ? 0xc9d6ff : 0xfff1dc);

    const { cols, rows } = layout;
    this.mesh(this.rounded(cols + 0.3, 0.3, rows + 0.3, 0.12), this.material(p.trim), [cols / 2, -0.17, rows / 2]);
    this.mesh(new THREE.BoxGeometry(cols, 0.02, rows), this.material(shade(p.floor, 0.93)), [cols / 2, -0.02, rows / 2], this.room, false);
    // Floor tiles in two tones, slightly inset so the seams read.
    const tileA = this.material(p.floor), tileB = this.material(p['floor-alt']);
    const tile = this.rounded(0.985, 0.04, 0.985, 0.015);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) this.mesh(tile, (x + y) % 2 ? tileB : tileA, [x + 0.5, 0.0, y + 0.5], this.room, false);
    // A rug under the lounge.
    const lounge = cols - 5;
    this.mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.02, 48), this.material(mix(p.fabric, p.floor, 0.55), { roughness: 1 }), [lounge + 1.5, 0.035, rows - 2.1], this.room, false).scale.set(1, 1, 0.8);

    // Four walls; only the two on the far side are shown at a time.
    const wallMaterial = this.material(p.wall, { roughness: 0.92 }), trim = this.material(p.trim);
    const glass = this.material(p.window, { roughness: 0.15, emissive: color(p.window), emissiveIntensity: dark ? 0.7 : 0.6 });
    const wall = (normal: THREE.Vector3, build: (group: THREE.Group) => void) => { const group = new THREE.Group(); build(group); this.room.add(group); this.walls.push({ group, normal }); };
    const windows = (group: THREE.Group, length: number, place: (offset: number) => [number, number, number], rotate: number, skipEnd = 0, inward: [number, number, number] = [0, 0, 0]) => {
      const ahead = (offset: number, by: number): [number, number, number] => { const [a, b, c] = place(offset); return [a + inward[0] * by, b, c + inward[2] * by]; };
      for (let offset = 1.5; offset + 1.5 <= length - skipEnd; offset += 3.5) {
        const frame = this.mesh(this.rounded(2.1, 1.25, 0.08, 0.03), trim, place(offset), group, false); frame.rotation.y = rotate;
        const pane = this.mesh(new THREE.BoxGeometry(1.9, 1.05, 0.02), glass, ahead(offset, 0.05), group, false); pane.rotation.y = rotate;
        const bar = this.mesh(new THREE.BoxGeometry(0.05, 1.05, 0.03), trim, ahead(offset, 0.065), group, false); bar.rotation.y = rotate;
      }
    };
    wall(new THREE.Vector3(0, 0, -1), group => {
      this.mesh(this.rounded(cols + 0.3, WALL_H, 0.16, 0.04), wallMaterial, [cols / 2, WALL_H / 2, -0.08], group);
      this.mesh(new THREE.BoxGeometry(cols, 0.12, 0.05), trim, [cols / 2, 0.06, 0.02], group, false);
      windows(group, cols, offset => [offset + 0.5, 1.35, 0.02], 0, 6, [0, 0, 1]);
      this.board(group, lounge);
    });
    wall(new THREE.Vector3(-1, 0, 0), group => {
      this.mesh(this.rounded(0.16, WALL_H, rows + 0.3, 0.04), wallMaterial, [-0.08, WALL_H / 2, rows / 2], group);
      this.mesh(new THREE.BoxGeometry(0.05, 0.12, rows), trim, [0.02, 0.06, rows / 2], group, false);
      windows(group, rows - 4, offset => [0.02, 1.35, offset + 0.5], Math.PI / 2, 0, [1, 0, 0]);
    });
    wall(new THREE.Vector3(0, 0, 1), group => { this.mesh(this.rounded(cols + 0.3, WALL_H, 0.16, 0.04), wallMaterial, [cols / 2, WALL_H / 2, rows + 0.08], group); windows(group, cols, offset => [offset + 0.5, 1.35, rows - 0.02], 0, 0, [0, 0, -1]); });
    wall(new THREE.Vector3(1, 0, 0), group => { this.mesh(this.rounded(0.16, WALL_H, rows + 0.3, 0.04), wallMaterial, [cols + 0.08, WALL_H / 2, rows / 2], group); windows(group, rows, offset => [cols - 0.02, 1.35, offset + 0.5], Math.PI / 2, 0, [-1, 0, 0]); });

    for (const object of layout.objects) this.furniture(object);
    this.placeCamera();
    this.paintScreens();
    this.paintBoard();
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
        this.mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 12), this.material(owner ?? p.face), [x + 1.55, 0.8, y + 0.4]);
        this.mesh(this.rounded(0.34, 0.03, 0.26, 0.01), this.material(p.face), [x + 1.15, 0.77, y + 0.4], this.room, false).rotation.y = 0.2;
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
        break;
      }
      case 'sofa': {
        const fabric = this.material(p.fabric, { roughness: 0.95 });
        this.mesh(this.rounded(w - 0.1, 0.32, 0.8, 0.12), fabric, [x + w / 2, 0.2, y + 0.55]);
        this.mesh(this.rounded(w - 0.1, 0.55, 0.22, 0.1), fabric, [x + w / 2, 0.45, y + 0.12]);
        for (const side of [0.12, w - 0.12]) this.mesh(this.rounded(0.22, 0.45, 0.8, 0.1), fabric, [x + side, 0.3, y + 0.55]);
        for (let seat = 0; seat < w; seat++) this.mesh(this.rounded(0.86, 0.1, 0.62, 0.05), this.material(shade(p.fabric, 1.08), { roughness: 1 }), [x + seat + 0.5, 0.4, y + 0.6]);
        break;
      }
      case 'table':
        this.mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 32), this.material(p.wood, { roughness: 0.6 }), [x + 0.5, 0.42, y + 0.5]);
        this.mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.4, 10), this.material(p.trim), [x + 0.5, 0.2, y + 0.5]);
        this.mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 12), this.material(p.face), [x + 0.42, 0.5, y + 0.45]);
        break;
      case 'shelf': {
        const wood = this.material(p.wood, { roughness: 0.7 });
        this.mesh(this.rounded(0.45, 1.8, d - 0.1, 0.03), wood, [x + 0.25, 0.9, y + d / 2]);
        for (let level = 0; level < 4; level++) for (let i = 0; i < 5; i++) {
          const book = this.mesh(this.rounded(0.24, 0.3 + ((i * 7 + level * 3) % 4) * 0.03, 0.12, 0.015), this.material(p.agents[(i + level) % p.agents.length]!, { roughness: 0.8 }), [x + 0.42, 0.32 + level * 0.42, y + 0.25 + i * 0.3], this.room, false);
          book.rotation.x = ((i + level) % 3 - 1) * 0.06;
        }
        break;
      }
      case 'plant': {
        this.mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.36, 16), this.material(p.trim, { roughness: 0.6 }), [x + 0.5, 0.18, y + 0.5]);
        const leaves = this.material(p.plant, { roughness: 0.85, flatShading: true });
        for (const [dx, dy, dz, r] of [[0, 0.62, 0, 0.28], [0.12, 0.85, 0.06, 0.2], [-0.12, 0.78, -0.05, 0.2], [0.03, 1.02, -0.02, 0.15]] as const)
          this.mesh(new THREE.IcosahedronGeometry(r, 0), leaves, [x + 0.5 + dx, dy, y + 0.5 + dz]).rotation.set(dx * 4, dy * 3, dz * 5);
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
