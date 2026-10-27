// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ProjectsPage, type CatalogData } from '../../apps/web/src/Catalog.tsx';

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
afterEach(cleanup);

describe('branch models on the Projects page', () => {
  it('shows each repository\'s effective branch model: GitFlow by default, or the administrator-registered one', () => {
    render(<ProjectsPage data={catalog} />);
    const repositories = screen.getByRole('list', { name: 'Arzov repositories' });
    expect(within(repositories).getAllByText('GitFlow')).toHaveLength(1);
    expect(within(repositories).getByText('Custom branch model')).toBeInTheDocument();
    expect(within(repositories).getByText('Fastlane Match signing branches.')).toBeInTheDocument();
    expect(within(repositories).getByText('{project}-dev')).toBeInTheDocument();
    expect(within(repositories).getByText('feat/{scope}-{task}-{slug}')).toBeInTheDocument();
  });
});
