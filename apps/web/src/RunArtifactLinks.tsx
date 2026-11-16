import { FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiError, request } from './api';

interface Created { id: string; name: string; originSessionId?: string | null; runId: string | null }

/**
 * Every file a turn saved as an artifact gets its link here, whether or not the agent mentioned it in its message.
 * Artifacts already linked in the answer are left out so nothing shows twice.
 */
export function RunArtifactLinks({ sessionId, runIds, answer, ready, onArtifact, onSessionExpired }: {
  sessionId: string; runIds: string[]; answer: string; ready: boolean; onArtifact?: (id: string) => void; onSessionExpired: () => void;
}) {
  const [created, setCreated] = useState<Created[]>([]);
  const key = runIds.join(',');
  useEffect(() => {
    if (!ready || !key) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const data = await (await request('/api/artifacts?all=true', undefined, controller.signal)).json() as { artifacts?: Created[] };
        if (controller.signal.aborted) return;
        const runs = new Set(key.split(','));
        setCreated((data.artifacts ?? []).filter(item => item.originSessionId === sessionId && item.runId && runs.has(item.runId)));
      } catch (caught) { if (caught instanceof ApiError && caught.status === 401) onSessionExpired(); }
    })();
    return () => controller.abort();
  }, [ready, key, sessionId, onSessionExpired]);
  const unlinked = created.filter(item => !answer.includes(`#artifact=${item.id}`));
  if (!unlinked.length) return null;
  return <p className="turn-artifacts" aria-label="Files created in this turn"><span className="muted">Files:</span>
    {unlinked.map(item => <a key={item.id} href={`#artifact=${item.id}`} onClick={event => { if (onArtifact) { event.preventDefault(); onArtifact(item.id); } }}><FileText size={13} aria-hidden="true" /> {item.name}</a>)}
  </p>;
}
