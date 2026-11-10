import { ChevronRight, File as FileIcon, Files, Folder, Plus, RefreshCw, Search, Trash2, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, failureMessage, request } from './api';
import { downloadFile } from './artifactDownload';
import { FilePane } from './ArtifactViewer';
import { Notice } from './ui/Notice';
import { Menu } from './ui/Menu';
import { SearchSelect } from './ui/SearchSelect';

export interface DriveFile {
  id: string; name: string; mimeType: string; kind: 'folder' | 'file'; size: number | null; modifiedTime: string | null; webViewLink: string | null; driveId: string | null; google: boolean;
  can: { rename: boolean; trash: boolean; download: boolean; addChildren: boolean };
}
interface Place { id: string; name: string }
const base = '/api/google-drive';
const fileBase = (id: string) => `${base}/files/${encodeURIComponent(id)}`;
const json = async <T,>(path: string, body?: object, method?: 'PATCH') => (await request(path, body, undefined, method)).json() as Promise<T>;
const size = (bytes: number | null) => bytes === null ? '' : bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const when = (iso: string | null) => iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';

async function toBase64(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}

/**
 * The person's own Drive and the shared drives they belong to, beside the conversation. Everything runs with their Google account,
 * so Google decides what they can see and change; this only shows it. Opening a file shows it in the preview panel.
 */
export function DriveFiles({ onOpen, onSessionExpired, active = true }: { onOpen: (file: DriveFile) => void; onSessionExpired: () => void; active?: boolean }) {
  const [state, setState] = useState<'loading' | 'unconfigured' | 'disconnected' | 'ready'>('loading');
  const [drives, setDrives] = useState<Place[]>([]);
  // `root` is My Drive, `shared` what others shared with the person, `drive:<id>` a shared drive.
  const [location, setLocation] = useState('root');
  const [path, setPath] = useState<Place[]>([]);
  const [files, setFiles] = useState<DriveFile[] | null>(null);
  const [more, setMore] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [confirming, setConfirming] = useState('');
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const latest = useRef(0);

  const fail = useCallback((caught: unknown, fallback: string) => {
    if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
    else setError(caught instanceof ApiError && caught.detail ? caught.detail : failureMessage(caught, fallback));
  }, [onSessionExpired]);

  const driveId = location.startsWith('drive:') ? location.slice(6) : undefined;
  const parent = path.at(-1)?.id ?? (driveId ?? location);
  const list = useCallback(async (next?: { pageToken?: string }) => {
    const ticket = ++latest.current;
    setError('');
    const query = new URLSearchParams({ ...searching ? { search: searching } : { parent }, ...driveId && !searching ? { driveId } : {}, ...next?.pageToken ? { pageToken: next.pageToken } : {} });
    try {
      const result = await json<{ files: DriveFile[]; nextPageToken: string | null }>(`${base}/files?${query}`);
      if (ticket !== latest.current) return;
      setFiles(current => next?.pageToken ? [...current ?? [], ...result.files] : result.files);
      setMore(result.nextPageToken);
    } catch (caught) { if (ticket === latest.current) { if (!next?.pageToken) setFiles([]); fail(caught, 'Unable to read Google Drive.'); } }
  }, [parent, driveId, searching, fail]);

  /** Whether Drive is set up and connected for this person, and the shared drives they belong to. */
  const prepare = useCallback(async () => {
    try {
      const status = await json<{ configured: boolean; connected: boolean }>('/api/connections/google-drive');
      if (!status.configured) { setState('unconfigured'); return; }
      if (!status.connected) { setState('disconnected'); return; }
      setState('ready');
      json<{ drives: Place[] }>(`${base}/drives`).then(result => setDrives(result.drives)).catch(() => setDrives([]));
    } catch (caught) { if (caught instanceof ApiError && caught.status === 401) onSessionExpired(); else { setState('disconnected'); } }
  }, [onSessionExpired]);
  // Nothing is read until the person first looks at this panel, and again each time they come back to it.
  const started = useRef(false);
  const wasActive = useRef(false);
  useEffect(() => {
    const returned = active && !wasActive.current;
    wasActive.current = active;
    if (active && !started.current) { started.current = true; void prepare(); }
    else if (returned) { void prepare(); if (state === 'ready') void list(); }
  }, [active, prepare, list, state]);
  useEffect(() => { if (state === 'ready') { setFiles(null); void list(); } }, [state, parent, driveId, searching]); // eslint-disable-line react-hooks/exhaustive-deps

  function go(next: string) { setLocation(next); setPath([]); setSearch(''); setSearching(''); setRenaming(null); setConfirming(''); setNewFolder(null); setNote(''); }
  const place = location === 'root' ? 'My Drive' : location === 'shared' ? 'Shared with me' : drives.find(entry => `drive:${entry.id}` === location)?.name ?? 'Shared drive';
  const canAdd = !searching && !(location === 'shared' && !path.length);

  async function act(name: string, work: () => Promise<void>, failure: string) {
    setBusy(name); setError(''); setNote('');
    try { await work(); } catch (caught) { fail(caught, failure); } finally { setBusy(''); }
  }
  const submitFolder = (event: FormEvent) => { event.preventDefault(); const name = (newFolder ?? '').trim(); if (!name) return;
    void act('folder', async () => { await json(`${base}/folders`, { parent, name }); setNewFolder(null); await list(); }, 'Unable to create the folder.'); };
  const submitRename = (event: FormEvent) => { event.preventDefault(); if (!renaming || !renaming.name.trim()) return;
    void act('rename', async () => { await json(fileBase(renaming.id), { name: renaming.name.trim() }, 'PATCH'); setRenaming(null); await list(); }, 'Unable to rename that.'); };
  const trash = (target: DriveFile) => act('trash', async () => { await json(`${fileBase(target.id)}/trash`, {}); setConfirming(''); setNote(`${target.name} is in the Google Drive trash.`); await list(); }, 'Unable to move that to the trash.');
  const importFile = (target: DriveFile) => act('import', async () => { const result = await json<{ artifact: { name: string } }>(`${fileBase(target.id)}/import`, {}); setNote(`Saved to Artifacts as ${result.artifact.name}.`); }, 'Unable to save that to Artifacts.');
  const download = (target: DriveFile) => act('download', () => downloadFile(`${fileBase(target.id)}/download`, target.name, new AbortController().signal), 'Unable to download that.');
  const upload = (selected: FileList | null) => { const chosen = selected ? Array.from(selected) : []; if (picker.current) picker.current.value = '';
    if (!chosen.length) return;
    void act('upload', async () => { for (const item of chosen) await json(`${base}/files`, { parent, name: item.name, base64: await toBase64(item), ...item.type ? { mimeType: item.type } : {} }); await list(); setNote(chosen.length === 1 ? `Uploaded ${chosen[0]!.name}.` : `Uploaded ${chosen.length} files.`); }, 'Unable to upload that.'); };

  if (state === 'loading') return <p role="status" className="muted">Loading Google Drive…</p>;
  if (state === 'unconfigured') return <p className="form-note">Google Drive is not set up for this organization yet. An administrator can add its Google OAuth client in <a href="#connectors">Connectors</a>.</p>;
  if (state === 'disconnected') return <p className="form-note">Connect your Google account in <a href="#connectors">Connectors</a> to see your drives and shared drives here.</p>;

  const row = (entry: DriveFile) => renaming?.id === entry.id
    ? <li key={entry.id}><form className="drive-inline" onSubmit={submitRename}><label className="sr-only" htmlFor="drive-rename">New name</label>
      <input id="drive-rename" autoFocus maxLength={255} value={renaming.name} onChange={event => setRenaming({ id: entry.id, name: event.target.value })} />
      <button type="submit" className="primary" disabled={busy === 'rename'}>Rename</button><button type="button" onClick={() => setRenaming(null)}>Cancel</button></form></li>
    : <li key={entry.id} className="drive-row">
      <button type="button" className="file-row" title={entry.name} onClick={() => entry.kind === 'folder' ? (setPath(current => [...current, { id: entry.id, name: entry.name }]), setSearch(''), setSearching('')) : onOpen(entry)}>
        {entry.kind === 'folder' ? <Folder size={14} aria-hidden="true" /> : <FileIcon size={14} aria-hidden="true" />}
        <span className="file-name">{entry.name}</span>
        <span className="drive-meta">{entry.kind === 'file' ? size(entry.size) : ''} {when(entry.modifiedTime)}</span>
      </button>
      <Menu label={`Actions for ${entry.name}`} actions={[
        ...entry.webViewLink ? [{ label: 'Open in Google Drive', onSelect: () => { window.open(entry.webViewLink!, '_blank', 'noopener,noreferrer'); } }] : [],
        ...entry.kind === 'file' ? [{ label: 'Download', onSelect: () => void download(entry) }, { label: 'Save to Artifacts', onSelect: () => void importFile(entry) }] : [],
        ...entry.can.rename ? [{ label: 'Rename', onSelect: () => setRenaming({ id: entry.id, name: entry.name }) }] : [],
        ...entry.can.trash ? [{ label: 'Move to trash', danger: true, onSelect: () => setConfirming(entry.id) }] : [],
      ]} />
      {confirming === entry.id && <div className="drive-confirm" role="alertdialog" aria-label={`Move ${entry.name} to the trash`}>
        <span>Move <strong>{entry.name}</strong> to the Google Drive trash? You can restore it from there.</span>
        <span className="button-group"><button type="button" onClick={() => setConfirming('')}>Cancel</button><button type="button" className="danger solid" disabled={busy === 'trash'} onClick={() => void trash(entry)}>Move to trash</button></span></div>}
    </li>;

  return <div className="drive-panel">
    <div className="files-toolbar"><div className="files-select">
      <SearchSelect id="drive-location" ariaLabel="Drive" searchLabel="Search drives" compact value={location} onChange={go}
        options={[{ value: 'root', label: 'My Drive' }, { value: 'shared', label: 'Shared with me' }, ...drives.map(entry => ({ value: `drive:${entry.id}`, label: entry.name, group: 'Shared drives' }))]} />
    </div>
      <button type="button" className="ghost icon-button" aria-label="Refresh Drive" disabled={!!busy} onClick={() => { void prepare(); void list(); }}><RefreshCw size={14} aria-hidden="true" /></button></div>
    <form className="drive-search" role="search" onSubmit={event => { event.preventDefault(); setSearching(search.trim()); }}>
      <Search size={13} aria-hidden="true" /><input aria-label="Search Google Drive" placeholder="Search Drive" value={search} onChange={event => setSearch(event.target.value)} />
      {searching && <button type="button" className="ghost icon-button" aria-label="Clear search" onClick={() => { setSearch(''); setSearching(''); }}><X size={13} aria-hidden="true" /></button>}
    </form>
    {searching ? <p className="form-note">Results for “{searching}” across everything you can reach.</p> : <nav className="drive-crumbs" aria-label="Folder path">
      <button type="button" className="link-button" onClick={() => setPath([])} aria-current={!path.length || undefined}>{place}</button>
      {path.map((folder, index) => <span key={folder.id}><ChevronRight size={12} aria-hidden="true" /><button type="button" className="link-button" aria-current={index === path.length - 1 || undefined} onClick={() => setPath(path.slice(0, index + 1))}>{folder.name}</button></span>)}
    </nav>}
    {canAdd && <div className="drive-actions">
      <button type="button" className="ghost" disabled={!!busy} onClick={() => setNewFolder(newFolder === null ? '' : null)}><Plus size={14} aria-hidden="true" /> New folder</button>
      <label className="artifact-upload"><Upload size={14} aria-hidden="true" /> Upload<input ref={picker} type="file" multiple className="sr-only" aria-label="Upload to Google Drive" disabled={!!busy} onChange={event => upload(event.currentTarget.files)} /></label>
    </div>}
    {newFolder !== null && <form className="drive-inline" onSubmit={submitFolder}><label className="sr-only" htmlFor="drive-folder-name">Folder name</label>
      <input id="drive-folder-name" autoFocus maxLength={255} placeholder="Folder name" value={newFolder} onChange={event => setNewFolder(event.target.value)} />
      <button type="submit" className="primary" disabled={busy === 'folder' || !newFolder.trim()}>Create</button><button type="button" onClick={() => setNewFolder(null)}>Cancel</button></form>}
    {note && <p className="notice" role="status">{note}</p>}
    {error && <Notice tone="error">{error}</Notice>}
    {files === null ? <p role="status" className="muted">Loading files…</p>
      : files.length ? <ul className="file-tree drive-list" aria-label={searching ? 'Search results' : `Files in ${path.at(-1)?.name ?? place}`}>{files.map(row)}</ul>
      : !error && <p className="muted">{searching ? 'Nothing matches that search.' : 'This folder is empty.'}</p>}
    {more && <button type="button" className="ghost" disabled={!!busy} onClick={() => void list({ pageToken: more })}>Load more</button>}
  </div>;
}

/** A Drive file in the preview panel: its preview or rendered page, download, and saving a copy to Artifacts. */
export function DriveViewer({ file, onBack, onSessionExpired }: { file: DriveFile; onBack: () => void; onSessionExpired: () => void }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const path = fileBase(file.id);
  const trash = () => { setBusy(true); setError(''); void json(`${path}/trash`, {}).then(onBack).catch(caught => { setConfirming(false); if (caught instanceof ApiError && caught.status === 401) onSessionExpired(); else setError(caught instanceof ApiError && caught.detail ? caught.detail : 'Unable to move that to the trash.'); }).finally(() => setBusy(false)); };
  return <>
    {confirming && <div className="drive-confirm" role="alertdialog" aria-label={`Move ${file.name} to the trash`}>
      <span>Move <strong>{file.name}</strong> to the Google Drive trash? You can restore it from there.</span>
      <span className="button-group"><button type="button" onClick={() => setConfirming(false)}>Cancel</button><button type="button" className="danger solid" disabled={busy} onClick={trash}>Move to trash</button></span></div>}
    {note && <p className="notice" role="status">{note}</p>}
    {error && <p className="artifact-error" role="alert">{error}</p>}
    <FilePane name={file.name} label="file" previewPath={`${path}/preview`} renderPath={`${path}/render`} onBack={onBack} onSessionExpired={onSessionExpired}
      save={signal => downloadFile(`${path}/download`, file.name, signal)}
      actions={[
        { label: 'Save to Artifacts', icon: Files, onSelect: () => { setNote(''); setError(''); void json<{ artifact: { name: string } }>(`${path}/import`, {}).then(result => setNote(`Saved to Artifacts as ${result.artifact.name}.`)).catch(caught => { if (caught instanceof ApiError && caught.status === 401) onSessionExpired(); else setError(caught instanceof ApiError && caught.detail ? caught.detail : 'Unable to save that to Artifacts.'); }); } },
        ...file.webViewLink ? [{ label: 'Open in Google Drive', onSelect: () => { window.open(file.webViewLink!, '_blank', 'noopener,noreferrer'); } }] : [],
        ...file.can.trash ? [{ label: 'Move to trash', icon: Trash2, danger: true, onSelect: () => setConfirming(true) }] : [],
      ]} />
  </>;
}
