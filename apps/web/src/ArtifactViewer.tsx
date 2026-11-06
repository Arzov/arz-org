import React, { useEffect, useRef, useState } from 'react';
import { activeOrganizationId, ApiError, request } from './api';
import { FilePreviewBody, isHtmlPath, type FilePreview } from './FilePreviewBody';
import { downloadArtifact } from './artifactDownload';

export function ArtifactViewer({ artifactId, name, onBack, onSessionExpired }: {
  artifactId: string; name: string; onBack: () => void; onSessionExpired: () => void;
}) {
  const [file, setFile] = useState<FilePreview | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const callbacks = useRef({ onSessionExpired }); callbacks.current = { onSessionExpired };
  const download = useRef<AbortController | null>(null);
  const organization = activeOrganizationId();
  function report(reason: unknown) {
    if (reason instanceof ApiError && reason.status === 401) callbacks.current.onSessionExpired();
    setError(reason instanceof ApiError ? reason.detail ?? reason.message : reason instanceof Error ? reason.message : 'Unable to preview artifact.');
  }
  useEffect(() => {
    const controller = new AbortController();
    setFile(null); setError(''); setPending(false);
    void (async () => {
      try {
        const response = await request(`/api/artifacts/${encodeURIComponent(artifactId)}/preview`, undefined, controller.signal);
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
  }, [artifactId, organization, name]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') onBack(); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [onBack]);
  async function save() {
    if (download.current) return;
    const controller = new AbortController(); download.current = controller; setPending(true);
    try { await downloadArtifact(artifactId, name, controller.signal); }
    catch (reason) { if (!controller.signal.aborted && organization === activeOrganizationId()) report(reason); }
    finally { if (download.current === controller) { download.current = null; setPending(false); } }
  }
  return <section className="file-viewer artifact-viewer" aria-label={`Viewing ${name}`}>
    <header className="file-viewer-header"><button type="button" className="ghost" onClick={onBack}>Back to chat</button>
      <div className="file-crumb"><span>Artifact</span><code>{name}</code></div>
      {file && !(file.kind !== 'image' && file.omitted) && <span className="muted">{file.size.toLocaleString()} bytes</span>}
      <button type="button" className="artifact-action" disabled={pending} onClick={() => void save()}>Download</button>
    </header>
    {file?.sensitive && <p className="form-note">This file may hold credentials. It is shown only to you and stays read-only.</p>}
    {error && <p role="alert" className="artifact-error">{error}</p>}
    {file ? <FilePreviewBody file={file} renderSrc={scripts => `/api/artifacts/${encodeURIComponent(artifactId)}/render?${new URLSearchParams({ ...(organization ? { org: organization } : {}), ...(scripts ? { scripts: '1' } : {}) })}`} /> : !error && <p role="status" className="muted">Loading artifact…</p>}
  </section>;
}
