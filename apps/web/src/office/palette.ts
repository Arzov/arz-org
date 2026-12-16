/** The office colors, read from the `--office-*` design tokens of the current theme and turned into RGB the canvas can shade. */
export type RGB = [number, number, number];

const NAMES = ['backdrop', 'floor', 'floor-alt', 'wall', 'trim', 'window', 'desk', 'wood', 'screen', 'glow', 'plant', 'fabric', 'ink', 'face', 'alert', 'warn', 'ok'] as const;
export type PaletteName = typeof NAMES[number];
export type Palette = Record<PaletteName, RGB> & { agents: RGB[] };

/** Used when a token cannot be read (no canvas in the environment): a neutral light office. */
const FALLBACK: Palette = {
  backdrop: [248, 249, 251], floor: [238, 239, 242], 'floor-alt': [243, 244, 246], wall: [229, 231, 235], trim: [209, 213, 219], window: [219, 234, 254],
  desk: [255, 255, 255], wood: [205, 175, 140], screen: [31, 33, 38], glow: [96, 150, 250], plant: [52, 160, 100], fabric: [147, 180, 245],
  ink: [31, 33, 38], face: [255, 255, 255], alert: [225, 72, 72], warn: [230, 170, 40], ok: [52, 160, 100],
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
  return palette;
}

export const css = ([r, g, b]: RGB, alpha = 1) => alpha >= 1 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${alpha})`;
/** Darker (factor < 1) or lighter (factor > 1) by scaling toward black or white. */
export function shade([r, g, b]: RGB, factor: number): RGB {
  if (factor <= 1) return [Math.round(r * factor), Math.round(g * factor), Math.round(b * factor)];
  const t = Math.min(1, factor - 1);
  return [Math.round(r + (255 - r) * t), Math.round(g + (255 - g) * t), Math.round(b + (255 - b) * t)];
}
export const mix = (a: RGB, b: RGB, t: number): RGB => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
/** Perceived lightness 0..1, so dark themes can lift shadows instead of crushing them. */
export const lightness = ([r, g, b]: RGB) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/** A stable color per agent: the first primary agent gets the brand hue, the rest follow the palette by order. */
export const agentColor = (palette: Palette, index: number) => palette.agents[index % palette.agents.length]!;
