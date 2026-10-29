import { FolderGit2, Square, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, failureMessage, request } from './api';
import { Confirm } from './Definitions';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Notice } from './ui/Notice';
import { PageHeader } from './ui/PageHeader';

interface Worktree {
  id: string; repository: string; branch: string; task: string | null; since: string; mine: boolean; person: { id: string; name: string };
  path?: string; changes?: { uncommitted: boolean; unpushed: boolean } | null;
}
interface Environment { id: string; packages: { name: string; version?: string }[]; services: { name: string; port: number; running: boolean }[]; lastUsedAt: string }
const json = async <T,>(path: string, body?: object, method?: 'DELETE') => (await request(path, body, undefined, method)).json() as Promise<T>;
const reason = (error: unknown, fallback: string) => error instanceof ApiError && error.detail && error.status < 500 ? error.detail : failureMessage(error, fallback);

/**
 * The person's worktrees and their build environments: what each holds that is not on GitHub yet, which environment and
 * services it has, and a way to stop an environment or remove a worktree. Agents open and prepare them; people decide when
 * to let them go.
 */
export function WorkspacesPage({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [mine, setMine] = useState<Worktree[] | null>(null);
  const [others, setOthers] = useState<Worktree[]>([]);
  const [environments, setEnvironments] = useState<Environment[] | null>(null);
  const [workspaceDown, setWorkspaceDown] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<Worktree | null>(null);
  const [removeError, setRemoveError] = useState('');

  const expiredOr = useCallback((caught: unknown, then: () => void) => {
    if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
    else then();
  }, [onSessionExpired]);
  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [own, all] = await Promise.all([json<{ worktrees: Worktree[] }>('/api/worktrees/mine'), json<{ worktrees: Worktree[] }>('/api/worktrees')]);
      setMine(own.worktrees);
      setOthers(all.worktrees.filter(entry => !entry.mine));
    } catch (caught) { expiredOr(caught, () => setLoadError(failureMessage(caught, 'Unable to load your worktrees.'))); return; }
    try { setEnvironments((await json<{ environments: Environment[] }>('/api/environments')).environments); setWorkspaceDown(false); }
    catch (caught) { expiredOr(caught, () => { setEnvironments(null); setWorkspaceDown(true); }); }
  }, [expiredOr]);
  useEffect(() => { void load(); }, [load]);

  async function down(worktree: Worktree, remove: boolean) {
    setBusy(worktree.id); setError('');
    try { await json(`/api/environments/${encodeURIComponent(worktree.id)}/down`, { remove }); await load(); }
    catch (caught) { expiredOr(caught, () => setError(reason(caught, 'Unable to stop the environment.'))); }
    finally { setBusy(''); }
  }
  async function remove(worktree: Worktree) {
    setBusy(worktree.id); setRemoveError('');
    const lost = !!worktree.changes && (worktree.changes.uncommitted || worktree.changes.unpushed);
    try {
      await json(`/api/worktrees/${encodeURIComponent(worktree.id)}${lost ? '?force=true' : ''}`, undefined, 'DELETE');
      setRemoving(null);
      await load();
    } catch (caught) { expiredOr(caught, () => setRemoveError(reason(caught, 'Unable to remove the worktree.'))); }
    finally { setBusy(''); }
  }

  if (!mine) return <div className="workspaces-page">{loadError ? <><Notice tone="error">{loadError}</Notice><Button onClick={() => void load()}>Retry</Button></> : <p role="status" className="loading">Loading your worktrees…</p>}</div>;
  const lostIn = (worktree: Worktree) => [worktree.changes?.uncommitted && 'uncommitted changes', worktree.changes?.unpushed && 'commits not pushed'].filter(Boolean).join(' and ');
  return <div className="workspaces-page">
    <PageHeader title="Workspaces" description="Your worktrees and the environments agents prepared to build and test them. Removing one is your call." />
    {workspaceDown && <Notice tone="warning">The workspace is not running on this server, so environments cannot be shown or stopped.</Notice>}
    {error && <Notice tone="error">{error}</Notice>}
    {!mine.length && <p className="muted">You have no worktrees in this organization.</p>}
    <ul className="workspace-list">{mine.map(worktree => {
      const environment = environments?.find(entry => entry.id === worktree.id);
      const running = !!environment?.services.some(service => service.running);
      return <li key={worktree.id}><article className="card" aria-label={`${worktree.repository} · ${worktree.branch}`}>
        <div className="workspace-heading">
          <FolderGit2 size={16} aria-hidden="true" />
          <strong>{worktree.repository}</strong><code>{worktree.branch}</code>
          {worktree.task && <Badge tone="neutral">{worktree.task}</Badge>}
          {!worktree.changes ? <Badge tone="neutral">State unknown</Badge>
            : !worktree.changes.uncommitted && !worktree.changes.unpushed ? <Badge tone="success">Saved on GitHub</Badge>
              : <>{worktree.changes.uncommitted && <Badge tone="warning">Uncommitted changes</Badge>}{worktree.changes.unpushed && <Badge tone="warning">Not pushed</Badge>}</>}
        </div>
        <p className="muted">{worktree.path} · since {new Date(worktree.since).toLocaleDateString()}</p>
        <div className="workspace-environment">
          {!environments ? <p className="muted">Environment unknown.</p>
            : !environment ? <p className="muted">No environment yet.</p>
              : <>
                <p>{environment.packages.map(entry => `${entry.name}${entry.version ? ` ${entry.version}` : ''}`).join(', ') || 'No packages'}</p>
                {environment.services.length > 0 && <ul className="workspace-services">{environment.services.map(service => <li key={service.name}>
                  {service.name}{service.running ? ` · port ${service.port} · running` : ' · stopped'}</li>)}</ul>}
              </>}
        </div>
        <div className="form-actions">
          {running && <Button icon={Square} disabled={!!busy} onClick={() => void down(worktree, false)}>Stop environment</Button>}
          {environment && <Button variant="ghost" disabled={!!busy} onClick={() => void down(worktree, true)}>Remove environment</Button>}
          <Button variant="ghost" icon={Trash2} disabled={!!busy} onClick={() => { setRemoveError(''); setRemoving(worktree); }}>Remove worktree</Button>
        </div>
      </article></li>;
    })}</ul>
    {others.length > 0 && <section className="workspace-others">
      <h2>Others in the organization</h2>
      <table aria-label="Others in the organization"><thead><tr><th>Person</th><th>Repository</th><th>Branch</th><th>Task</th></tr></thead>
        <tbody>{others.map(entry => <tr key={entry.id}><td>{entry.person.name}</td><td>{entry.repository}</td><td><code>{entry.branch}</code></td><td>{entry.task ?? '—'}</td></tr>)}</tbody></table>
    </section>}
    {removing && <Confirm title="Remove this worktree?" action="Remove worktree" pending={busy === removing.id} error={removeError} onClose={() => setRemoving(null)} onConfirm={() => void remove(removing)}>
      <p>{removing.repository} on <code>{removing.branch}</code>. Its folder and its environment go; the branch stays on GitHub if it was pushed.</p>
      {lostIn(removing) && <Notice tone="warning">Its {lostIn(removing)} will be lost.</Notice>}
    </Confirm>}
  </div>;
}
