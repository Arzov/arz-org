// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CatalogData } from '../../apps/web/src/Catalog.tsx';
import { ProjectsPage } from '../../apps/web/src/Projects.tsx';
import { json, sent } from '../ui.ts';

const catalog: CatalogData = {
  organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, revision: 'synthetic',
  projects: [{
    key: 'AUR', name: 'Aurora', acronym: 'AUR', repositories: [
      { id: 'r1', github: 'Aurora/aur-org', purpose: 'Agents and skills.' },
      { id: 'r2', github: 'Aurora/aur-credentials', purpose: 'Match.', branchModel: {
        description: 'Fastlane Match signing branches.', branches: [{ pattern: 'main', purpose: 'Administrative' }, { pattern: '{project}-dev', purpose: 'DEV signing state' }],
        neverDelete: ['main', '{project}-dev'],
      } },
    ],
  }],
  agents: [], skills: [],
};
const collaborator = { id: 'u1', email: 'person@aurora.local', role: 'collaborator' as const, mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, organizations: [{ id: 'org-aurora', key: 'AUR', name: 'Aurora', role: 'collaborator' as const }] };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('branch models on the Projects page', () => {
  it('shows the branch model an administrator registered, and for the rest says the organization\'s own skills define the workflow', () => {
    render(<ProjectsPage data={catalog} user={collaborator} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    const repositories = screen.getByRole('list', { name: 'Aurora repositories' });
    // No model is assumed: the product ships no GitFlow or any other way of working.
    expect(within(repositories).getAllByText(/No branch model set/)).toHaveLength(1);
    expect(within(repositories).getByText(/workflow comes from your organization's skills/)).toBeInTheDocument();
    expect(within(repositories).queryByText('GitFlow')).toBeNull();
    expect(within(repositories).getByText('Custom branch model')).toBeInTheDocument();
    expect(within(repositories).getByText('Fastlane Match signing branches.')).toBeInTheDocument();
    expect(within(repositories).getByText('{project}-dev')).toBeInTheDocument();
    expect(within(repositories).queryByText('feat/{scope}-{task}-{slug}')).toBeNull();
  });

  it('keeps a registered model when an admin edits the repository: the form no longer edits branches', async () => {
    const fetchMock = vi.fn(async (path: string) => path === '/api/repositories' ? json({ repositories: [{ fullName: 'Aurora/aur-credentials' }] }) : json({ repository: {}, task: { identifier: 'ORG-40' } }));
    vi.stubGlobal('fetch', fetchMock);
    render(<ProjectsPage data={catalog} user={{ ...collaborator, role: 'admin' }} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Aurora/aur-credentials' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit repository' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Aurora/aur-credentials' });
    expect(within(dialog).queryByLabelText('Merge strategy')).toBeNull();
    await within(dialog).findByRole('button', { name: 'Repository' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save repository' }));
    expect(sent(fetchMock, '/api/projects/AUR/repositories/r2', 'PUT')[0]).not.toHaveProperty('branchModel');
  });
});
