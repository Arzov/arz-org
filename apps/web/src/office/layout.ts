/**
 * The office floor plan, built from the organization chart so every agent has a desk, whatever the team size.
 * Coordinates are tiles: x runs along the back wall (y = 0), y along the left wall (x = 0); both walls face the viewer.
 * Everything set against a wall faces away from it, into the room.
 */

/**
 * `sofa` and `armchair` face along `face` (radians, 0 = toward +y); `lamp` is a floor lamp (lit in the dark theme);
 * `monstera` and `snake` are big floor plants; `plant` a potted plant; `bar` the coffee bar; `board` the approvals board.
 */
export type ObjectKind = 'desk' | 'bar' | 'sofa' | 'armchair' | 'plant' | 'monstera' | 'snake' | 'lamp' | 'board' | 'shelf' | 'table' | 'rug';
export interface OfficeObject { kind: ObjectKind; x: number; y: number; w: number; d: number; owner?: string; lead?: boolean; face?: number; solid?: boolean }
export interface Desk { key: string; lead: boolean; desk: [number, number]; seat: [number, number] }
export interface Layout {
  cols: number; rows: number;
  objects: OfficeObject[];
  desks: Map<string, Desk>;
  /** Where agents stand when they wait for the person: in front of the approvals board. */
  approval: [number, number][];
  /** Where idle agents spend time: whether they sit there and which way they face (radians, 0 = toward +y). */
  idle: { at: [number, number]; sit?: boolean; face: number }[];
  blocked: Uint8Array;
}

/** Primary agents first, each followed by the subagents that report to it (an unknown manager makes the agent a primary). */
export function deskOrder(agents: { key: string; reportsTo?: string | null }[]) {
  const known = new Set(agents.map(agent => agent.key));
  const primary = agents.filter(agent => !agent.reportsTo || !known.has(agent.reportsTo));
  const order: { key: string; lead: boolean }[] = [];
  const placed = new Set<string>();
  const visit = (key: string, lead: boolean) => {
    if (placed.has(key)) return;
    placed.add(key); order.push({ key, lead });
    for (const agent of agents) if (agent.reportsTo === key) visit(agent.key, false);
  };
  for (const agent of primary) visit(agent.key, true);
  for (const agent of agents) visit(agent.key, false);
  return order;
}

/** Facing directions, in radians around the vertical axis (0 = toward +y, the viewer's lower left). */
export const FACE = { down: 0, right: Math.PI / 2, up: Math.PI, left: -Math.PI / 2 } as const;

const CELL_W = 3, CELL_D = 3, LOUNGE_W = 4, TOP = 3;

export function buildLayout(agents: { key: string; reportsTo?: string | null }[]): Layout {
  const order = deskOrder(agents);
  const perRow = Math.min(5, Math.max(2, Math.ceil(Math.sqrt(Math.max(1, order.length) * 1.5))));
  const deskRows = Math.max(1, Math.ceil(order.length / perRow));
  // The lounge runs along the left wall; desks fill the room to its right in rows facing the viewer.
  const cols = LOUNGE_W + perRow * CELL_W + 1;
  const rows = Math.max(10, TOP + deskRows * CELL_D + 1);
  const objects: OfficeObject[] = [];
  const desks = new Map<string, Desk>();
  order.forEach((entry, index) => {
    const x = LOUNGE_W + 1 + (index % perRow) * CELL_W, y = TOP + Math.floor(index / perRow) * CELL_D;
    objects.push({ kind: 'desk', x, y, w: 2, d: 1, owner: entry.key, lead: entry.lead });
    // The seat is behind the desk, so the agent faces the room (and the camera) over its monitor.
    desks.set(entry.key, { key: entry.key, lead: entry.lead, desk: [x, y], seat: [x, y - 1] });
  });

  // Back wall: the approvals board in the middle, the coffee bar in the right corner.
  const board = Math.max(LOUNGE_W + 1, Math.floor((cols - 3) / 2));
  objects.push({ kind: 'board', x: board, y: 0, w: 3, d: 1, solid: false });
  const approval: [number, number][] = [[board, 1], [board + 1, 1], [board + 2, 1], [board, 2], [board + 1, 2], [board + 2, 2]];
  objects.push({ kind: 'bar', x: cols - 3, y: 0, w: 2, d: 1 });

  // Left wall: a bookshelf at the back, then the lounge: a sofa against the wall facing the room, an armchair across a
  // low table, a rug under them, floor lamps at the ends.
  objects.push({ kind: 'shelf', x: 0, y: 1, w: 1, d: 2 });
  const sofa = rows - 5;
  objects.push({ kind: 'rug', x: 0.4, y: sofa - 0.4, w: 3.4, d: 3.8, solid: false });
  objects.push({ kind: 'sofa', x: 0, y: sofa, w: 1, d: 3, face: FACE.right });
  objects.push({ kind: 'table', x: 2, y: sofa + 1, w: 1, d: 1 });
  objects.push({ kind: 'armchair', x: 3, y: sofa + 1, w: 1, d: 1, face: FACE.left });
  objects.push({ kind: 'lamp', x: 0, y: sofa - 1, w: 1, d: 1 }, { kind: 'lamp', x: 0, y: sofa + 3, w: 1, d: 1 });

  // Plants: big ones in the corners, a snake plant by the shelf, a potted plant by the bar.
  objects.push({ kind: 'monstera', x: 0, y: 0, w: 1, d: 1 }, { kind: 'monstera', x: cols - 1, y: rows - 1, w: 1, d: 1 });
  objects.push({ kind: 'snake', x: 0, y: 3, w: 1, d: 1 }, { kind: 'plant', x: cols - 1, y: 0, w: 1, d: 1 });

  const idle: Layout['idle'] = [
    { at: [cols - 3, 1], face: FACE.up }, { at: [cols - 2, 1], face: FACE.up },
    { at: [0, sofa], sit: true, face: FACE.right }, { at: [0, sofa + 1], sit: true, face: FACE.right }, { at: [0, sofa + 2], sit: true, face: FACE.right },
    { at: [3, sofa + 1], sit: true, face: FACE.left },
    { at: [1, 1], face: FACE.left }, { at: [1, 2], face: FACE.left },
    { at: [LOUNGE_W, 1], face: FACE.up }, { at: [2, sofa - 1], face: FACE.down },
  ];
  const blocked = new Uint8Array(cols * rows);
  for (const object of objects) {
    if (object.solid === false) continue;
    for (let dx = 0; dx < object.w; dx++) for (let dy = 0; dy < object.d; dy++) {
      const x = Math.floor(object.x) + dx, y = Math.floor(object.y) + dy;
      if (x >= 0 && y >= 0 && x < cols && y < rows) blocked[y * cols + x] = 1;
    }
  }
  return { cols, rows, objects, desks, approval, idle, blocked };
}

export const walkable = (layout: Layout, x: number, y: number) => x >= 0 && y >= 0 && x < layout.cols && y < layout.rows && !layout.blocked[y * layout.cols + x];
