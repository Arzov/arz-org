import type { Dispatch, SetStateAction } from 'react';
import type { CatalogData } from './Catalog';
import { RepositoryPicker } from './TaskLinks';
import { Checkbox } from './ui/Checkbox';
import { parsePullRequestUrl, pullRequestKey, pullRequestUrl, resolveRepository, type TaskPullRequest } from './tasks';

export interface Attachments { labels: string[]; repositories: string[]; pullRequests: TaskPullRequest[] }
export interface AttachmentEditorState { url: string; urlError: string; repositoryError: string }
export const emptyAttachmentEditor = (): AttachmentEditorState => ({ url: '', urlError: '', repositoryError: '' });
export const attachmentEditorBlocked = (editor: AttachmentEditorState) => !!(editor.url || editor.urlError || editor.repositoryError);
export type SetAttachmentEditor = Dispatch<SetStateAction<AttachmentEditorState>>;

export function eligibleRepositories(catalog: CatalogData, projectKey: string): string[] {
  const project = catalog.projects.find(entry => entry.key === projectKey);
  const projects = project?.system || projectKey === 'ORG' ? catalog.projects : project ? [project] : [];
  const identities = projects.flatMap(entry => (entry.repositories ?? []).map(repository => repository.github));
  return identities.filter((identity, index) => identities.findIndex(other => other.toLowerCase() === identity.toLowerCase()) === index);
}

const repositoryKey = (repository: string, options: string[]) => (resolveRepository(repository, options) ?? repository).toLowerCase();

/** Historical stranded references survive unrelated edits; newly attached pairs must be eligible. */
export function attachmentProblem(value: Attachments, options: string[], previous?: Pick<Attachments, 'repositories' | 'pullRequests'>): string {
  const attached = new Set(value.repositories.map(repository => repositoryKey(repository, options)));
  const before = new Set(previous?.repositories.map(repository => repositoryKey(repository, options)));
  const existing = new Set(previous?.pullRequests.map(pullRequestKey));
  for (const ref of value.pullRequests) {
    const key = repositoryKey(ref.repository, options);
    if (before.has(key) && !attached.has(key)) return `Remove ${ref.repository}#${ref.number} before detaching its repository.`;
    if (!existing.has(pullRequestKey(ref)) && (!resolveRepository(ref.repository, options) || !attached.has(key))) {
      return 'Choose an eligible repository and attach it to the task before adding its pull request.';
    }
  }
  return '';
}

export function TaskAttachments({ value, onChange, options, labelOptions = [], editor, setEditor }: {
  value: Attachments; onChange: (value: Attachments) => void; options: string[]; labelOptions?: string[]; editor: AttachmentEditorState; setEditor: SetAttachmentEditor;
}) {
  const { url, urlError, repositoryError } = editor;
  const update = (changes: Partial<AttachmentEditorState>) => setEditor(current => ({ ...current, ...changes }));

  // Labels come from the organization's vocabulary; a label a task already has stays listed even if it was removed since.
  const choices = [...new Set([...labelOptions, ...value.labels])].sort();
  const toggle = (entry: string, on: boolean) => onChange({ ...value, labels: on ? [...value.labels, entry] : value.labels.filter(label => label !== entry) });
  function attach() {
    const parsed = parsePullRequestUrl(url);
    if (!parsed) { update({ urlError: 'Enter a GitHub pull request URL: https://github.com/owner/repo/pull/123, without a query or fragment.' }); return; }
    const repository = resolveRepository(parsed.repository, options);
    if (!repository) { update({ urlError: 'Choose an eligible repository for this project.' }); return; }
    const ref = { ...parsed, repository };
    if (value.pullRequests.some(entry => pullRequestKey(entry) === pullRequestKey(ref))) { update({ url: '', urlError: '' }); return; }
    if (value.pullRequests.length >= 20) { update({ urlError: 'Attach at most 20 pull requests.' }); return; }
    const next = { ...value, pullRequests: [...value.pullRequests, ref] };
    const problem = attachmentProblem(next, options, value);
    if (problem) { update({ urlError: problem }); return; }
    onChange(next); update({ url: '', urlError: '' });
  }

  return <div className="task-attachments">
    <fieldset className="label-editor"><legend>Labels</legend>
      {choices.length ? <div className="label-choices">{choices.map(entry => <Checkbox key={entry} id={`task-label-${entry}`} label={entry} checked={value.labels.includes(entry)} onChange={on => toggle(entry, on)} />)}</div>
        : <p className="form-note">No labels yet. An admin can add them from Tasks → Configuration.</p>}
    </fieldset>
    <RepositoryPicker options={options} value={value.repositories} onChange={repositories => {
      const next = { ...value, repositories };
      const problem = attachmentProblem(next, options, value);
      if (problem) update({ repositoryError: problem });
      else { onChange(next); update({ repositoryError: '', urlError: '' }); }
    }} />
    <fieldset className="manual-pulls"><legend>Attached pull requests</legend>
      <label htmlFor="task-pull-request-url">Pull request URL</label>
      <div className="attachment-input"><input id="task-pull-request-url" type="text" value={url} onChange={event => update({ url: event.target.value, urlError: '' })} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); attach(); } }} />
        <button type="button" onClick={attach}>Attach pull request</button></div>
      <p className="form-note">References save without GitHub access; attaching does not verify existence or grant access.</p>
      <ul className="manual-pull-list">{value.pullRequests.map(ref => <li key={pullRequestKey(ref)}>
        <a href={pullRequestUrl(ref)} target="_blank" rel="noopener noreferrer">{ref.repository}#{ref.number}</a>
        <button type="button" aria-label={`Remove ${ref.repository}#${ref.number}`} onClick={() => { onChange({ ...value, pullRequests: value.pullRequests.filter(entry => pullRequestKey(entry) !== pullRequestKey(ref)) }); update({ urlError: '', repositoryError: '' }); }}>Remove</button>
      </li>)}</ul>
    </fieldset>
    {attachmentEditorBlocked(editor) && <p id="attachment-edit-note" className="form-note" role="status">Finish attachment edits before creating, saving or submitting for review: use Attach pull request, or clear the pending field. Resolve any attachment validation errors.</p>}
    {[urlError, repositoryError].filter(Boolean).map(error => <p key={error} className="error" role="alert">{error}</p>)}
  </div>;
}
