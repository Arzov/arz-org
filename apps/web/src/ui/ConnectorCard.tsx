import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export type ConnectorState = { label: string; tone: 'success' | 'neutral' | 'warning' };

/** One connector: icon, name, connection state badge, and its body (description, actions, forms). */
export function ConnectorCard({ id, icon: Icon, title, state, children }: { id: string; icon: LucideIcon; title: string; state?: ConnectorState | null; children: ReactNode }) {
  return <section className="runtime-card" aria-labelledby={`${id}-title`}>
    <span className="connector-icon" aria-hidden="true"><Icon size={18} /></span>
    <h2 id={`${id}-title`}>{title}</h2>
    {state ? <span className={`badge connector-state${state.tone === 'success' ? ' is-success' : state.tone === 'warning' ? ' is-warning' : ' is-solid'}`} role="status">{state.label}</span> : <span />}
    <div className="connector-body">{children}</div>
  </section>;
}
