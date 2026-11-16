import React, { useEffect, useRef, useState } from 'react';
import { activeOrganizationId, ApiError, request } from './api';
import { Download, History, Undo2, X } from 'lucide-react';
import { FilePreviewBody, isHtmlPath, PreviewBar, type FilePreview } from './FilePreviewBody';
import { Menu, type MenuAction } from './ui/Menu';
import { Select } from './ui/Select';
import { downloadArtifact, downloadFile } from './artifactDownload';
import { useEscapeClose } from './ui/useEscapeClose';

/** One file in the preview panel: where its preview and rendered page come from, how it is saved, and what else can be done with it. */
export function FilePane({ name, previewPath, renderPath, save: saveFile, actions = [], label = 'file', onBack, onSessionExpired }: {
  name: string; previewPath: string; renderPath: string; save: (signal: AbortSignal) => Promise<void>; actions?: MenuAction[]; label?: string; onBack: () => void; onSessionExpired: () => void;
}) {
  const [file, setFile] = useState<FilePreview | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const callbacks = useRef({ onSessionExpired }); callbacks.current = { onSessionExpired };
  const download = useRef<AbortController | null>(null);
  const organization = activeOrganizationId();
  function report(reason: unknown) {
    if (reason instanceof ApiError && reason.status === 401) callbacks.current.onSessionExpired();
    setError(reason instanceof ApiError ? reason.detail ?? reason.message : reason instanceof Error ? reason.message : `Unable to preview ${label}.`);
  }
  useEffect(() => {
    const controller = new AbortController();
    setFile(null); setError(''); setPending(false);
    void (async () => {
      try {
        const response = await request(previewPath, undefined, controller.signal);
        const data = await response.json() as FilePreview;
        if (!controller.signal.aborted && organization === activeOrganizationId()) setFile(data);
      } catch (reason) {
        if (controller.signal.aborted || organization !== activeOrganizationId()) return;
        // The code viewer caps what it highlights, but a rendered HTML page does not need the source.
        if (isHtmlPath(name) && reason instanceof ApiError && reason.status === 409 && /larger than/i.test(reason.detail ?? reason.message))
          setFile({ kind: 'text', path: name, size: 0, text: '', sensitive: false, omitted: reason.detail ?? reason.message });
        else report(reason);
      }
    })();
    return () => { controller.abort(); download.current?.abort(); download.current = null; };
  }, [previewPath, organization, name]);
  const panel = useRef<HTMLElement>(null);
  useEscapeClose(panel, onBack);
  async function save() {
    if (download.current) return;
    const controller = new AbortController(); download.current = controller; setPending(true);
    try { await saveFile(controller.signal); }
    catch (reason) { if (!controller.signal.aborted && organization === activeOrganizationId()) report(reason); }
    finally { if (download.current === controller) { download.current = null; setPending(false); } }
  }
  const leading = <>
    <button type="button" className="ghost icon-button" aria-label="Close preview" onClick={onBack}><X size={16} aria-hidden="true" /></button>
    <div className="file-crumb"><code title={name}>{name}</code>{file && !(file.kind !== 'image' && file.omitted) && <span className="muted">{file.size.toLocaleString()} bytes</span>}</div>
  </>;
  // Download is occasional: it lives in the overflow menu, next to nothing else to distract from Preview, Code and Open.
  const more = <Menu label="More actions" disabled={pending} actions={[{ label: 'Download', icon: Download, onSelect: () => void save() }, ...actions]} />;
  return <section ref={panel} className="file-viewer artifact-viewer" aria-label={`Viewing ${name}`}>
    {file ? null : <PreviewBar leading={leading}>{more}</PreviewBar>}
    {file?.sensitive && <p className="form-note">This file may hold credentials. It is shown only to you and stays read-only.</p>}
    {error && <p role="alert" className="artifact-error">{error}</p>}
    {file ? <FilePreviewBody file={file} leading={leading} trailing={more} renderSrc={`${renderPath}?${new URLSearchParams({ ...(organization ? { org: organization } : {}), scripts: '1' })}`} /> : !error && <p role="status" className="muted">Loading {label}…</p>}
  </section>;
}

interface Version { n: number; size: number; savedAt: string }

const when = (version: Version) => new Date(version.savedAt).toLocaleString();

/**
 * An artifact in the preview panel. Its earlier versions open from the overflow menu in the same viewer, so the person can review
 * what a change replaced before going back to the current content or restoring that version.
 */
export function ArtifactViewer({ artifactId, name, onBack, onSessionExpired }: {
  artifactId: string; name: string; onBack: () => void; onSessionExpired: () => void;
}) {
  const path = `/api/artifacts/${encodeURIComponent(artifactId)}`;
  const [versions, setVersions] = useState<Version[]>([]);
  const [viewing, setViewing] = useState<Version | null>(null);
  const [reload, setReload] = useState(0);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    let live = true;
    void request(`${path}/versions`).then(async response => { const data = await response.json() as { versions?: Version[] }; if (live) setVersions(data.versions ?? []); })
      .catch(reason => { if (reason instanceof ApiError && reason.status === 401) onSessionExpired(); });
    return () => { live = false; };
  }, [path, reload, onSessionExpired]);
  async function restore(version: Version) {
    if (!window.confirm(`Restore the version from ${when(version)}? The current content becomes the newest previous version.`)) return;
    try { await request(`${path}/versions/${version.n}/restore`, {}); setProblem(''); setViewing(null); setReload(count => count + 1); }
    catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onSessionExpired();
      else setProblem(reason instanceof ApiError ? reason.detail ?? reason.message : 'Unable to restore that version.');
    }
  }
  const source = viewing ? `${path}/versions/${viewing.n}` : path;
  const actions: MenuAction[] = [
    ...(viewing ? [{ label: 'Back to current version', icon: Undo2, onSelect: () => setViewing(null) }, { label: 'Restore this version', icon: History, onSelect: () => void restore(viewing) }] : []),
    ...versions.filter(version => version.n !== viewing?.n).map(version => ({ label: `View version from ${when(version)}`, icon: History, onSelect: () => { setProblem(''); setViewing(version); } })),
  ];
  return <>
    {problem && <p role="alert" className="artifact-error">{problem}</p>}
    {versions.length > 0 && <div className="artifact-version-bar">
      <Select id={`artifact-version-${artifactId}`} compact icon={History} ariaLabel="Version" value={String(viewing?.n ?? 0)}
        onChange={value => { setProblem(''); setViewing(versions.find(version => String(version.n) === value) ?? null); }}
        options={[{ value: '0', label: 'Current version' }, ...versions.map(version => ({ value: String(version.n), label: `Version from ${when(version)}` }))]} />
      {viewing && <>
        <span role="status" className="muted">Viewing a previous version</span>
        <button type="button" className="ghost" onClick={() => void restore(viewing)}>Restore this version</button>
      </>}
    </div>}
    <FilePane key={`${reload}:${viewing?.n ?? 0}`} name={name} label={viewing ? 'version' : 'artifact'} previewPath={`${source}/preview`} renderPath={`${source}/render`}
      save={signal => viewing ? downloadFile(`${source}/download`, name, signal) : downloadArtifact(artifactId, name, signal)} actions={actions} onBack={onBack} onSessionExpired={onSessionExpired} />
  </>;
}
