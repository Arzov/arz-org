/** Share of a provider limit already used; turns warning at 75% and danger at 90%. */
export function UsageMeter({ label, usedPercent, detail }: { label: string; usedPercent: number; detail?: string | null }) {
  const value = Math.min(100, Math.max(0, usedPercent));
  const tone = value >= 90 ? ' is-danger' : value >= 75 ? ' is-warning' : '';
  return <div className="usage-meter">
    <div className="usage-meter-label"><span>{label}</span><strong>{value}% used</strong></div>
    <div className={`usage-meter-track${tone}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <span style={{ width: `${value}%` }} />
    </div>
    {detail && <span className="usage-meter-detail">{detail}</span>}
  </div>;
}
