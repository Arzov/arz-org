import { Gauge, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { RuntimeUsage } from '../../../packages/domain/src/runtimes';
import { useProviderUsage } from './providerUsage';
import { Button } from './ui/Button';
import { ProviderUsage } from './ui/ConnectorCard';

const NAMES: Record<RuntimeUsage['harness'], string> = { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode' };

/** The person's own provider limits, always one click away: the button shows the closest limit, the panel every provider. */
export function UsageButton({ onSessionExpired }: { onSessionExpired: () => void }) {
  const { usage, updating, error, load, refresh } = useProviderUsage(onSessionExpired);
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  // The last reading is shown at once; opening the panel always asks every provider for a fresh one.
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (open) void refresh(); }, [open, refresh]);

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent | MouseEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !anchor.current?.contains(event.target as Node)) {
        setOpen(false);
        if (event instanceof KeyboardEvent) button.current?.focus();
      }
    };
    document.addEventListener('keydown', close);
    document.addEventListener('mousedown', close);
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('mousedown', close); };
  }, [open]);

  const peak = Math.max(-1, ...(usage ?? []).flatMap(entry => entry.windows.map(window => window.usedPercent)));
  const tone = peak >= 90 ? 'is-danger' : peak >= 75 ? 'is-warning' : '';
  return <div className="usage-anchor" ref={anchor}>
    <button ref={button} type="button" className={`ghost usage-button ${tone}`.trim()} aria-expanded={open} aria-haspopup="dialog"
      aria-label={peak >= 0 ? `Provider usage: ${peak}% used at most` : 'Provider usage'} onClick={() => setOpen(value => !value)}>
      <Gauge size={15} aria-hidden="true" />{peak >= 0 && <span>{peak}%</span>}
    </button>
    {open && <div className="usage-panel" role="dialog" aria-label="Provider usage">
      <div className="usage-panel-heading"><strong>Provider usage</strong>
        <Button variant="ghost" iconOnly icon={RefreshCw} aria-label="Refresh usage" aria-busy={updating.length > 0} className={updating.length ? 'is-refreshing' : ''} disabled={updating.length > 0} onClick={() => void refresh()} /></div>
      {/* With values on screen a failed refresh keeps them quietly; an error shows only when there is nothing to show. */}
      {error && !usage?.length && <p className="error" role="alert">{error}</p>}
      {usage?.map(entry => <section key={entry.harness} aria-label={NAMES[entry.harness]} className="usage-panel-provider">
        <h3>{NAMES[entry.harness]}</h3><ProviderUsage usage={entry} />
      </section>)}
      {usage && !usage.length && <p className="muted">No connected provider reports usage. Connect one in Connectors.</p>}
    </div>}
  </div>;
}
