import { useEffect, useState } from 'react';

const nextFrame = (callback: () => void) => typeof requestAnimationFrame === 'function' ? requestAnimationFrame(callback) : setTimeout(callback, 16) as unknown as number;
const cancelFrame = (handle: number) => typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(handle) : clearTimeout(handle);

/** Share of a provider limit already used; turns warning at 75% and danger at 90%. The bar glides to each new value. */
export function UsageMeter({ label, usedPercent, detail }: { label: string; usedPercent: number; detail?: string | null }) {
  const value = Math.min(100, Math.max(0, usedPercent));
  const tone = value >= 90 ? ' is-danger' : value >= 75 ? ' is-warning' : '';
  // Drawn first where it was (empty when new), then moved, so the change is seen as a movement rather than a jump.
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = nextFrame(() => setShown(value));
    return () => cancelFrame(frame);
  }, [value]);
  return <div className="usage-meter">
    <div className="usage-meter-label"><span>{label}</span><strong>{value}% used</strong></div>
    <div className={`usage-meter-track${tone}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <span style={{ width: `${shown}%` }} />
    </div>
    {detail && <span className="usage-meter-detail">{detail}</span>}
  </div>;
}
