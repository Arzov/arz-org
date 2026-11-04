import { useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import type { ChatAttachment } from '../../../packages/domain/src/chat';
import { activeOrganizationId, ApiError, request } from './api';
import { safeAttachmentImage } from './useChatAttachments';

function MessageAttachment({ attachment, onSessionExpired }: { attachment: ChatAttachment; onSessionExpired: () => void }) {
  const organization = activeOrganizationId();
  const [preview, setPreview] = useState<{ organization: string | null; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const lifetime = useRef<AbortController | null>(null);
  const expired = useRef(onSessionExpired); expired.current = onSessionExpired;
  useEffect(() => {
    const controller = new AbortController(); lifetime.current = controller;
    setPreview(null); setError(null); setDownloading(false);
    const current = () => !controller.signal.aborted && activeOrganizationId() === organization;
    if (attachment.previewKind === 'image') {
      void request(`/api/chat/attachments/${encodeURIComponent(attachment.id)}/preview`, undefined, controller.signal)
        .then(response => response.json())
        .then((data: { kind?: string; dataUrl?: unknown }) => {
          if (current() && data.kind === 'image' && safeAttachmentImage(data.dataUrl)) setPreview({ organization, url: data.dataUrl });
        }).catch((cause: unknown) => {
          if (!current()) return;
          if (cause instanceof ApiError && cause.status === 401) expired.current();
          setError('Preview unavailable. You can still try downloading the file.');
        });
    }
    return () => controller.abort();
  }, [attachment.id, attachment.previewKind, organization]);

  async function download() {
    const controller = lifetime.current;
    if (!controller || controller.signal.aborted || downloading || activeOrganizationId() !== organization) return;
    setDownloading(true); setError(null);
    const current = () => !controller!.signal.aborted && activeOrganizationId() === organization;
    try {
      const response = await request(`/api/chat/attachments/${encodeURIComponent(attachment.id)}/download`, undefined, controller.signal);
      const blob = await response.blob();
      if (!current()) return;
      // Blob downloads never navigate to or embed active HTML/SVG content.
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = attachment.name; anchor.rel = 'noopener';
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (cause) {
      if (!current()) return;
      if (cause instanceof ApiError && cause.status === 401) expired.current();
      setError('Could not download attachment. Please try again.');
    } finally { if (current()) setDownloading(false); }
  }
  return <li className="attachment-card message-attachment">
    {preview && preview.organization === organization && <img className="attachment-thumbnail" src={preview.url} alt={attachment.name} />}
    {(!preview || preview.organization !== organization) && <FileText size={24} className="attachment-file-icon" aria-hidden="true" />}
    <span className="attachment-name">{attachment.name}</span>
    <span className="attachment-size">{Math.ceil(attachment.size / 1024)} KB</span>
    <button type="button" className="attachment-download" aria-label={`Download ${attachment.name}`} disabled={downloading} onClick={() => void download()}>{downloading ? 'Downloading…' : 'Download'}</button>
    {error && <span className="error attachment-error" role="alert">{error}</span>}
  </li>;
}

/** Metadata belongs to the surrounding message; content is always read through the authenticated chat endpoint. */
export function MessageAttachments({ attachments, onSessionExpired }: { attachments: ChatAttachment[]; onSessionExpired: () => void }) {
  if (!attachments.length) return null;
  return <ul className="message-attachments" aria-label="Message attachments">{attachments.map(attachment => <MessageAttachment key={attachment.id} attachment={attachment} onSessionExpired={onSessionExpired} />)}</ul>;
}
