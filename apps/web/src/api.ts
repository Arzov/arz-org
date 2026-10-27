/** `detail` is the server's own explanation, when it sent one (for example a missing GitHub permission). */
export class ApiError extends Error {
  constructor(public readonly status: number, public readonly detail?: string) {
    super(`Request failed (${status})`);
  }
}

export async function request(path: string, body?: object, signal?: AbortSignal, method?: 'PATCH' | 'PUT' | 'DELETE'): Promise<Response> {
  const response = await fetch(path, {
    method: method ?? (body ? 'POST' : 'GET'),
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null) as { error?: unknown } | null;
    throw new ApiError(response.status, typeof data?.error === 'string' ? data.error : undefined);
  }
  return response;
}

export interface User {
  id: string;
  email: string;
  role: 'admin' | 'collaborator';
  mustChangePassword: boolean;
}

export async function readSession(signal?: AbortSignal): Promise<User | null> {
  try {
    const response = await request('/api/session', undefined, signal);
    const data = await response.json() as { user: User };
    if (!data.user || typeof data.user.email !== 'string' ||
      !['admin', 'collaborator'].includes(data.user.role) ||
      typeof data.user.mustChangePassword !== 'boolean') {
      throw new Error('Invalid session response');
    }
    return data.user;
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
