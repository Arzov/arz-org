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
  organization: { id: 'org-arzov', key: 'arzov', name: 'Arzov' }, revision: 'synthetic',
  projects: [{
    key: 'arzov', name: 'Arzov', acronym: 'ARZ', repositories: [
      { id: 'r1', github: 'Arzov/arz-org', layer: 'Company configuration', purpose: 'Agents and skills.' },
      { id: 'r2', github: 'Arzov/arz-credentials', layer: 'iOS signing', purpose: 'Match.', branchModel: {
        description: 'Fastlane Match signing branches.', branches: [{ pattern: 'main', purpose: 'Administrative' }, { pattern: '{project}-dev', purpose: 'DEV signing state' }],
        neverDelete: ['main', '{project}-dev'],
      } },
    ],
  }],
  agents: [], skills: [],
};
const collaborator = { id: 'u1', email: 'person@arzov.local', role: 'collaborator' as const, mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-arzov', key: 'arzov', name: 'Arzov' }, organizations: [{ id: 'org-arzov', key: 'arzov', name: 'Arzov', role: 'collaborator' as const }] };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('branch models on the Projects page', () => {
  it('shows each repository\'s effective branch model: GitFlow by default, or the administrator-registered one', () => {
    render(<ProjectsPage data={catalog} user={collaborator} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    const repositories = screen.getByRole('list', { name: 'Arzov repositories' });
    expect(within(repositories).getAllByText('GitFlow')).toHaveLength(1);
    expect(within(repositories).getByText('Custom branch model')).toBeInTheDocument();
    expect(within(repositories).getByText('Fastlane Match signing branches.')).toBeInTheDocument();
    expect(within(repositories).getByText('{project}-dev')).toBeInTheDocument();
    expect(within(repositories).getByText('feat/{scope}-{task}-{slug}')).toBeInTheDocument();
  });

  it('opens a registered model without a merge strategy as no-ff and saves it explicitly', async () => {
    const fetchMock = vi.fn(async () => json({ repository: {}, task: { identifier: 'ORG-40' } }));
    vi.stubGlobal('fetch', fetchMock);
    render(<ProjectsPage data={catalog} user={{ ...collaborator, role: 'admin' }} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Arzov/arz-credentials' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit repository' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Arzov/arz-credentials' });
    expect(within(dialog).getByLabelText('Merge strategy')).toHaveTextContent('no-ff');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save repository' }));
    expect(sent(fetchMock, '/api/projects/arzov/repositories/r2', 'PUT')[0].branchModel).toEqual({
      description: 'Fastlane Match signing branches.', branches: [{ pattern: 'main', purpose: 'Administrative' }, { pattern: '{project}-dev', purpose: 'DEV signing state' }],
      mergeStrategy: 'no-ff', neverDelete: ['main', '{project}-dev'],
    });
  });
});
