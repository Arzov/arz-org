// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProjectsPage, type CatalogData } from '../../apps/web/src/Catalog.tsx';

const admin = { id: 'synthetic-admin', email: 'admin@arzov.local', role: 'admin' as const, mustChangePassword: false };
const member = { ...admin, id: 'member', role: 'collaborator' as const };
const catalog: CatalogData = {
  organization: { key: 'arzov', name: 'Arzov' }, revision: 'synthetic',
  projects: [{
    key: 'arzov', name: 'Arzov', acronym: 'ARZ', repositories: [
      { github: 'Arzov/arz-org', layer: 'Company configuration', purpose: 'Agents and skills.' },
      { github: 'Arzov/arz-credentials', layer: 'iOS signing', purpose: 'Match.', branchModel: {
        description: 'Fastlane Match signing branches.', branches: [{ pattern: 'main', purpose: 'Administrative' }, { pattern: '{project}-dev', purpose: 'DEV signing state' }],
        neverDelete: ['main', '{project}-dev'],
      } },
    ],
  }],
  agents: [], skills: [],
};
const synced = { repository: 'Arzov/arz-org', branch: 'dev', commit: '0123456789abcdef0123456789abcdef01234567', revision: 'r'.repeat(64), status: 'ok', lastSyncAt: '2026-10-27T10:00:00.000Z', lastAttemptAt: '2026-10-27T10:00:00.000Z', error: null, configured: true };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('organization status and branch models on the Projects page', () => {
  it('shows the repository, branch, short commit and status, and the effective branch model per repository', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(synced)));
    render(<ProjectsPage data={catalog} user={member} onSessionExpired={vi.fn()} />);
    const block = await screen.findByRole('region', { name: 'Organization repository' });
    expect(within(block).getByText('Arzov/arz-org')).toBeInTheDocument();
    expect(within(block).getByText('dev')).toBeInTheDocument();
    expect(within(block).getByText('0123456')).toBeInTheDocument();
    expect(within(block).getByText('Synced')).toBeInTheDocument();
    expect(within(block).queryByRole('button', { name: 'Sync now' })).toBeNull();
    const repositories = screen.getByRole('list', { name: 'Arzov repositories' });
    expect(within(repositories).getAllByText('GitFlow')).toHaveLength(1);
    expect(within(repositories).getByText('Custom branch model')).toBeInTheDocument();
    expect(within(repositories).getByText('Fastlane Match signing branches.')).toBeInTheDocument();
    expect(within(repositories).getByText('{project}-dev')).toBeInTheDocument();
    expect(within(repositories).getByText('feat/{scope}-{task}-{slug}')).toBeInTheDocument();
  });

  it('lets an administrator sync now, then refreshes the catalog', async () => {
    let state: Record<string, unknown> = { ...synced, status: 'not-synced', commit: null, lastSyncAt: null };
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/organization/sync' && init?.method === 'POST') { state = synced; return json({ organization: synced }); }
      return json(state);
    });
    vi.stubGlobal('fetch', fetchMock);
    const onSynced = vi.fn();
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onSynced={onSynced} />);
    expect(await screen.findByText('Not synced')).toBeInTheDocument();
    expect(screen.getByText(/image/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sync now' }));
    expect(await screen.findByText('Synced')).toBeInTheDocument();
    expect(onSynced).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/organization/sync', expect.objectContaining({ method: 'POST' }));
  });

  it('shows the sync error returned by the server and keeps the previous state', async () => {
    const failure = { ...synced, status: 'error', error: "You don't have access to Arzov/arz-org. Connect GitHub in My connections." };
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => url === '/api/organization/sync' && init?.method === 'POST'
      ? json({ error: failure.error, organization: failure }, 502) : json(synced)));
    const onSynced = vi.fn();
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onSynced={onSynced} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Sync now' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("You don't have access to Arzov/arz-org. Connect GitHub in My connections.");
    expect(screen.getByText('Sync failed')).toBeInTheDocument();
    expect(onSynced).not.toHaveBeenCalled();
  });

  it('reports an unavailable status without breaking the page and expires the session on 401', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ unexpected: true })));
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={vi.fn()} />);
    expect(await screen.findByText('Organization status is unavailable.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Arzov' })).toBeInTheDocument();
    cleanup();
    const expired = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)));
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={expired} />);
    await vi.waitFor(() => expect(expired).toHaveBeenCalled());
  });

  it('shows an unconfigured organization without a sync action', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ ...synced, repository: null, branch: null, commit: null, status: 'not-synced', lastSyncAt: null, configured: false })));
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={vi.fn()} />);
    expect(await screen.findByText('Not configured')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sync now' })).toBeNull();
    expect(screen.getByText('Never')).toBeInTheDocument();
  });

  it('expires the session when a sync request is unauthorized and reports unreadable failures generically', async () => {
    const expired = vi.fn();
    let reply = json({}, 401);
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => url === '/api/organization/sync' && init?.method === 'POST' ? reply : json(synced)));
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={expired} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Sync now' }));
    await vi.waitFor(() => expect(expired).toHaveBeenCalled());
    reply = new Response('not json', { status: 500 });
    await userEvent.click(screen.getByRole('button', { name: 'Sync now' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The service is temporarily unavailable. Please try again.');
  });
});
