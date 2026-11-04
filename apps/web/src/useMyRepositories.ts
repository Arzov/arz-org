import { useEffect, useState } from 'react';
import { ApiError, request } from './api';

export interface MyRepository { fullName: string; defaultBranch?: string; private?: boolean }

/**
 * The repositories the person reaches with their own GitHub login. GitHub's own reason (for example "connect GitHub")
 * is shown as is; the list stays empty rather than guessing.
 */
export function useMyRepositories(onSessionExpired: () => void) {
  const [repositories, setRepositories] = useState<MyRepository[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await (await request('/api/repositories')).json() as { repositories?: MyRepository[] };
        if (alive) setRepositories(data.repositories ?? []);
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 401) { onSessionExpired(); return; }
        if (!alive) return;
        setRepositories([]);
        setError(caught instanceof ApiError && caught.detail ? caught.detail : 'Unable to list your GitHub repositories.');
      }
    })();
    return () => { alive = false; };
  }, [onSessionExpired]);
  return { repositories, error };
}
