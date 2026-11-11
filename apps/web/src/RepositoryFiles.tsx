import { ChevronRight, File as FileIcon, Folder, FolderOpen, GitCompareArrows, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FilePreviewBody, PreviewBar, type FilePreview } from './FilePreviewBody';
import { ApiError, failureMessage, request } from './api';
import { Notice } from './ui/Notice';
import { SearchSelect } from './ui/SearchSelect';
import { Select } from './ui/Select';
import { useEscapeClose } from './ui/useEscapeClose';
import { useMyRepositories } from './useMyRepositories';

export interface WorktreeSummary {
  id: string; repository: string; branch: string; task: string | null; since: string; mine: boolean;
  person: { id: string; name: string };
  path?: string; changes?: { uncommitted: boolean; unpushed: boolean } | null;
}
/** Where a file is read from: the person's local worktree (with uncommitted work) or a published branch on GitHub. */
export type FileSource = { kind: 'worktree'; worktreeId: string } | { kind: 'repository'; repository: string; ref: string };
interface Entry { name: string; path: string; type: 'dir' | 'file' | 'symlink' | 'other'; size: number | null; status: string | null; sensitive: boolean }

const json = async <T,>(path: string) => (await request(path)).json() as Promise<T>;
const repositoryPath = (repository: string) => `/api/repositories/${repository.split('/').map(encodeURIComponent).join('/')}`;
const sourcePath = (source: FileSource, kind: 'tree' | 'file' | 'diff', path: string) => source.kind === 'worktree'
  ? `/api/worktrees/${encodeURIComponent(source.worktreeId)}/${kind}?path=${encodeURIComponent(path)}`
  : `${repositoryPath(source.repository)}/${kind}?ref=${encodeURIComponent(source.ref)}&path=${encodeURIComponent(path)}`;
const statusMark: Record<string, string> = { modified: 'M', added: 'A', deleted: 'D', renamed: 'R', untracked: '?', ignored: '•' };
const statusName: Record<string, string> = { modified: 'modified', added: 'added', deleted: 'deleted', renamed: 'renamed', untracked: 'untracked', ignored: 'ignored by Git' };

/**
 * Read-only browser of any repository the person reaches: a branch with their worktree shows the local tree (Git state,
 * ignored files); any other branch is read from GitHub with their own login. Likely secrets are flagged.
 */
export function RepositoryFiles({ onOpen, onSessionExpired, active = true }: {
  onOpen: (file: { source: FileSource; label: string; path: string; initialDiff?: boolean }) => void;
  onSessionExpired: () => void;
  /** Whether the panel is in front of the person. It stays mounted when they look at something else, so it reads again when it comes back. */
  active?: boolean;
}) {
  const mine = useMyRepositories(onSessionExpired);
  const [worktrees, setWorktrees] = useState<WorktreeSummary[] | null>(null);
  const [repository, setRepository] = useState('');
  const [branches, setBranches] = useState<Record<string, string[]>>({});
  // A failed read is shown and can be tried again; it is never kept as an empty list of branches.
  const [branchError, setBranchError] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState('');
  const [children, setChildren] = useState<Record<string, Entry[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set(['']));
  const [truncated, setTruncated] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [comparison, setComparison] = useState('');
  const [changesTruncated, setChangesTruncated] = useState(false);
  const [changesError, setChangesError] = useState('');
  const sourceKey = useRef('');

  const expiredOr = useCallback((caught: unknown, then: () => void) => {
    if (caught instanceof ApiError && caught.status === 401) onSessionExpired(); else then();
  }, [onSessionExpired]);

  const loadWorktrees = useCallback(async () => {
    try { setWorktrees((await json<{ worktrees: WorktreeSummary[] }>('/api/worktrees/mine')).worktrees ?? []); setError(''); }
    catch (caught) { expiredOr(caught, () => { setWorktrees(current => current ?? []); setError(failureMessage(caught, 'Unable to load your worktrees.')); }); }
  }, [expiredOr]);
  useEffect(() => { void loadWorktrees(); }, [loadWorktrees]);

  // Repositories with the person's worktrees come first, then everything else their GitHub login reaches.
  const repositories = [...new Set([...(worktrees ?? []).map(entry => entry.repository), ...(mine.repositories ?? []).map(entry => entry.fullName)])];
  const ready = worktrees !== null && mine.repositories !== null;
  useEffect(() => { if (ready && !repositories.includes(repository)) setRepository(repositories[0] ?? ''); }, [ready, repositories.join('\n'), repository]);

  const loadBranches = useCallback(async (name: string) => {
    try {
      const names = (await json<{ branches: string[] }>(`${repositoryPath(name)}/branches`)).branches ?? [];
      setBranches(current => ({ ...current, [name]: names }));
      setBranchError(current => ({ ...current, [name]: false }));
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { onSessionExpired(); return; }
      setBranchError(current => ({ ...current, [name]: true }));
    }
  }, [onSessionExpired]);
  useEffect(() => { if (repository && !branches[repository] && !branchError[repository]) void loadBranches(repository); }, [repository, branches, branchError, loadBranches]);

  const local = (worktrees ?? []).filter(entry => entry.repository === repository);
  const published = (branches[repository] ?? []).filter(name => !local.some(entry => entry.branch === name));
  const options = [...local.map(entry => ({ value: `w:${entry.id}`, label: `${entry.branch} · worktree${entry.changes?.uncommitted ? ' · uncommitted' : ''}${entry.changes?.unpushed ? ' · not pushed' : ''}` })),
    ...published.map(name => ({ value: `b:${name}`, label: name }))];
  // Start on the person's own worktree, else the repository's default branch.
  useEffect(() => {
    if (!repository || options.some(option => option.value === selected)) return;
    const preferred = mine.repositories?.find(entry => entry.fullName === repository)?.defaultBranch;
    const next = local[0] ? `w:${local[0].id}` : published.includes(preferred ?? '') ? `b:${preferred}` : published[0] ? `b:${published[0]}` : '';
    if (next) setSelected(next);
  }, [repository, options.map(option => option.value).join('\n'), selected]);

  const worktree = selected.startsWith('w:') ? local.find(entry => entry.id === selected.slice(2)) : undefined;
  const source: FileSource | undefined = worktree ? { kind: 'worktree', worktreeId: worktree.id }
    : selected.startsWith('b:') && published.includes(selected.slice(2)) ? { kind: 'repository', repository, ref: selected.slice(2) } : undefined;
  const branch = worktree?.branch ?? (source?.kind === 'repository' ? source.ref : '');
  const label = `${repository} · ${branch}`;
  const key = source ? JSON.stringify(source) : '';
  sourceKey.current = key;

  const folder = useCallback(async (target: FileSource, path: string) => {
    setBusy(path || '.');
    try {
      const result = await json<{ entries: Entry[]; truncated: boolean; comparison?: { reference: string } | null; changesTruncated?: boolean; changesError?: string | null }>(sourcePath(target, 'tree', path));
      if (JSON.stringify(target) !== sourceKey.current) return;
      setChildren(current => ({ ...current, [path]: result.entries }));
      setTruncated(current => ({ ...current, [path]: result.truncated }));
      setComparison(result.comparison?.reference ?? ''); setChangesTruncated(!!result.changesTruncated);
      setChangesError(result.changesError ?? '');
    } catch (caught) { expiredOr(caught, () => setError(failureMessage(caught, 'Unable to read that folder.'))); }
    finally { setBusy(''); }
  }, [expiredOr]);

  useEffect(() => {
    setChildren({}); setExpanded(new Set([''])); setTruncated({}); setError(''); setComparison(''); setChangesTruncated(false); setChangesError('');
    if (source) void folder(source, '');
  }, [key, folder]);

  /** Reads again what changes while an agent works: worktrees, the branches on GitHub and the open folder. */
  const reload = useCallback(() => {
    void loadWorktrees();
    if (repository) void loadBranches(repository);
    if (source) { setChildren({}); setExpanded(new Set([''])); void folder(source, ''); }
  }, [loadWorktrees, loadBranches, repository, key, folder]); // eslint-disable-line react-hooks/exhaustive-deps
  const wasActive = useRef(active);
  useEffect(() => {
    const returned = active && !wasActive.current;
    wasActive.current = active;
    if (returned) reload();
  }, [active, reload]);
  // Coming back to the tab after working elsewhere (an agent may have pushed a branch meanwhile).
  useEffect(() => {
    if (!active) return;
    const visible = () => { if (document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', visible);
    return () => document.removeEventListener('visibilitychange', visible);
  }, [active, reload]);

  async function toggle(entry: Entry) {
    if (entry.type !== 'dir' || !source) return;
    const next = new Set(expanded);
    if (next.has(entry.path)) next.delete(entry.path);
    else { next.add(entry.path); if (!children[entry.path]) await folder(source, entry.path); }
    setExpanded(next);
  }

  if (!ready) return <p role="status" className="muted">Loading repositories…</p>;
  if (!repositories.length) return <>{mine.error ? <Notice tone="warning">{mine.error}</Notice> : <p className="muted">No repositories to show yet.</p>}</>;
  const rows = (path: string, depth: number): React.ReactNode => (children[path] ?? []).map(entry => <li key={entry.path}>
    <button type="button" className={`file-row${entry.status ? ` git-${entry.status}` : ''}${entry.sensitive ? ' is-sensitive' : ''}`} style={{ paddingLeft: 8 + depth * 14 }}
      aria-expanded={entry.type === 'dir' ? expanded.has(entry.path) : undefined}
      title={[entry.status ? statusName[entry.status] : '', entry.sensitive ? 'This file may hold credentials' : ''].filter(Boolean).join(' · ') || undefined}
      onClick={() => entry.type === 'dir' ? void toggle(entry) : entry.type === 'file' && source ? onOpen({ source, label, path: entry.path, initialDiff: entry.status === 'deleted' }) : undefined}>
      {entry.type === 'dir' ? (expanded.has(entry.path) ? <FolderOpen size={14} aria-hidden="true" /> : <Folder size={14} aria-hidden="true" />) : <FileIcon size={14} aria-hidden="true" />}
      <span className="file-name">{entry.name}</span>
      {entry.status && <span className={`file-status is-${entry.status}`} aria-label={statusName[entry.status]} title={statusName[entry.status]}>{statusMark[entry.status]}</span>}
    </button>
    {entry.type === 'dir' && expanded.has(entry.path) && <ul>{rows(entry.path, depth + 1)}
      {busy === entry.path && <li className="muted file-loading">Loading…</li>}
      {truncated[entry.path] && <li className="muted file-loading">Showing the first 2,000 entries.</li>}</ul>}
  </li>);

  return <div className="files-panel">
    <div className="files-toolbar">
      <div className="files-select">
        <SearchSelect id="chat-repository-select" ariaLabel="Repository" searchLabel="Search repositories" compact value={repository}
          onChange={next => { setRepository(next); setSelected(''); }} options={repositories.map(name => ({ value: name, label: name }))} />
      </div>
    </div>
    <div className="files-toolbar">
      <div className="files-select">
        {options.length ? <Select id="chat-branch-select" ariaLabel="Branch" compact value={selected} onChange={setSelected} options={options} />
          : branchError[repository] ? <p role="alert" className="muted">Unable to load the branches. <button type="button" className="link-button" onClick={() => void loadBranches(repository)}>Try again</button></p>
          : branches[repository] ? <p role="status" className="muted">No branches to show.</p>
          : <p role="status" className="muted">Loading branches…</p>}
      </div>
      <button type="button" className="ghost icon-button" aria-label="Refresh files" disabled={!!busy} onClick={reload}><RefreshCw size={14} aria-hidden="true" /></button>
    </div>
    {mine.error && <Notice tone="warning">{mine.error}</Notice>}
    {error && <Notice tone="error">{error}</Notice>}
    {comparison && <p className="file-git-reference" title={`Changes since the merge base with ${comparison}`}>Changes vs {comparison}{source?.kind === 'worktree' ? ' + local edits' : ''}</p>}
    {changesTruncated && <Notice tone="warning">GitHub shows at most 300 changed files. Use a worktree for the complete comparison.</Notice>}
    {changesError && <Notice tone="warning">{changesError}</Notice>}
    {source && <ul className="file-tree" aria-label={`Files in ${label}`}>
      {children[''] ? rows('', 0) : <li className="muted file-loading">Loading files…</li>}
      {truncated[''] && <li className="muted file-loading">Showing the first 2,000 entries.</li>}
    </ul>}
  </div>;
}

/** Full-height read-only viewer. It replaces the conversation and returns to it with one action. */
interface FileDiff { path: string; base: string; reference: string; patch: string; truncated: boolean; sensitive: boolean; omitted?: boolean }

function DiffBody({ diff }: { diff: FileDiff }) {
  let before = 0; let after = 0; let inHunk = false;
  return <>
    <p className="file-git-reference">Changes since the merge base with <strong>{diff.reference}</strong> · <code>{diff.base.slice(0, 12)}</code></p>
    {diff.truncated && <Notice tone="warning">Diff truncated at 512 KB.</Notice>}
    {diff.omitted ? <p className="muted file-loading" role="status">GitHub did not provide a text diff for this file (binary or too large).</p>
      : !diff.patch ? <p className="muted file-loading" role="status">No changes against this base. Ignored files are not included in Git diffs.</p>
      : <pre className="file-content file-diff" tabIndex={0} aria-label={`Diff of ${diff.path}`}>{diff.patch.split('\n').map((line, index) => {
        const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
        if (hunk) { before = Number(hunk[1]); after = Number(hunk[2]); inHunk = true; }
        const meta = !!hunk || line.startsWith('\\') || !inHunk && /^(diff |index |--- |\+\+\+ |new file |deleted file |Binary )/.test(line);
        const added = !meta && line.startsWith('+'); const removed = !meta && line.startsWith('-');
        const context = !meta && line.startsWith(' ');
        return <div key={index} className={`file-line${added ? ' diff-added' : removed ? ' diff-deleted' : meta ? ' diff-meta' : ''}`}>
          <span className="file-line-number" aria-hidden="true">{removed || context ? before++ : ''}</span>
          <span className="file-line-number" aria-hidden="true">{added || context ? after++ : ''}</span><span className="file-line-text">{line}</span></div>;
      })}</pre>}
  </>;
}

export function FileViewer({ source, label, path, initialDiff = false, onBack, onSessionExpired }: {
  source: FileSource; label: string; path: string; initialDiff?: boolean; onBack: () => void; onSessionExpired: () => void;
}) {
  const [file, setFile] = useState<FilePreview | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'file' | 'diff'>(initialDiff ? 'diff' : 'file');
  const [diff, setDiff] = useState<FileDiff | null>(null);
  const [diffError, setDiffError] = useState('');
  const [version, setVersion] = useState(0);
  const key = JSON.stringify(source);
  useEffect(() => { setMode(initialDiff ? 'diff' : 'file'); setDiff(null); setDiffError(''); }, [key, path, initialDiff]);
  useEffect(() => {
    let alive = true;
    setFile(null); setError('');
    if (initialDiff) return;
    void (async () => {
      try {
        const result = await json<FilePreview>(sourcePath(JSON.parse(key) as FileSource, 'file', path));
        if (alive) setFile(result);
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
        else if (alive) setError(caught instanceof ApiError && caught.status < 500 && caught.detail ? caught.detail : failureMessage(caught, 'Unable to read that file.'));
      }
    })();
    return () => { alive = false; };
  }, [key, path, onSessionExpired, initialDiff, version]);
  useEffect(() => {
    if (mode !== 'diff') return;
    let alive = true;
    setDiff(null); setDiffError('');
    void json<FileDiff>(sourcePath(JSON.parse(key) as FileSource, 'diff', path)).then(result => { if (alive) setDiff(result); }).catch(caught => {
      if (!alive) return;
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      else setDiffError(caught instanceof ApiError && caught.detail ? caught.detail : failureMessage(caught, 'Unable to read the diff.'));
    });
    return () => { alive = false; };
  }, [key, path, mode, version, onSessionExpired]);
  const panel = useRef<HTMLElement>(null);
  useEscapeClose(panel, onBack);
  const text = file && file.kind !== 'image' ? file.text : '';
  const lines = text.split('\n');
  const leading = <>
    <button type="button" className="ghost icon-button" aria-label="Close preview" onClick={onBack}><X size={16} aria-hidden="true" /></button>
    <div className="file-crumb"><code title={`${label} · ${path}`}>{path}</code>
      {file && <span className="muted">{file.kind === 'image' ? `${file.mime} · ` : `${Math.max(lines.length - (text.endsWith('\n') ? 1 : 0), 0)} lines · `}{file.size.toLocaleString()} bytes</span>}</div>
  </>;
  const actions = <>
    <button type="button" className="ghost" aria-pressed={mode === 'diff'} onClick={() => setMode(current => current === 'diff' ? 'file' : 'diff')}><GitCompareArrows size={14} aria-hidden="true" />{mode === 'diff' ? 'View file' : 'View diff'}</button>
    <button type="button" className="ghost icon-button" aria-label="Refresh preview" onClick={() => setVersion(current => current + 1)}><RefreshCw size={14} aria-hidden="true" /></button>
  </>;
  return <section ref={panel} className="file-viewer" aria-label={`Viewing ${path}`}>
    {(mode === 'diff' || !file) && <PreviewBar leading={leading}>{actions}</PreviewBar>}
    {(file?.sensitive || diff?.sensitive) && <Notice tone="warning">This file may hold credentials. It is shown only to you and stays read-only.</Notice>}
    {mode === 'diff' ? diffError ? <Notice tone="error">{diffError}</Notice> : diff ? <DiffBody diff={diff} /> : <p role="status" className="muted">Loading diff…</p>
      : initialDiff ? <p className="muted file-loading">This file was deleted. Use View diff to inspect its changes.</p>
      : error ? <Notice tone="error">{error}</Notice> : !file ? <p role="status" className="muted">Loading file…</p>
      : <FilePreviewBody file={file} leading={leading} trailing={actions} />}
  </section>;
}
