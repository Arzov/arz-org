import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { ApiError, failureMessage, request, type User } from './api';
import { Badge, type BadgeTone } from './ui/Badge';
import { Button } from './ui/Button';
import { Notice } from './ui/Notice';
import { effectiveBranchModel, type CustomBranchModel } from '../../../packages/domain/src/branch-model';

export interface OrganizationStatus {
  repository: string | null; branch: string | null; commit: string | null; revision: string;
  status: 'ok' | 'error' | 'not-synced'; lastSyncAt: string | null; lastAttemptAt: string | null; error: string | null; configured: boolean;
}
const STATES: Record<OrganizationStatus['status'], { label: string; tone: BadgeTone }> = {
  ok: { label: 'Synced', tone: 'success' }, error: { label: 'Sync failed', tone: 'danger' }, 'not-synced': { label: 'Not synced', tone: 'warning' },
};
const valid = (value: unknown): value is OrganizationStatus =>
  !!value && typeof value === 'object' && (value as OrganizationStatus).status in STATES && typeof (value as OrganizationStatus).revision === 'string';

/** Where the organization's configuration comes from, and an administrator's "Sync now". */
export function OrganizationStatusBlock({ user, onSessionExpired, onSynced }: { user: User; onSessionExpired: () => void; onSynced?: () => void }) {
  const [state, setState] = useState<OrganizationStatus | null | 'unavailable'>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void request('/api/organization', undefined, controller.signal).then(async response => {
      const body: unknown = await response.json();
      if (!controller.signal.aborted) setState(valid(body) ? body : 'unavailable');
    }).catch(failure => {
      if (controller.signal.aborted) return;
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired();
      else setState('unavailable');
    });
    return () => controller.abort();
  }, [onSessionExpired]);

  async function sync() {
    setPending(true);
    setError('');
    try {
      // Read the body on failure too: it explains what went wrong (access, branch, invalid configuration).
      const response = await fetch('/api/organization/sync', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (response.status === 401) { onSessionExpired(); return; }
      const body = await response.json().catch(() => ({})) as { organization?: unknown; error?: unknown };
      if (valid(body.organization)) setState(body.organization);
      if (!response.ok) throw typeof body.error === 'string' ? new Error(body.error) : new ApiError(response.status);
      onSynced?.();
    } catch (failure) {
      setError(failure instanceof ApiError ? failureMessage(failure, 'Unable to sync the organization. Try again.') : (failure as Error).message);
    } finally { setPending(false); }
  }

  const status = state && state !== 'unavailable' ? state : null;
  const message = error || status?.error;
  return <section className="card organization-status" aria-labelledby="organization-title">
    <div className="card-title"><h2 id="organization-title">Organization repository</h2>{status && <Badge tone={STATES[status.status].tone}>{STATES[status.status].label}</Badge>}</div>
    {state === 'unavailable' ? <p className="card-description">Organization status is unavailable.</p>
      : !status ? <p className="card-description" role="status">Loading…</p>
      : <>
        <p className="card-description">{status.status === 'not-synced'
          ? 'Using the configuration built into the image. Sync to read the organization repository.'
          : 'Agents, skills, projects and policies come from the tracked branch. Changes merged there apply after a sync.'}</p>
        <dl className="organization-facts">
          <div><dt>Repository</dt><dd>{status.repository ?? 'Not configured'}</dd></div>
          <div><dt>Branch</dt><dd><code>{status.branch ?? '—'}</code></dd></div>
          <div><dt>Commit</dt><dd>{status.commit ? <code title={status.commit}>{status.commit.slice(0, 7)}</code> : '—'}</dd></div>
          <div><dt>Last sync</dt><dd>{status.lastSyncAt ? <time dateTime={status.lastSyncAt}>{new Date(status.lastSyncAt).toLocaleString()}</time> : 'Never'}</dd></div>
        </dl>
      </>}
    {message && <Notice tone="error">{message}</Notice>}
    {user.role === 'admin' && status?.configured && <div className="card-actions">
      <Button icon={RefreshCw} disabled={pending} onClick={() => void sync()}>{pending ? 'Syncing…' : 'Sync now'}</Button>
    </div>}
  </section>;
}

/** The repository's effective branch model: GitFlow unless an administrator registered another one. */
export function BranchModelSummary({ model }: { model?: CustomBranchModel }) {
  const effective = effectiveBranchModel(model);
  return <details className="branch-model">
    <summary><Badge tone={effective.kind === 'gitflow' ? 'neutral' : 'brand'}>{effective.kind === 'gitflow' ? 'GitFlow' : 'Custom branch model'}</Badge></summary>
    <p>{effective.description}</p>
    <ul className="branch-rules">{effective.branches.map(branch => <li key={branch.pattern}>
      <code>{branch.pattern}</code>
      <span>{[branch.purpose, branch.base && `from ${branch.base}`, branch.target && `into ${branch.target}`].filter(Boolean).join(' · ')}</span>
    </li>)}</ul>
    <p className="branch-meta">{[effective.mergeStrategy && `Merge: ${effective.mergeStrategy}`, effective.neverDelete.length && `Never deleted: ${effective.neverDelete.join(', ')}`].filter(Boolean).join(' · ')}</p>
  </details>;
}
