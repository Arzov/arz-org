import { FolderGit2, GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { LinkedPullRequest } from '../../../packages/runner/src/github';
import { activeOrganizationId, ApiError, request } from './api';
import { resolveRepository, type TaskPullRequest } from './tasks';
import { Badge, type BadgeTone } from './ui/Badge';
import { Checkbox } from './ui/Checkbox';

export type { LinkedPullRequest };
type PullState = LinkedPullRequest['state'];
const STATES: Record<PullState, { label: string; icon: LucideIcon; tone: BadgeTone }> = {
  open: { label: 'Open', icon: GitPullRequest, tone: 'success' },
  draft: { label: 'Draft', icon: GitPullRequestDraft, tone: 'solid' },
  merged: { label: 'Merged', icon: GitMerge, tone: 'brand' },
  closed: { label: 'Closed', icon: GitPullRequestClosed, tone: 'neutral' },
};
const ORDER: PullState[] = ['open', 'draft', 'merged', 'closed'];

interface PullLookup {
  pulls: Record<string, LinkedPullRequest[]>; inaccessible: string[]; limited: string[]; unavailable: string[];
  loading: boolean; error: string;
}
const emptyLookup = (): PullLookup => ({ pulls: {}, inaccessible: [], limited: [], unavailable: [], loading: false, error: '' });
type LookupNotices = Pick<PullLookup, 'loading' | 'error' | 'inaccessible' | 'limited' | 'unavailable'> & { retry?: () => void };

/** Per-view lookup; revision and organization changes invalidate results before the next effect. */
export function usePullRequests(taskIds: string[], revision?: string | number, onSessionExpired?: () => void) {
  const [attempt, setAttempt] = useState(0);
  const [linked, setLinked] = useState<PullLookup & { context: string }>({ ...emptyLookup(), context: '' });
  const key = taskIds.join(',');
  const context = JSON.stringify([key, revision, activeOrganizationId(), attempt]);
  const expired = useRef(onSessionExpired);
  expired.current = onSessionExpired;
  useEffect(() => {
    if (!key) { setLinked({ ...emptyLookup(), context }); return; }
    const controller = new AbortController();
    setLinked({ ...emptyLookup(), context, loading: true });
    void request(`/api/tasks/pull-requests?ids=${encodeURIComponent(key)}`, undefined, controller.signal)
      .then(response => response.json() as Promise<{ pullRequests: Record<string, LinkedPullRequest[]>; inaccessible?: string[]; limited?: string[]; unavailable?: string[] }>)
      .then(data => {
        if (!data.pullRequests || typeof data.pullRequests !== 'object' || Array.isArray(data.pullRequests)
          || !Object.values(data.pullRequests).every(Array.isArray)
          || ![data.inaccessible, data.limited, data.unavailable].every(value => value === undefined || (Array.isArray(value) && value.every(entry => typeof entry === 'string')))) throw new Error('Invalid pull request response');
        if (!controller.signal.aborted) setLinked({ context, loading: false, error: '', pulls: data.pullRequests, inaccessible: data.inaccessible ?? [], limited: data.limited ?? [], unavailable: data.unavailable ?? [] });
      })
      .catch(error => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) expired.current?.();
        setLinked({ ...emptyLookup(), context, error: 'Unable to load pull requests. Check your GitHub connection and try again.' });
      });
    return () => controller.abort();
  }, [key, context]);
  const current = linked.context === context ? linked : { ...emptyLookup(), loading: !!key };
  return { ...current, retry: () => setAttempt(value => value + 1) };
}

export function PullRequestNotices({ loading = false, error = '', inaccessible = [], limited = [], unavailable = [], retry }: Partial<LookupNotices>) {
  return <>
    {loading && <p className="form-note" role="status">Loading pull requests…</p>}
    {error && <p className="error" role="status">{error}</p>}
    {!!inaccessible.length && <p className="form-note">You don't have access to {inaccessible.join(', ')} on GitHub, so pull requests there are not shown.</p>}
    {(limited.length > 0 || unavailable.length > 0) && <p className="form-note">
      {limited.length > 0 && `Automatic discovery checks only the 100 most recent pull requests in ${limited.join(', ')}. Older matches may be missing; explicit references are looked up separately. `}
      {unavailable.length > 0 && `Pull request details unavailable for ${unavailable.join(', ')}. Saved references remain attached; this does not prove they do not exist or that repository access was denied.`}
    </p>}
    {retry && (error || inaccessible.length > 0 || unavailable.length > 0) && <button type="button" onClick={retry} disabled={loading}>Retry pull requests</button>}
  </>;
}

/** Repository tags and a compact pull request count for task cards and rows. */
export function TaskLinks({ repositories, pulls, references = [] }: { repositories: string[]; pulls?: LinkedPullRequest[]; references?: TaskPullRequest[] }) {
  if (!repositories.length && !pulls?.length && !references.length) return null;
  const counts = ORDER.map(state => [state, pulls?.filter(pull => pull.state === state).length ?? 0] as const).filter(([, count]) => count);
  const lead = counts[0]?.[0];
  const Icon = lead ? STATES[lead].icon : GitPullRequest;
  return <span className="task-links">
    {repositories.map(name => <span key={name} className="repo-tag"><FolderGit2 size={11} aria-hidden="true" />{name}</span>)}
    {references.map(ref => <span key={`${ref.repository}#${ref.number}`} className="repo-tag" title="Saved reference; existence and access are not verified">{ref.repository}#{ref.number}</span>)}
    {lead && <span className={`pr-count is-${lead}`} aria-label={`Pull requests: ${counts.map(([state, count]) => `${count} ${STATES[state].label.toLowerCase()}`).join(', ')}`}>
      <Icon size={12} aria-hidden="true" />{pulls!.length}
    </span>}
  </span>;
}

/** Pull requests linked to one task, newest state first, in task details. */
export function PullRequestList({ pulls, loading = false, error = '', inaccessible = [], limited = [], unavailable = [], retry }: { pulls: LinkedPullRequest[] | undefined } & Partial<LookupNotices>) {
  const incomplete = loading || !!error || inaccessible.length > 0 || limited.length > 0 || unavailable.length > 0;
  return <section className="task-pulls" aria-labelledby="pulls-title"><h3 id="pulls-title">Pull requests</h3>
    <PullRequestNotices loading={loading} error={error} inaccessible={inaccessible} limited={limited} unavailable={unavailable} retry={retry} />
    {!pulls?.length ? !incomplete && <p className="form-note">None found. Pull requests link automatically when their branch, title or description mentions the task identifier.</p>
      : <ul>{[...pulls].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)).map(pull => {
        const state = STATES[pull.state];
        return <li key={`${pull.repository}#${pull.number}`}><state.icon size={14} aria-hidden="true" className={`pr-icon is-${pull.state}`} />
          <div><a href={pull.url} target="_blank" rel="noopener noreferrer">{pull.title}</a>
            <span className="pull-meta">{pull.repository}#{pull.number}{pull.branch ? ` · ${pull.branch}` : ''}</span></div>
          <Badge tone={state.tone}>{state.label}</Badge></li>;
      })}</ul>}
  </section>;
}

/** Repositories registered for the task's project; the task is tagged with the ones it touches. */
export function RepositoryPicker({ options, value, onChange }: { options: string[]; value: string[]; onChange: (value: string[]) => void }) {
  if (!options.length && !value.length) return null;
  const unknown = value.filter(entry => !resolveRepository(entry, options));
  return <fieldset className="repository-picker"><legend>Repositories</legend>
    <div>{options.map(name => <Checkbox key={name} id={`task-repo-${name}`} label={name} checked={value.some(entry => resolveRepository(entry, options) === name)}
      onChange={on => onChange(on ? [...value, name] : value.filter(entry => resolveRepository(entry, options) !== name))} />)}</div>
    {!!unknown.length && <><p className="form-note">Historical repositories not uniquely registered in this scope. They remain attached until explicitly removed.</p>
      <ul className="manual-pull-list">{unknown.map(name => <li key={name}><code>{name}</code><button type="button" aria-label={`Remove repository ${name}`} onClick={() => onChange(value.filter(entry => entry !== name))}>Remove</button></li>)}</ul></>}
  </fieldset>;
}
