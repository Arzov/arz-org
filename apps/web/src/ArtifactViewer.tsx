import React, { useEffect, useRef, useState } from 'react';
import { activeOrganizationId, ApiError, request } from './api';
import { Download, History, X } from 'lucide-react';
import { FilePreviewBody, isHtmlPath, PreviewBar, type FilePreview } from './FilePreviewBody';
import { Menu, type MenuAction } from './ui/Menu';
import { downloadArtifact } from './artifactDownload';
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

export function ArtifactViewer({ artifactId, name, onBack, onSessionExpired }: {
  artifactId: string; name: string; onBack: () => void; onSessionExpired: () => void;
}) {
  const path = `/api/artifacts/${encodeURIComponent(artifactId)}`;
  const [versions, setVersions] = useState<Version[]>([]);
  const [reload, setReload] = useState(0);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    let live = true;
    void request(`${path}/versions`).then(async response => { const data = await response.json() as { versions?: Version[] }; if (live) setVersions(data.versions ?? []); })
      .catch(reason => { if (reason instanceof ApiError && reason.status === 401) onSessionExpired(); });
    return () => { live = false; };
  }, [path, reload, onSessionExpired]);
  async function restore(version: Version) {
    if (!window.confirm(`Restore the version from ${new Date(version.savedAt).toLocaleString()}? The current content becomes the newest previous version.`)) return;
    try { await request(`${path}/versions/${version.n}/restore`, {}); setProblem(''); setReload(count => count + 1); }
    catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onSessionExpired();
      else setProblem(reason instanceof ApiError ? reason.detail ?? reason.message : 'Unable to restore that version.');
    }
  }
  const actions: MenuAction[] = versions.map(version => ({ label: `Restore version from ${new Date(version.savedAt).toLocaleString()}`, icon: History, onSelect: () => void restore(version) }));
  return <>
    {problem && <p role="alert" className="artifact-error">{problem}</p>}
    <FilePane key={reload} name={name} label="artifact" previewPath={`${path}/preview`} renderPath={`${path}/render`} save={signal => downloadArtifact(artifactId, name, signal)} actions={actions} onBack={onBack} onSessionExpired={onSessionExpired} />
  </>;
}
