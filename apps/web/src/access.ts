import { useCallback, useEffect, useState } from 'react';
import type { RepositoryAccess } from '../../../packages/runner/src/repository-access';
import { ApiError, request } from './api';

export type { RepositoryAccess };
/** How each access level reads next to a repository; an unknown answer shows nothing. */
export const ACCESS_LABELS: Partial<Record<RepositoryAccess, { label: string; tone: 'success' | 'neutral' | 'warning' }>> = {
  write: { label: 'You can push', tone: 'success' }, read: { label: 'Read only', tone: 'neutral' },
  none: { label: 'No access', tone: 'warning' }, disconnected: { label: 'Connect GitHub', tone: 'warning' },
};
export const reachable = (access: RepositoryAccess | undefined) => access === 'write' || access === 'read';

/** What the signed-in person may do in each registered repository, as GitHub tells them. Never blocks anything. */
export function useRepositoryAccess(onSessionExpired: () => void) {
  const [access, setAccess] = useState<Record<string, RepositoryAccess>>({});
  const [checking, setChecking] = useState(false);
  const load = useCallback(async (refresh = false) => {
    setChecking(true);
    try {
      const data = await (await request(`/api/projects/access${refresh ? '?refresh=true' : ''}`)).json() as { access?: Record<string, RepositoryAccess> };
      setAccess(data.access ?? {});
    } catch (failure) {
      // Without GitHub on this server the page simply shows no access information.
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired();
    } finally { setChecking(false); }
  }, [onSessionExpired]);
  useEffect(() => { void load(); }, [load]);
  return { access, checking, refresh: () => void load(true) };
}
