/** The office colors, read from the `--office-*` design tokens of the current theme and turned into RGB the canvas can shade. */
export type RGB = [number, number, number];

const NAMES = ['backdrop', 'floor', 'floor-alt', 'wall', 'trim', 'window', 'desk', 'wood', 'screen', 'glow', 'plant', 'fabric', 'ink', 'face', 'alert', 'warn', 'ok', 'lamp', 'leaf', 'pot', 'art', 'tee', 'pants', 'sole', 'metal'] as const;
export type PaletteName = typeof NAMES[number];
export type Palette = Record<PaletteName, RGB> & { agents: RGB[]; skins: RGB[] };

/** Used when a token cannot be read (no canvas in the environment): a neutral light office. */
const FALLBACK: Palette = {
  backdrop: [248, 249, 251], floor: [238, 239, 242], 'floor-alt': [243, 244, 246], wall: [229, 231, 235], trim: [209, 213, 219], window: [219, 234, 254],
  desk: [255, 255, 255], wood: [205, 175, 140], screen: [31, 33, 38], glow: [96, 150, 250], plant: [52, 160, 100], fabric: [147, 180, 245],
  ink: [31, 33, 38], face: [255, 255, 255], alert: [225, 72, 72], warn: [230, 170, 40], ok: [52, 160, 100],
  lamp: [250, 225, 160], leaf: [70, 150, 100], pot: [200, 150, 120], art: [210, 120, 110],
  tee: [246, 246, 244], pants: [52, 56, 64], sole: [250, 250, 250], metal: [40, 42, 46],
  skins: [[240, 214, 196], [214, 170, 136], [150, 104, 76]],
  agents: [[59, 110, 240], [52, 160, 100], [230, 170, 40], [139, 92, 246], [234, 120, 50], [147, 180, 245]],
};

let probe: CanvasRenderingContext2D | null | undefined;
function toRgb(value: string): RGB | null {
  if (!value) return null;
  if (probe === undefined) {
    try { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1; probe = canvas.getContext('2d', { willReadFrequently: true }); }
    catch { probe = null; }
  }
  if (!probe) return null;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = '#000';
  probe.fillStyle = value;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  return a ? [r!, g!, b!] : null;
}

export function readPalette(element: Element = document.documentElement): Palette {
  const style = getComputedStyle(element);
  const read = (name: string, fallback: RGB) => toRgb(style.getPropertyValue(`--office-${name}`).trim()) ?? fallback;
  const palette = { ...FALLBACK } as Palette;
  for (const name of NAMES) palette[name] = read(name, FALLBACK[name]);
  palette.agents = FALLBACK.agents.map((fallback, index) => read(`agent-${index + 1}`, fallback));
  palette.skins = FALLBACK.skins.map((fallback, index) => read(`skin-${index + 1}`, fallback));
  return palette;
}

/** Perceived lightness 0..1, so the dark theme lights the room differently. */
export const lightness = ([r, g, b]: RGB) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/** A stable color per agent: the first primary agent gets the brand hue, the rest follow the palette by order. */
export const agentColor = (palette: Palette, index: number) => palette.agents[index % palette.agents.length]!;
