import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export type NoticeTone = 'info' | 'success' | 'warning' | 'error';
const icons: Record<NoticeTone, LucideIcon> = { info: Info, success: CircleCheck, warning: TriangleAlert, error: CircleAlert };

/** Inline message. Errors are announced as alerts; other tones as status. */
export function Notice({ tone = 'info', children }: { tone?: NoticeTone; children: ReactNode }) {
  const Icon = icons[tone];
  return <div className={tone === 'error' ? 'error' : `notice${tone === 'info' ? '' : ` is-${tone}`}`} role={tone === 'error' ? 'alert' : 'status'}>
    <Icon size={16} aria-hidden="true" /><div>{children}</div>
  </div>;
}
