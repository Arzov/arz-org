import type { ReactNode } from 'react';
import type { RuntimeUsage } from '../../../../packages/domain/src/runtimes';
import { Badge } from './Badge';
import type { IconComponent } from './BrandIcons';
import { UsageMeter } from './UsageMeter';

export type ConnectorState = { label: string; tone: 'success' | 'neutral' | 'warning' };

/** Reset times arrive as ISO (Codex) or as the provider's own text (Claude). */
function resets(value: string) {
  const time = Date.parse(value);
  return Number.isNaN(time) ? value : new Date(time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** Subscription limits as the provider reports them, or local spend when it exposes no quota. */
export function ProviderUsage({ usage }: { usage: RuntimeUsage }) {
  if (!usage.available) return <p className="form-note">{usage.note}</p>;
  return <section className="provider-usage" aria-label="Usage">
    <div className="provider-usage-heading"><span className="card-label">Usage</span>{usage.plan && <Badge tone="brand">{usage.plan}</Badge>}
      {usage.extraUsage !== undefined && <Badge tone={usage.extraUsage ? 'success' : 'neutral'}>Extra Usage {usage.extraUsage ? 'on' : 'off'}</Badge>}</div>
    {usage.windows.map(window => <UsageMeter key={window.label} label={window.label} usedPercent={window.usedPercent} detail={window.resetsAt ? `Resets ${resets(window.resetsAt)}` : null} />)}
    {usage.spend && <dl className="usage-spend"><div><dt>{usage.spend.period}</dt><dd>{usage.spend.cost}</dd></div><div><dt>Input tokens</dt><dd>{usage.spend.input}</dd></div><div><dt>Output tokens</dt><dd>{usage.spend.output}</dd></div></dl>}
    {usage.note && <p className="form-note">{usage.note}</p>}
  </section>;
}

/** One connector: icon, name, connection state badge, its body (description, actions, forms) and provider usage. */
export function ConnectorCard({ id, icon: Icon, title, state, usage, children }: { id: string; icon: IconComponent; title: string; state?: ConnectorState | null; usage?: RuntimeUsage | null; children: ReactNode }) {
  return <section className="runtime-card" aria-labelledby={`${id}-title`}>
    <span className="connector-icon" aria-hidden="true"><Icon size={18} /></span>
    <h2 id={`${id}-title`}>{title}</h2>
    {state ? <span className="connector-state"><Badge role="status" tone={state.tone === 'neutral' ? 'solid' : state.tone}>{state.label}</Badge></span> : <span />}
    <div className="connector-body">{children}{usage && <ProviderUsage usage={usage} />}</div>
  </section>;
}
