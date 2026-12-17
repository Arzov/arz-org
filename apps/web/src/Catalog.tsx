import { useEffect, useState } from 'react';
import { ApiError, failureMessage, request } from './api';
import type { CustomBranchModel } from '../../../packages/domain/src/branch-model';

export interface Repository { id: string; github: string; purpose: string; branchModel?: CustomBranchModel }
/** `acronym` is the task prefix; the `ORG` system project is reserved for organization and app changes. */
export interface Project { key: string; name: string; acronym?: string; description?: string; system?: boolean; repositories?: Repository[] }
/** `profiles` limits the runtimes an agent runs on; every runtime when absent. */
export interface Agent { key: string; name: string; description?: string; reportsTo?: string | null; skills?: string[]; version?: number; profiles?: string[]; avatar?: string }
export type SkillScope = 'builtin' | 'organization' | 'personal';
/** `key` equals `name`; personal skills are only ever the signed-in person's own. */
export interface Skill { id: string; key: string; name: string; description?: string; scope: SkillScope; ownerId?: string; version?: number; publishedTo?: string; pendingTask?: string }
export interface CatalogData {
  organization: { id?: string; key: string; name: string };
  revision: string;
  projects: Project[];
  agents: Agent[];
  skills: Skill[];
  /** The organization's task label vocabulary; only admins change it. */
  labels?: string[];
  /** The organization's people: who can be responsible for a task. */
  members?: { id: string; name: string }[];
}

/** Everything the organization defines. `retry` reloads it, also after a successful change. */
export function useCatalog(onSessionExpired: () => void) {
  const [data, setData] = useState<CatalogData | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    void request('/api/catalog', undefined, controller.signal).then(async response => {
      const catalog = await response.json() as CatalogData;
      if (!catalog.organization || !Array.isArray(catalog.projects) || !Array.isArray(catalog.agents) || !Array.isArray(catalog.skills) || typeof catalog.revision !== 'string') throw new Error('Invalid catalog response');
      if (!controller.signal.aborted) setData(catalog);
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setError(failureMessage(error, 'Unable to load the organization catalog. Check your connection and access, then try again.'));
    });
    return () => controller.abort();
  }, [attempt, onSessionExpired]);

  return { data, error, retry: () => setAttempt(value => value + 1) };
}
