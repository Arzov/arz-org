import qrcode from 'qrcode-generator';

const QUIET_ZONE = 4;

/**
 * A QR code drawn locally as inline SVG: the data (for example a two-step verification secret) never leaves the browser.
 * Always dark on white with a quiet zone, whatever the theme, because scanners need that contrast.
 */
export function QrCode({ value, label, size = 192 }: { value: string; label: string; size?: number }) {
  const code = qrcode(0, 'M');
  code.addData(value);
  code.make();
  const modules = code.getModuleCount();
  const rows: string[] = [];
  for (let row = 0; row < modules; row++) {
    // One rectangle per horizontal run of dark modules keeps the markup small.
    for (let column = 0; column < modules; column++) {
      if (!code.isDark(row, column)) continue;
      let end = column;
      while (end + 1 < modules && code.isDark(row, end + 1)) end++;
      rows.push(`M${column + QUIET_ZONE} ${row + QUIET_ZONE}h${end - column + 1}v1h-${end - column + 1}z`);
      column = end;
    }
  }
  const total = modules + QUIET_ZONE * 2;
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${total} ${total}`} width={size} height={size} role="img" aria-label={label} shapeRendering="crispEdges" className="qr-code">
    <rect width={total} height={total} fill="#fff" />
    <path d={rows.join('')} fill="#000" />
  </svg>;
}
