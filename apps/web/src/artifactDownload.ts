import { request } from './api';

/** Saves what an API path serves as a file the person keeps. */
export async function downloadFile(path: string, name: string, signal: AbortSignal) {
  const response = await request(path, undefined, signal);
  const blob = await response.blob();
  if (signal.aborted) return;
  // The server names what it sends (a Google Doc comes as .docx); fall back to the name the person sees.
  const sent = /filename\*=UTF-8''([^;]+)/i.exec(response.headers.get('Content-Disposition') ?? '')?.[1];
  try { name = sent ? decodeURIComponent(sent) : name; } catch { /* Keep the name as shown. */ }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  try {
    anchor.href = url;
    anchor.download = name.replace(/[\\/\u0000-\u001f\u007f]/g, '_') || 'artifact';
    anchor.rel = 'noopener'; document.body.append(anchor); anchor.click();
  } finally { anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 0); }
}

export const downloadArtifact = (id: string, name: string, signal: AbortSignal) => downloadFile(`/api/artifacts/${encodeURIComponent(id)}/download`, name, signal);
