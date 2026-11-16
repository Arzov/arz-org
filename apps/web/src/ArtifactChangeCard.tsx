import { Check, FilePen, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, failureMessage, request } from './api';

export interface ArtifactChange { id: string; artifactId: string; name: string; current: string; proposed: string }

/** Lines removed and added, between the text both versions share at the start and at the end. */
export function diffLines(current: string, proposed: string) {
  const before = current.split('\n');
  const after = proposed.split('\n');
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let end = 0;
  while (end < before.length - start && end < after.length - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  return { start, removed: before.slice(start, before.length - end), added: after.slice(start, after.length - end), context: before.slice(Math.max(0, start - 2), start) };
}

const SHOWN = 80;

function Lines({ lines, sign }: { lines: string[]; sign: '-' | '+' }) {
  return <>{lines.slice(0, SHOWN).map((line, index) => <div key={index} className={sign === '-' ? 'diff-removed' : 'diff-added'}>{sign} {line}</div>)}
    {lines.length > SHOWN && <div className="diff-more">… {lines.length - SHOWN} more lines</div>}</>;
}

/**
 * The agent's proposed change to an artifact. Nothing is replaced until the person approves here; the two previous versions stay available.
 * Shown only once the agent has finished its turn, below what it said, so the message always comes first.
 */
export function ArtifactChangeCards({ sessionId, ready, refresh, onSessionExpired, onApplied }: { sessionId: string; ready: boolean; refresh: unknown; onSessionExpired: () => void; onApplied?: () => void }) {
  const [changes, setChanges] = useState<ArtifactChange[]>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    try {
      const data = await (await request(`/api/chat/sessions/${encodeURIComponent(sessionId)}/artifact-changes`)).json() as { changes?: ArtifactChange[] };
      setChanges(Array.isArray(data.changes) ? data.changes : []);
    } catch (caught) { if (caught instanceof ApiError && caught.status === 401) onSessionExpired(); }
  }, [sessionId, onSessionExpired]);
  useEffect(() => { if (ready) void load(); }, [ready, refresh, load]);
  const decide = async (change: ArtifactChange, approve: boolean) => {
    setBusy(change.id); setError('');
    try {
      await request(`/api/artifact-changes/${encodeURIComponent(change.id)}/${approve ? 'approve' : 'reject'}`, {});
      setDone(previous => ({ ...previous, [change.id]: approve ? `${change.name} updated.` : `Change to ${change.name} rejected.` }));
      setChanges(previous => previous.filter(entry => entry.id !== change.id));
      if (approve) onApplied?.();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      else { setError(failureMessage(caught, 'The change could not be applied.')); void load(); }
    } finally { setBusy(''); }
  };
  if (!ready || (!changes.length && !Object.keys(done).length && !error)) return null;
  return <div className="artifact-changes">
    {changes.map(change => {
      const diff = diffLines(change.current, change.proposed);
      return <section key={change.id} className="local-approval artifact-change" aria-label={`Change to ${change.name}`}>
        <p><FilePen size={14} aria-hidden="true" /> <strong>Replace the content of {change.name}?</strong></p>
        <p className="muted">The current content stays available as a previous version (the latest 3 versions are kept; the oldest is deleted).</p>
        <pre className="work-output artifact-diff" aria-label="Differences">
          {diff.context.map((line, index) => <div key={`c${index}`} className="diff-context">  {line}</div>)}
          <Lines lines={diff.removed} sign="-" /><Lines lines={diff.added} sign="+" />
        </pre>
        <span className="button-group">
          <button type="button" disabled={busy === change.id} onClick={() => void decide(change, false)}><X size={14} aria-hidden="true" /> Reject</button>
          <button type="button" className="primary" disabled={busy === change.id} onClick={() => void decide(change, true)}><Check size={14} aria-hidden="true" /> {busy === change.id ? 'Applying…' : 'Replace content'}</button>
        </span>
      </section>;
    })}
    {Object.entries(done).map(([id, message]) => <p key={id} className="notice" role="status">{message}</p>)}
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}
