/** The office floor plan, built from the organization chart so every agent has a desk, whatever the team size. */

/** `lamp`: a floor lamp (lit in the dark theme); `monstera` and `snake`: big floor plants; `plant`: a potted plant. */
export type ObjectKind = 'desk' | 'coffee' | 'sofa' | 'plant' | 'monstera' | 'snake' | 'lamp' | 'board' | 'shelf' | 'table';
export interface OfficeObject { kind: ObjectKind; x: number; y: number; w: number; d: number; owner?: string; lead?: boolean }
export interface Desk { key: string; lead: boolean; desk: [number, number]; seat: [number, number] }
export interface Layout {
  cols: number; rows: number;
  objects: OfficeObject[];
  desks: Map<string, Desk>;
  /** Where agents stand when they wait for the person: in front of the approvals board. */
  approval: [number, number][];
  /** Where idle agents spend time, with the way they face there. */
  idle: { at: [number, number]; sit?: boolean }[];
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

const CELL_W = 3, CELL_D = 3, LOUNGE = 6, TOP = 3;

export function buildLayout(agents: { key: string; reportsTo?: string | null }[]): Layout {
  const order = deskOrder(agents);
  const perRow = Math.min(5, Math.max(2, Math.ceil(Math.sqrt(Math.max(1, order.length) * 1.5))));
  const deskRows = Math.max(1, Math.ceil(order.length / perRow));
  const cols = 1 + perRow * CELL_W + LOUNGE;
  const rows = Math.max(10, TOP + deskRows * CELL_D + 2);
  const objects: OfficeObject[] = [];
  const desks = new Map<string, Desk>();
  order.forEach((entry, index) => {
    const x = 1 + (index % perRow) * CELL_W, y = TOP + Math.floor(index / perRow) * CELL_D;
    objects.push({ kind: 'desk', x, y, w: 2, d: 1, owner: entry.key, lead: entry.lead });
    // The seat is behind the desk, so the agent faces the room (and the camera) over its laptop.
    desks.set(entry.key, { key: entry.key, lead: entry.lead, desk: [x, y], seat: [x, y - 1] });
  });
  const lounge = cols - LOUNGE + 1;
  // The approvals board hangs on the back wall; waiting agents line up in front of it.
  objects.push({ kind: 'board', x: lounge, y: 0, w: 3, d: 1 });
  const approval: [number, number][] = [[lounge, 1], [lounge + 1, 1], [lounge + 2, 1], [lounge, 2], [lounge + 1, 2], [lounge + 2, 2]];
  objects.push({ kind: 'coffee', x: cols - 1, y: 4, w: 1, d: 2 });
  objects.push({ kind: 'sofa', x: lounge, y: rows - 1, w: 3, d: 1 });
  objects.push({ kind: 'table', x: lounge + 1, y: rows - 3, w: 1, d: 1 });
  objects.push({ kind: 'shelf', x: 0, y: rows - 4, w: 1, d: 2 });
  for (const [x, y] of [[cols - 1, 1], [0, rows - 1]] as const) objects.push({ kind: 'plant', x, y, w: 1, d: 1 });
  // Interior: big plants in the corners, a snake plant by the shelf, floor lamps beside the sofa and in the work area.
  objects.push({ kind: 'monstera', x: 0, y: 0, w: 1, d: 1 }, { kind: 'monstera', x: cols - 1, y: rows - 1, w: 1, d: 1 });
  objects.push({ kind: 'snake', x: 0, y: rows - 5, w: 1, d: 1 });
  objects.push({ kind: 'lamp', x: lounge - 1, y: rows - 1, w: 1, d: 1 }, { kind: 'lamp', x: cols - 1, y: rows - 3, w: 1, d: 1 });
  const idle: Layout['idle'] = [
    { at: [cols - 2, 4] }, { at: [cols - 2, 5] },
    { at: [lounge, rows - 1], sit: true }, { at: [lounge + 1, rows - 1], sit: true }, { at: [lounge + 2, rows - 1], sit: true },
    { at: [lounge, rows - 3] }, { at: [lounge + 2, rows - 3] },
    { at: [1, rows - 2] }, { at: [1, rows - 3] },
    { at: [2, 1] }, { at: [Math.floor(cols / 2) - 1, 1] },
  ];
  const blocked = new Uint8Array(cols * rows);
  for (const object of objects) for (let dx = 0; dx < object.w; dx++) for (let dy = 0; dy < object.d; dy++) {
    const x = object.x + dx, y = object.y + dy;
    if (x >= 0 && y >= 0 && x < cols && y < rows) blocked[y * cols + x] = 1;
  }
  return { cols, rows, objects, desks, approval, idle, blocked };
}

export const walkable = (layout: Layout, x: number, y: number) => x >= 0 && y >= 0 && x < layout.cols && y < layout.rows && !layout.blocked[y * layout.cols + x];
