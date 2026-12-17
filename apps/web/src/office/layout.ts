/** Coordinates are floor tiles: x runs along the back wall, y along the windows. */
export type ObjectKind = 'desk' | 'bar' | 'bookcase' | 'sideboard' | 'armchair' | 'sofa' | 'console' | 'table' | 'plant' | 'monstera' | 'lamp' | 'board' | 'rug';
export interface OfficeObject { kind: ObjectKind; x: number; y: number; w: number; d: number; owner?: string; lead?: boolean; face?: number; solid?: boolean }
/** `face` is the way the agent looks while seated: at its desk. */
export interface Desk { key: string; lead: boolean; desk: [number, number]; seat: [number, number]; face: number }
export interface Layout {
  cols: number; rows: number;
  objects: OfficeObject[];
  desks: Map<string, Desk>;
  /** Where agents stand when they wait for the person: in front of the approvals board. */
  approval: [number, number][];
  /** Where idle agents spend time: whether they sit there and which way they face (radians, 0 = toward +y). */
  idle: { at: [number, number]; sit?: boolean; face: number; coffee?: boolean }[];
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

export function buildLayout(agents: { key: string; reportsTo?: string | null }[]): Layout {
  const order = deskOrder(agents);
  // Each station takes two tiles across, three deep (chair, desk, aisle). Keep the footprint roughly square.
  let across = 2, runs = 2;
  while (across * runs < order.length) {
    if (across * 2 + Math.floor((across - 1) / 3) < runs * 3) across++;
    else runs++;
  }
  // Split long runs into pods of three, with an open cross-aisle between pods.
  // Five tiles for the lounge and a continuous aisle behind the sofa.
  const deskStart = 6;
  const cols = deskStart + across * 2 + Math.floor((across - 1) / 3) + 1, rows = 2 + runs * 3;
  const boardX = cols - 4;
  const objects: OfficeObject[] = [];
  const desks = new Map<string, Desk>();
  order.forEach(({ key, lead }, index) => {
    const row = Math.floor(index / across);
    const spaces = across - Math.min(across, order.length - row * across);
    const column = index % across;
    const x = deskStart + spaces + column * 2 + Math.floor(column / 3), y = (order.length <= across ? 4 : 3) + row * 3;
    objects.push({ kind: 'desk', x, y, w: 2, d: 1, owner: key, lead, face: FACE.up });
    desks.set(key, { key, lead, desk: [x, y], seat: [x, y - 1], face: FACE.down });
  });

  objects.push(
    { kind: 'monstera', x: 0, y: 0, w: 1, d: 1 },
    { kind: 'board', x: boardX, y: 0, w: 3, d: 1, solid: false },
    { kind: 'monstera', x: cols - 1, y: 0, w: 1, d: 1 },
    { kind: 'monstera', x: 0, y: rows - 1, w: 1, d: 1 },
    { kind: 'plant', x: cols - 1, y: rows - 1, w: 1, d: 1 },
  );
  const idle: Layout['idle'] = [];
  for (let x = 1; x + 4 <= boardX; x += 8) {
    const end = x + 12 <= boardX ? x + 8 : cols - 1;
    objects.push(
      { kind: 'bar', x, y: 0, w: 2, d: 1 },
      { kind: 'bookcase', x: x + 2, y: 0, w: 2, d: 1 },
      { kind: 'sideboard', x: x + 4, y: 0, w: end - x - 4, d: 1 },
    );
    idle.push({ at: [x, 1], face: FACE.up, coffee: true }, { at: [x + 1, 1], face: FACE.left }, { at: [x + 2, 1], face: FACE.up });
  }
  const lounges = Math.floor((rows - 2) / 6);
  for (let i = 0; i < lounges; i++) {
    const y = Math.floor((i + 0.5) * (rows - 2) / lounges) - 1;
    objects.push(
      { kind: 'rug', x: 1, y, w: 4, d: 5, solid: false },
      { kind: 'lamp', x: 4, y, w: 1, d: 1 },
      { kind: 'console', x: 0, y: y + 1, w: 1, d: 3, face: FACE.right },
      { kind: 'sofa', x: 4, y: y + 1, w: 1, d: 3, face: FACE.left },
      { kind: 'table', x: 2, y: y + 2, w: 1, d: 1 },
      { kind: 'armchair', x: 2, y: y + 4, w: 1, d: 1, face: FACE.up },
    );
    idle.push(
      { at: [4, y + 1], sit: true, face: FACE.left }, { at: [4, y + 3], sit: true, face: FACE.left },
      { at: [2, y + 4], sit: true, face: FACE.up }, { at: [2, y + 1], face: FACE.down },
      { at: [3, y + 2], face: FACE.left }, { at: [1, y + 3], face: FACE.right },
    );
  }
  const blocked = new Uint8Array(cols * rows);
  for (const object of objects) {
    if (object.solid === false) continue;
    for (let dx = 0; dx < object.w; dx++) for (let dy = 0; dy < object.d; dy++)
      blocked[(object.y + dy) * cols + object.x + dx] = 1;
  }
  // Queue along the board, then down the aisles. Never stack waiting agents on a shared tile.
  const approval: Layout['approval'] = [];
  const reserved = new Set([...idle.map(s => s.at), ...Array.from(desks.values(), d => d.seat)].map(([x, y]) => y * cols + x));
  for (let y = 1; y < rows; y++) for (let x = cols - 1; x >= deskStart; x--) {
    const index = y * cols + x;
    if (!blocked[index] && !reserved.has(index)) approval.push([x, y]);
  }
  const distance = ([x, y]: [number, number]) => Math.abs(x - boardX - 1) + 2 * y;
  approval.sort((a, b) => distance(a) - distance(b));
  return { cols, rows, objects, desks, approval, idle, blocked };
}

export const walkable = (layout: Layout, x: number, y: number) => x >= 0 && y >= 0 && x < layout.cols && y < layout.rows && !layout.blocked[y * layout.cols + x];
