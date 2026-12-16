/**
 * The office floor plan, built from the organization chart so every agent has a desk, whatever the team size.
 * Coordinates are tiles: x runs along the back wall (y = 0), y along the left wall (x = 0); both walls face the viewer.
 *
 * Like a corner studio, one long L-shaped desk runs along the two visible walls, one station per agent with shelves above;
 * a larger team also gets back-to-back desk islands in the middle. The approvals board hangs on the back wall after the
 * desks, the coffee bar and a bookcase stand against the left wall, and a small lounge sits on a rug in the open floor.
 */

/**
 * `face` is the direction an object's front looks, in radians around the vertical axis (0 = toward +y, the viewer's lower
 * left): everything set against a wall faces into the room. `corner` is the bend of the L desk; `bar` the coffee bar;
 * `board` the approvals board (hung on the wall); `lamp` a floor lamp (lit in the dark theme); `side` a small round
 * side table; `monstera`, `snake` and `plant` are floor plants.
 */
export type ObjectKind = 'desk' | 'corner' | 'bar' | 'bookcase' | 'sideboard' | 'armchair' | 'sofa' | 'table' | 'side' | 'plant' | 'monstera' | 'snake' | 'lamp' | 'board' | 'rug';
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

/** Each station is two tiles of desk: the agent's seat in front of the first, drawers under the second. */
const STATION = 2;
/** At most this many stations line the walls; the rest of a larger team works at islands. */
const ON_WALLS = 8;

export function buildLayout(agents: { key: string; reportsTo?: string | null }[]): Layout {
  const order = deskOrder(agents);
  const walled = Math.min(order.length, ON_WALLS);
  const back = Math.max(1, Math.ceil(walled / 2)), left = walled - back, rest = order.length - walled;
  const boardX = 1 + back * STATION;
  const cols = Math.max(10, boardX + 4);
  const perIsland = Math.max(1, Math.floor((cols - 5) / STATION));
  const islandRows = Math.ceil(rest / (perIsland * 2));
  const leftEnd = 2 + left * STATION;
  const rows = Math.max(10, leftEnd + 4, islandRows ? 4 + islandRows * 5 + 5 : 0);
  const objects: OfficeObject[] = [];
  const desks = new Map<string, Desk>();
  const station = (entry: { key: string; lead: boolean }, desk: [number, number], seat: [number, number], deskFace: number, w: number, d: number) => {
    objects.push({ kind: 'desk', x: desk[0], y: desk[1], w, d, owner: entry.key, lead: entry.lead, face: deskFace });
    desks.set(entry.key, { key: entry.key, lead: entry.lead, desk, seat, face: deskFace + Math.PI });
  };
  order.forEach((entry, index) => {
    if (index < back) {
      const x = 1 + index * STATION;
      station(entry, [x, 0], [x, 1], FACE.down, STATION, 1);
    } else if (index < walled) {
      const y = 2 + (index - back) * STATION;
      station(entry, [0, y], [1, y], FACE.right, 1, STATION);
    } else {
      // Islands: two desks back to back, a seat on each side; seats face +y on the first row and -y on the second.
      const slot = index - walled, unit = Math.floor(slot / 2), row = Math.floor(unit / perIsland);
      const x = 3 + (unit % perIsland) * STATION, z = 4 + row * 5;
      if (slot % 2 === 0) station(entry, [x, z + 1], [x, z], FACE.up, STATION, 1);
      else station(entry, [x, z + 2], [x, z + 3], FACE.down, STATION, 1);
    }
  });
  // The bend of the L desk, in the back-left corner.
  objects.push({ kind: 'corner', x: 0, y: 0, w: 1, d: 2 });

  // Back wall: the approvals board after the desks, a low sideboard if there is room, a tall plant in the corner.
  objects.push({ kind: 'board', x: boardX, y: 0, w: 3, d: 1, solid: false, face: FACE.down });
  const approval: [number, number][] = [[boardX, 1], [boardX + 1, 1], [boardX + 2, 1], [boardX, 2], [boardX + 1, 2], [boardX + 2, 2]];
  if (cols - 1 - (boardX + 3) > 0) objects.push({ kind: 'sideboard', x: boardX + 3, y: 0, w: cols - 1 - (boardX + 3), d: 1, face: FACE.down });
  objects.push({ kind: 'monstera', x: cols - 1, y: 0, w: 1, d: 1 });

  // Left wall, after the desks: the coffee bar, then a bookcase.
  objects.push({ kind: 'bar', x: 0, y: leftEnd, w: 1, d: 2, face: FACE.right });
  objects.push({ kind: 'bookcase', x: 0, y: leftEnd + 2, w: 1, d: 2, face: FACE.right });

  // The lounge on the open floor: two armchairs facing across a coffee table on a rug, a sofa on the near side looking
  // toward the desks, a floor lamp and a side table.
  const lx = Math.floor((cols - 5) / 2) + 1, lz = islandRows ? 4 + islandRows * 5 : Math.max(4, rows - 5);
  objects.push({ kind: 'rug', x: lx, y: lz, w: 5, d: 4, solid: false });
  objects.push({ kind: 'armchair', x: lx, y: lz + 1, w: 1, d: 1, face: FACE.right }, { kind: 'armchair', x: lx + 4, y: lz + 1, w: 1, d: 1, face: FACE.left });
  objects.push({ kind: 'table', x: lx + 2, y: lz + 1, w: 1, d: 1 }, { kind: 'sofa', x: lx + 1, y: lz + 3, w: 3, d: 1, face: FACE.up });
  objects.push({ kind: 'lamp', x: lx + 4, y: lz, w: 1, d: 1 }, { kind: 'side', x: lx, y: lz, w: 1, d: 1 });

  // Plants on the open sides.
  objects.push({ kind: 'monstera', x: cols - 1, y: rows - 1, w: 1, d: 1 }, { kind: 'snake', x: cols - 1, y: Math.floor(rows / 2), w: 1, d: 1 });
  objects.push({ kind: 'plant', x: 1, y: rows - 1, w: 1, d: 1 });

  const idle: Layout['idle'] = [
    { at: [lx, lz + 1], sit: true, face: FACE.right }, { at: [lx + 4, lz + 1], sit: true, face: FACE.left },
    { at: [1, leftEnd], face: FACE.left }, { at: [1, leftEnd + 1], face: FACE.left },
    { at: [1, leftEnd + 2], face: FACE.left },
    { at: [lx + 1, lz + 2], face: FACE.right }, { at: [lx + 3, lz + 2], face: FACE.left },
    { at: [lx + 1, lz + 3], sit: true, face: FACE.up }, { at: [lx + 3, lz + 3], sit: true, face: FACE.up },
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
