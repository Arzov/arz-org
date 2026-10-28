import { Gauge, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RuntimeUsage } from '../../../packages/domain/src/runtimes';
import { ApiError, failureMessage, request } from './api';
import { Button } from './ui/Button';
import { ProviderUsage } from './ui/ConnectorCard';

const NAMES: Record<RuntimeUsage['harness'], string> = { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode' };

/** The person's own provider limits, always one click away: the button shows the closest limit, the panel every provider. */
export function UsageButton({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [usage, setUsage] = useState<RuntimeUsage[] | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const anchor = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const load = useCallback(async (refresh = false) => {
    setLoading(true); setError('');
    try { setUsage(((await (await request(`/api/runtime/usage${refresh ? '?refresh=true' : ''}`)).json()) as { usage: RuntimeUsage[] }).usage); }
    catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      else setError(failureMessage(caught, 'Unable to read provider usage.'));
    } finally { setLoading(false); }
  }, [onSessionExpired]);
  useEffect(() => { void load(); }, [load]);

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
        <Button variant="ghost" iconOnly icon={RefreshCw} aria-label="Refresh usage" disabled={loading} onClick={() => void load(true)} /></div>
      {error && <p className="error" role="alert">{error}</p>}
      {usage?.map(entry => <section key={entry.harness} aria-label={NAMES[entry.harness]} className="usage-panel-provider">
        <h3>{NAMES[entry.harness]}</h3><ProviderUsage usage={entry} />
      </section>)}
      {usage && !usage.length && <p className="muted">No connected provider reports usage. Connect one in Connectors.</p>}
    </div>}
  </div>;
}
