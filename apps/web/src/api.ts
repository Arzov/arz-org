/** `detail` is the server's own explanation, when it sent one (for example a missing GitHub permission). */
export class ApiError extends Error {
  constructor(public readonly status: number, public readonly detail?: string, public readonly mfaRequired = false) {
    super(`Request failed (${status})`);
  }
}

const organizationStorageKey = 'zorg-organization';
/** In-memory copy for browsers whose storage is unavailable. */
let organizationMemory: string | null = null;

/** The organization every request is scoped to, persisted across reloads. */
export function activeOrganizationId(): string | null {
  try { return localStorage.getItem(organizationStorageKey); }
  catch { return organizationMemory; }
}

export function setActiveOrganization(id: string | null) {
  organizationMemory = id;
  try {
    if (id) localStorage.setItem(organizationStorageKey, id);
    else localStorage.removeItem(organizationStorageKey);
  } catch { /* Storage is optional; the in-memory copy still scopes requests. */ }
}

export async function request(path: string, body?: object, signal?: AbortSignal, method?: 'PATCH' | 'PUT' | 'DELETE'): Promise<Response> {
  const headers: Record<string, string> = body ? { 'Content-Type': 'application/json' } : {};
  const organization = activeOrganizationId();
  if (organization) headers['X-Zorg-Organization'] = organization;
  const response = await fetch(path, {
    method: method ?? (body ? 'POST' : 'GET'),
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null) as { error?: unknown; mfaRequired?: unknown } | null;
    throw new ApiError(response.status, typeof data?.error === 'string' ? data.error : undefined, data?.mfaRequired === true);
  }
  return response;
}

export type Role = 'admin' | 'collaborator';
/** `logo`: where the organization's photo is served, or null without one. */
export interface Organization { id: string; key: string; name: string; logo?: string | null }
export interface Membership extends Organization { role: Role }

/** `role` and `organization` describe the active organization. */
export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
  instanceOwner: boolean;
  /** Two-step verification is on for this person. */
  mfa?: boolean;
  organization: Organization | null;
  organizations: Membership[];
}

export const roleLabels: Record<Role, string> = { admin: 'Admin', collaborator: 'Collaborator' };
/** The person who owns the whole instance: an admin everywhere, and the only one who changes server-wide settings (publishing, the Google OAuth client). */
export const OWNER_LABEL = 'Owner';
export const userRoleLabel = (user: Pick<User, 'role' | 'instanceOwner'>) => user.instanceOwner ? OWNER_LABEL : roleLabels[user.role];

/** Validates a session user and adopts its active organization for later requests. */
export function acceptSession(data: { user?: User } | null): User {
  const user = data?.user;
  if (!user || typeof user.email !== 'string' ||
    !['admin', 'collaborator'].includes(user.role) ||
    typeof user.mustChangePassword !== 'boolean' ||
    !Array.isArray(user.organizations) ||
    (user.organization !== null && typeof user.organization?.id !== 'string')) {
    throw new Error('Invalid session response');
  }
  setActiveOrganization(user.organization?.id ?? null);
  return user;
}

export async function readSession(signal?: AbortSignal): Promise<User | null> {
  try {
    const response = await request('/api/session', undefined, signal);
    return acceptSession(await response.json() as { user?: User });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export function failureMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 429) return 'Too many requests. Please wait before trying again.';
    if (error.status >= 500) return 'The service is temporarily unavailable. Please try again.';
  }
  return fallback;
}
