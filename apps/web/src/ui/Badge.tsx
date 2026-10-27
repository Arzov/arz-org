import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'solid' | 'brand' | 'success' | 'warning' | 'danger';

/** Short status or classification text. Tone carries meaning; never use color alone. */
export function Badge({ tone = 'neutral', children, role }: { tone?: BadgeTone; children: ReactNode; role?: 'status' }) {
  return <span className={`badge${tone === 'neutral' ? '' : ` is-${tone}`}`} role={role}>{children}</span>;
}
