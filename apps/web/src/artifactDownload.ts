import { request } from './api';

export async function downloadArtifact(id: string, name: string, signal: AbortSignal) {
  const response = await request(`/api/artifacts/${encodeURIComponent(id)}/download`, undefined, signal);
  const blob = await response.blob();
  if (signal.aborted) return;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  try {
    anchor.href = url;
    anchor.download = name.replace(/[\\/\u0000-\u001f\u007f]/g, '_') || 'artifact';
    anchor.rel = 'noopener'; document.body.append(anchor); anchor.click();
  } finally { anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 0); }
}
