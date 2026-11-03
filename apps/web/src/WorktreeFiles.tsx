import { ChevronRight, File as FileIcon, Folder, FolderOpen, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { highlightedLines } from './fileSyntax';
import { ApiError, failureMessage, request } from './api';
import { Confirm } from './Definitions';
import { Button } from './ui/Button';
import { Notice } from './ui/Notice';
import { Select } from './ui/Select';

export interface WorktreeSummary {
  id: string; repository: string; branch: string; task: string | null; since: string; mine: boolean;
  person: { id: string; name: string };
  path?: string; changes?: { uncommitted: boolean; unpushed: boolean } | null;
}
interface Entry { name: string; path: string; type: 'dir' | 'file' | 'symlink' | 'other'; size: number | null; status: string | null; sensitive: boolean }
interface Environment { id: string; services: { name: string; running: boolean }[] }
type FilePreview = { path: string; size: number; sensitive: boolean } & (
  { kind?: 'text'; text: string } | { kind: 'image'; mime: string; dataUrl: string }
);

const json = async <T,>(path: string, body?: object, method?: 'DELETE') => (await request(path, body, undefined, method)).json() as Promise<T>;
const statusMark: Record<string, string> = { modified: 'M', added: 'A', deleted: 'D', renamed: 'R', untracked: '?', ignored: '•' };
const statusName: Record<string, string> = { modified: 'modified', added: 'added', deleted: 'deleted', renamed: 'renamed', untracked: 'untracked', ignored: 'ignored by Git' };

/** Server-side file tree for one of the person's worktrees. Read-only: it lists ignored files too, and flags likely secrets. */
export function WorktreeFiles({ onOpen, onSessionExpired, onLoaded }: {
  onOpen: (file: { worktreeId: string; label: string; path: string }) => void;
  onSessionExpired: () => void;
  onLoaded?: (worktrees: WorktreeSummary[]) => void;
}) {
  const [worktrees, setWorktrees] = useState<WorktreeSummary[] | null>(null);
  const [selected, setSelected] = useState('');
  const [children, setChildren] = useState<Record<string, Entry[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set(['']));
  const [truncated, setTruncated] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [environments, setEnvironments] = useState<Environment[] | null>(null);
  const [managing, setManaging] = useState(false);
  const [removing, setRemoving] = useState<WorktreeSummary | null>(null);
  const [removingError, setRemovingError] = useState('');

  const expiredOr = useCallback((caught: unknown, then: () => void) => {
    if (caught instanceof ApiError && caught.status === 401) onSessionExpired(); else then();
  }, [onSessionExpired]);

  const load = useCallback(async () => {
    setError('');
    try {
      const [own, all] = await Promise.all([json<{ worktrees: WorktreeSummary[] }>('/api/worktrees/mine'), json<{ worktrees: WorktreeSummary[] }>('/api/worktrees')]);
      const mine = own.worktrees ?? [];
      setWorktrees(mine); onLoaded?.(all.worktrees ?? []);
      setSelected(current => mine.some(entry => entry.id === current) ? current : mine[0]?.id ?? '');
    } catch (caught) { expiredOr(caught, () => setError(failureMessage(caught, 'Unable to load your worktrees.'))); }
    try { setEnvironments((await json<{ environments: Environment[] }>('/api/environments')).environments); }
    catch { setEnvironments(null); }
  }, [expiredOr, onLoaded]);
  useEffect(() => { void load(); }, [load]);

  const folder = useCallback(async (worktreeId: string, path: string) => {
    setBusy(path || '.');
    try {
      const result = await json<{ entries: Entry[]; truncated: boolean }>(`/api/worktrees/${encodeURIComponent(worktreeId)}/tree?path=${encodeURIComponent(path)}`);
      setChildren(current => ({ ...current, [path]: result.entries }));
      setTruncated(current => ({ ...current, [path]: result.truncated }));
    } catch (caught) { expiredOr(caught, () => setError(failureMessage(caught, 'Unable to read that folder.'))); }
    finally { setBusy(''); }
  }, [expiredOr]);

  useEffect(() => {
    setChildren({}); setExpanded(new Set([''])); setTruncated({});
    if (selected) void folder(selected, '');
  }, [selected, folder]);

  async function toggle(entry: Entry) {
    if (entry.type !== 'dir') return;
    const next = new Set(expanded);
    if (next.has(entry.path)) next.delete(entry.path);
    else { next.add(entry.path); if (!children[entry.path]) await folder(selected, entry.path); }
    setExpanded(next);
  }
  async function down(remove: boolean) {
    const worktree = worktrees?.find(entry => entry.id === selected);
    if (!worktree) return;
    setBusy('environment');
    try { await json(`/api/environments/${encodeURIComponent(worktree.id)}/down`, { remove }); await load(); }
    catch (caught) { expiredOr(caught, () => setError(failureMessage(caught, 'Unable to stop the environment.'))); }
    finally { setBusy(''); }
  }
  async function remove() {
    if (!removing) return;
    setBusy('remove'); setRemovingError('');
    const lost = !!removing.changes && (removing.changes.uncommitted || removing.changes.unpushed);
    try {
      await json(`/api/worktrees/${encodeURIComponent(removing.id)}${lost ? '?force=true' : ''}`, undefined, 'DELETE');
      setRemoving(null); await load();
    } catch (caught) { expiredOr(caught, () => setRemovingError(failureMessage(caught, 'Unable to remove the worktree.'))); }
    finally { setBusy(''); }
  }

  if (!worktrees) return error ? <Notice tone="error">{error}</Notice> : <p role="status" className="muted">Loading your worktrees…</p>;
  if (!worktrees.length) return <p className="muted">You have no worktrees in this organization yet.</p>;
  const worktree = worktrees.find(entry => entry.id === selected) ?? worktrees[0]!;
  const environment = environments?.find(entry => entry.id === worktree.id);
  const running = !!environment?.services.some(service => service.running);
  const rows = (path: string, depth: number): React.ReactNode => (children[path] ?? []).map(entry => <li key={entry.path}>
    <button type="button" className={`file-row${entry.sensitive ? ' is-sensitive' : ''}`} style={{ paddingLeft: 8 + depth * 14 }}
      aria-expanded={entry.type === 'dir' ? expanded.has(entry.path) : undefined}
      title={entry.sensitive ? 'This file may hold credentials' : undefined}
      onClick={() => entry.type === 'dir' ? void toggle(entry) : entry.type === 'file' ? onOpen({ worktreeId: worktree.id, label: `${worktree.repository} · ${worktree.branch}`, path: entry.path }) : undefined}>
      {entry.type === 'dir' ? (expanded.has(entry.path) ? <FolderOpen size={14} aria-hidden="true" /> : <Folder size={14} aria-hidden="true" />) : <FileIcon size={14} aria-hidden="true" />}
      <span className="file-name">{entry.name}</span>
      {entry.status && <span className={`file-status is-${entry.status}`} title={statusName[entry.status]}>{statusMark[entry.status]}</span>}
    </button>
    {entry.type === 'dir' && expanded.has(entry.path) && <ul>{rows(entry.path, depth + 1)}
      {busy === entry.path && <li className="muted file-loading">Loading…</li>}
      {truncated[entry.path] && <li className="muted file-loading">Showing the first 2,000 entries.</li>}</ul>}
  </li>);

  return <div className="files-panel">
    <div className="files-toolbar">
      <div className="files-select">
        <Select id="chat-worktree-select" ariaLabel="Worktree" compact value={worktree.id} onChange={setSelected}
          options={worktrees.map(entry => ({ value: entry.id, label: `${entry.repository} · ${entry.branch}${entry.changes?.uncommitted ? ' · uncommitted' : ''}${entry.changes?.unpushed ? ' · not pushed' : ''}` }))} />
      </div>
      <button type="button" className="ghost icon-button" aria-label="Refresh files" disabled={!!busy} onClick={() => { setChildren({}); setExpanded(new Set([''])); void folder(worktree.id, ''); }}><RefreshCw size={14} aria-hidden="true" /></button>
    </div>
    {error && <Notice tone="error">{error}</Notice>}
    <div className="files-manage">
      <button type="button" className="ghost files-manage-toggle" aria-expanded={managing} onClick={() => setManaging(value => !value)}>Manage worktree</button>
      {managing && <div className="form-actions">
        {running && <Button disabled={!!busy} onClick={() => void down(false)}>Stop environment</Button>}
        {environment && <Button variant="ghost" disabled={!!busy} onClick={() => void down(true)}>Remove environment</Button>}
        <Button variant="ghost" disabled={!!busy} onClick={() => { setRemovingError(''); setRemoving(worktree); }}>Remove worktree</Button>
      </div>}
    </div>
    <ul className="file-tree" aria-label={`Files in ${worktree.repository} · ${worktree.branch}`}>
      {children[''] ? rows('', 0) : <li className="muted file-loading">Loading files…</li>}
      {truncated[''] && <li className="muted file-loading">Showing the first 2,000 entries.</li>}
    </ul>
    {removing && <Confirm title="Remove this worktree?" action="Remove worktree" pending={busy === 'remove'} error={removingError} onClose={() => setRemoving(null)} onConfirm={() => void remove()}>
      <p>{removing.repository} on <code>{removing.branch}</code>. Its folder and its environment go; the branch stays on GitHub if it was pushed.</p>
      {!!removing.changes && (removing.changes.uncommitted || removing.changes.unpushed) && <Notice tone="warning">Its {removing.changes.uncommitted ? 'uncommitted changes' : ''}{removing.changes.uncommitted && removing.changes.unpushed ? ' and ' : ''}{removing.changes.unpushed ? 'commits not pushed' : ''} will be lost.</Notice>}
    </Confirm>}
  </div>;
}

/** Full-height read-only viewer. It replaces the conversation and returns to it with one action. */
export function FileViewer({ worktreeId, label, path, onBack, onSessionExpired }: {
  worktreeId: string; label: string; path: string; onBack: () => void; onSessionExpired: () => void;
}) {
  const [file, setFile] = useState<FilePreview | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    setFile(null); setError('');
    void (async () => {
      try {
        const result = await json<FilePreview>(`/api/worktrees/${encodeURIComponent(worktreeId)}/file?path=${encodeURIComponent(path)}`);
        if (alive) setFile(result);
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
        else if (alive) setError(failureMessage(caught, 'Unable to read that file.'));
      }
    })();
    return () => { alive = false; };
  }, [worktreeId, path, onSessionExpired]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') onBack(); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [onBack]);
  const text = file && file.kind !== 'image' ? file.text : '';
  const lines = text.split('\n');
  const highlighted = useMemo(() => text ? highlightedLines(path, text) : [], [path, text]);
  return <section className="file-viewer" aria-label={`Viewing ${path}`}>
    <header className="file-viewer-header">
      <button type="button" className="ghost" onClick={onBack}><ChevronRight size={14} className="file-back-icon" aria-hidden="true" />Back to chat</button>
      <div className="file-crumb"><span>{label}</span><code>{path}</code></div>
      {file && <span className="muted">{file.kind === 'image' ? `${file.mime} · ` : `${Math.max(lines.length - (text.endsWith('\n') ? 1 : 0), 0)} lines · `}{file.size.toLocaleString()} bytes</span>}
    </header>
    {file?.sensitive && <Notice tone="warning">This file may hold credentials. It is shown only to you and stays read-only.</Notice>}
    {error ? <Notice tone="error">{error}</Notice> : !file ? <p role="status" className="muted">Loading file…</p>
      : file.kind === 'image' ? <div className="file-image-preview"><img src={file.dataUrl} alt={path} /></div>
      : <pre className="file-content" tabIndex={0}>{lines.map((line, index) => <div className="file-line" key={index}>
        <span className="file-line-number" aria-hidden="true">{index + 1}</span><span className="file-line-text" dangerouslySetInnerHTML={{ __html: highlighted[index] ?? '' }} /></div>)}</pre>}
  </section>;
}
