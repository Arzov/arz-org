import { useCallback, useState } from 'react';
import { HARNESSES, type Harness, type RuntimeUsage } from '../../../packages/domain/src/runtimes';
import { ApiError, failureMessage, request } from './api';

const read = async (query = '') => {
  const data = await (await request(`/api/runtime/usage${query}`)).json() as { usage?: unknown };
  return Array.isArray(data.usage) ? data.usage as RuntimeUsage[] : [];
};
/** One provider's fresh reading replaces its old one; providers keep a fixed order. */
const merge = (current: RuntimeUsage[] | null, fresh: RuntimeUsage[]) => HARNESSES.flatMap(harness =>
  fresh.find(entry => entry.harness === harness) ?? current?.find(entry => entry.harness === harness) ?? []);

/**
 * The person's provider usage. `load` shows the last reading at once; `refresh` asks every provider, or one selected
 * provider, for a new reading in parallel, and each provider appears as soon as it arrives.
 */
export function useProviderUsage(onSessionExpired: () => void) {
  const [usage, setUsage] = useState<RuntimeUsage[] | null>(null);
  const [updating, setUpdating] = useState<Harness[]>([]);
  const [error, setError] = useState('');
  const fail = useCallback((caught: unknown) => {
    if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
    else setError(failureMessage(caught, 'Unable to read provider usage.'));
  }, [onSessionExpired]);

  const load = useCallback(async () => {
    try { const known = await read(); setUsage(current => merge(current, known)); } catch (caught) { fail(caught); }
  }, [fail]);
  const refresh = useCallback(async (only?: Harness) => {
    setError('');
    const targets = only ? [only] : HARNESSES;
    setUpdating(current => [...new Set([...current, ...targets])]);
    await Promise.all(targets.map(async harness => {
      try {
        const fresh = (await read(`?harness=${harness}&refresh=true`)).filter(entry => entry.harness === harness);
        setUsage(current => merge(current, fresh));
      } catch (caught) { fail(caught); }
      finally { setUpdating(current => current.filter(entry => entry !== harness)); }
    }));
  }, [fail]);
  return { usage, updating, error, load, refresh };
}
