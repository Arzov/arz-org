import { FolderGit2, GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LinkedPullRequest } from '../../../packages/runner/src/github';
import { request } from './api';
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

/**
 * Pull requests that mention each task's identifier, by task id. Advisory: without GitHub
 * (or on any failure) tasks simply show no pull requests.
 */
export function usePullRequests(taskIds: string[]) {
  const [linked, setLinked] = useState<{ pulls: Record<string, LinkedPullRequest[]>; inaccessible: string[] }>({ pulls: {}, inaccessible: [] });
  const key = taskIds.join(',');
  useEffect(() => {
    if (!key) { setLinked({ pulls: {}, inaccessible: [] }); return; }
    const controller = new AbortController();
    void request(`/api/tasks/pull-requests?ids=${encodeURIComponent(key)}`, undefined, controller.signal)
      .then(response => response.json() as Promise<{ pullRequests?: Record<string, LinkedPullRequest[]>; inaccessible?: string[] }>)
      .then(data => { if (!controller.signal.aborted) setLinked({ pulls: data.pullRequests ?? {}, inaccessible: data.inaccessible ?? [] }); })
      .catch(() => { if (!controller.signal.aborted) setLinked({ pulls: {}, inaccessible: [] }); });
    return () => controller.abort();
  }, [key]);
  return linked;
}

/** Repository tags and a compact pull request count for task cards and rows. */
export function TaskLinks({ repositories, pulls }: { repositories: string[]; pulls?: LinkedPullRequest[] }) {
  if (!repositories.length && !pulls?.length) return null;
  const counts = ORDER.map(state => [state, pulls?.filter(pull => pull.state === state).length ?? 0] as const).filter(([, count]) => count);
  const lead = counts[0]?.[0];
  const Icon = lead ? STATES[lead].icon : GitPullRequest;
  return <span className="task-links">
    {repositories.map(name => <span key={name} className="repo-tag"><FolderGit2 size={11} aria-hidden="true" />{name}</span>)}
    {lead && <span className={`pr-count is-${lead}`} aria-label={`Pull requests: ${counts.map(([state, count]) => `${count} ${STATES[state].label.toLowerCase()}`).join(', ')}`}>
      <Icon size={12} aria-hidden="true" />{pulls!.length}
    </span>}
  </span>;
}

/** Pull requests linked to one task, newest state first, in task details. */
export function PullRequestList({ pulls, inaccessible = [] }: { pulls: LinkedPullRequest[] | undefined; inaccessible?: string[] }) {
  return <section className="task-pulls" aria-labelledby="pulls-title"><h3 id="pulls-title">Pull requests</h3>
    {!!inaccessible.length && <p className="form-note">You don't have access to {inaccessible.join(', ')} on GitHub, so pull requests there are not shown.</p>}
    {!pulls?.length ? <p className="form-note">None found. Pull requests link automatically when their branch, title or description mentions the task identifier.</p>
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
  if (!options.length) return null;
  return <fieldset className="repository-picker"><legend>Repositories</legend>
    <div>{options.map(name => <Checkbox key={name} id={`task-repo-${name}`} label={name} checked={value.includes(name)}
      onChange={on => onChange(on ? [...value, name] : value.filter(entry => entry !== name))} />)}</div>
  </fieldset>;
}
