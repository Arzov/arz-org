// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CatalogData } from '../../apps/web/src/Catalog.tsx';
import { ProjectsPage } from '../../apps/web/src/Projects.tsx';
import { choose, json, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const custom = { description: 'Signing branches.', branches: [{ pattern: 'main', purpose: 'Administrative' }, { pattern: '{project}-dev', purpose: 'DEV signing state', base: 'main' }], mergeStrategy: 'direct', neverDelete: ['main'] };
const catalog: CatalogData = {
  organization: { id: 'org-arzov', key: 'arzov', name: 'Arzov' }, revision: 'r', agents: [], skills: [],
  projects: [
    { key: 'org', name: 'Organization', acronym: 'ORG', description: 'Organization changes', system: true, repositories: [] },
    { key: 'arzov', name: 'Arzov', acronym: 'ARZ', description: 'Company configuration.', system: false, repositories: [
      { id: 'r1', github: 'Arzov/arz-org', layer: 'Configuration', purpose: 'Agents and skills.' },
      { id: 'r2', github: 'Arzov/arz-credentials', layer: 'Signing', purpose: 'Match.', branchModel: custom },
    ] },
    { key: 'empty', name: 'Empty', acronym: 'EMP', system: false, repositories: [] },
  ],
};
const admin = { id: 'u1', email: 'admin@arzov.local', role: 'admin' as const, mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-arzov', key: 'arzov', name: 'Arzov' }, organizations: [{ id: 'org-arzov', key: 'arzov', name: 'Arzov', role: 'admin' as const }] };
type Route = (path: string, init?: RequestInit) => Response | undefined;
function server(route: Route = () => undefined) {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => route(path, init) ?? json({ error: 'Not found' }, 404));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
async function act(label: string, action: string) {
  await userEvent.click(screen.getByRole('button', { name: label }));
  await userEvent.click(await screen.findByRole('menuitem', { name: action }));
}

describe('projects page', () => {
  it('shows projects, repositories and the reserved ORG scope read-only to collaborators', () => {
    server();
    render(<ProjectsPage data={catalog} user={{ ...admin, role: 'collaborator' }} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Arzov' })).toBeInTheDocument();
    expect(screen.getByText('Company configuration.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'arz-org' })).toHaveAttribute('href', 'https://github.com/Arzov/arz-org');
    expect(screen.getByText('No description yet.')).toBeInTheDocument();
    expect(screen.getByText('No repositories registered.')).toBeInTheDocument();
    const reserved = screen.getByRole('region', { name: 'System scope' });
    expect(within(reserved).getByText('ORG')).toBeInTheDocument();
    expect(within(reserved).getByText('Reserved for organization and app changes')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).not.toContain('Organization');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('lets an admin create a project with a live identifier preview', async () => {
    const fetchMock = server(() => json({ project: { key: 'streeling' }, task: { identifier: 'ORG-21' } }, 201));
    const changed = vi.fn();
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={changed} />);
    await userEvent.click(screen.getByRole('button', { name: 'New project' }));
    const dialog = screen.getByRole('dialog', { name: 'New project' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Streeling App');
    expect(within(dialog).getByLabelText('Key')).toHaveValue('streeling-app');
    expect(within(dialog).getByLabelText('Task prefix')).toHaveValue('STR');
    expect(within(dialog).getByText('STR-1')).toBeInTheDocument();
    await userEvent.clear(within(dialog).getByLabelText('Task prefix'));
    await userEvent.type(within(dialog).getByLabelText('Task prefix'), 'org');
    expect(within(dialog).getByLabelText('Task prefix')).toHaveValue('ORG');
    expect(within(dialog).getByText(/ORG is reserved/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Save project' })).toBeDisabled();
    await userEvent.clear(within(dialog).getByLabelText('Task prefix'));
    await userEvent.type(within(dialog).getByLabelText('Task prefix'), 's-1');
    expect(within(dialog).getByLabelText('Task prefix')).toHaveValue('S');
    expect(within(dialog).getByText(/2 to 5 uppercase letters/)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('Task prefix'), 'tg');
    expect(within(dialog).getByText('STG-1')).toBeInTheDocument();
    await userEvent.clear(within(dialog).getByLabelText('Key'));
    await userEvent.type(within(dialog).getByLabelText('Key'), 'Streeling');
    await userEvent.type(within(dialog).getByLabelText('Name'), '!');
    expect(within(dialog).getByLabelText('Key')).toHaveValue('streeling');
    expect(within(dialog).getByLabelText('Task prefix')).toHaveValue('STG');
    await userEvent.type(within(dialog).getByLabelText('Description'), 'Football social network.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save project' }));
    expect(sent(fetchMock, '/api/projects')).toEqual([{ key: 'streeling', name: 'Streeling App!', prefix: 'STG', description: 'Football social network.' }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Saved. Recorded as ORG-21.');
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('edits a project, keeping its key and explaining prefix changes', async () => {
    let status = 409;
    const fetchMock = server(() => status === 200 ? json({ project: {}, task: { identifier: 'ORG-22' } }) : status === 403 ? json({}, 403) : json({ error: 'Another project uses this prefix.' }, status));
    const expire = vi.fn();
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={expire} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'New project' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'New project' })).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Edit Arzov' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Arzov' });
    expect(within(dialog).queryByLabelText('Key')).toBeNull();
    expect(within(dialog).getByText(/issued identifiers never change/)).toBeInTheDocument();
    await userEvent.clear(within(dialog).getByLabelText('Task prefix'));
    await userEvent.type(within(dialog).getByLabelText('Task prefix'), 'AZ');
    expect(within(dialog).getByText('AZ-n')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save project' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Another project uses this prefix.');
    status = 403;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save project' }));
    await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('Unable to save the project.'));
    status = 401;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save project' }));
    await waitFor(() => expect(expire).toHaveBeenCalledTimes(1));
    status = 200;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save project' }));
    expect(sent(fetchMock, '/api/projects/arzov', 'PUT')[3]).toEqual({ name: 'Arzov', prefix: 'AZ', description: 'Company configuration.' });
    expect(await screen.findByRole('status')).toHaveTextContent('Saved. Recorded as ORG-22.');
  });

  it('adds a repository with a custom branch model', async () => {
    const fetchMock = server(() => json({ repository: {}, task: { identifier: 'ORG-23' } }, 201));
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add repository to Empty' }));
    const dialog = screen.getByRole('dialog', { name: 'Add repository to Empty' });
    await userEvent.type(within(dialog).getByLabelText('Repository'), 'Arzov/arz-web');
    await userEvent.type(within(dialog).getByLabelText('Layer'), 'Web');
    await userEvent.type(within(dialog).getByLabelText('Purpose'), 'Marketing site.');
    expect(within(dialog).getByLabelText('Branch model')).toHaveTextContent('GitFlow');
    await choose(userEvent, within(dialog).getByLabelText('Branch model'), 'Custom');
    expect(within(dialog).getByRole('button', { name: 'Save repository' })).toBeDisabled();
    expect(within(dialog).getByText('Describe how branches flow.')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('Model description'), 'Trunk based.');
    expect(within(dialog).getByLabelText('Branch 1 pattern')).toHaveValue('main');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add branch' }));
    expect(within(dialog).getByText('Every branch needs a pattern.')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('Branch 2 pattern'), 'feat/{{slug}');
    await userEvent.type(within(dialog).getByLabelText('Branch 2 purpose'), 'Work');
    await userEvent.type(within(dialog).getByLabelText('Branch 2 base'), 'main');
    await userEvent.type(within(dialog).getByLabelText('Branch 2 target'), 'main');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add branch' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove branch 3' }));
    await choose(userEvent, within(dialog).getByLabelText('Merge strategy'), 'squash');
    await userEvent.clear(within(dialog).getByLabelText('Never delete'));
    await userEvent.type(within(dialog).getByLabelText('Never delete'), 'main, release ,');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save repository' }));
    expect(sent(fetchMock, '/api/projects/empty/repositories')).toEqual([{
      github: 'Arzov/arz-web', layer: 'Web', purpose: 'Marketing site.',
      branchModel: { description: 'Trunk based.', branches: [{ pattern: 'main', purpose: 'Production' }, { pattern: 'feat/{slug}', purpose: 'Work', base: 'main', target: 'main' }], mergeStrategy: 'squash', neverDelete: ['main', 'release'] },
    }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Saved. Recorded as ORG-23.');
  });

  it('edits and removes repositories, returning a custom model to GitFlow', async () => {
    let refuse = true;
    const fetchMock = server((_path, init) => {
      if (refuse) { refuse = false; return json({ error: init?.method === 'DELETE' ? 'Tasks still reference it.' : 'Repository already registered.' }, 409); }
      return init?.method === 'DELETE' ? json({ removed: true, task: { identifier: 'ORG-25' } }) : json({ repository: {}, task: { identifier: 'ORG-24' } });
    });
    const changed = vi.fn();
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={changed} />);
    await act('Actions for Arzov/arz-credentials', 'Edit repository');
    const dialog = screen.getByRole('dialog', { name: 'Edit Arzov/arz-credentials' });
    expect(within(dialog).getByLabelText('Model description')).toHaveValue('Signing branches.');
    expect(within(dialog).getByLabelText('Branch 2 base')).toHaveValue('main');
    expect(within(dialog).getByLabelText('Merge strategy')).toHaveTextContent('direct');
    expect(within(dialog).getByLabelText('Never delete')).toHaveValue('main');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove branch 2' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove branch 1' }));
    expect(within(dialog).getByText('Add at least one branch.')).toBeInTheDocument();
    await choose(userEvent, within(dialog).getByLabelText('Branch model'), /GitFlow/);
    await userEvent.clear(within(dialog).getByLabelText('Repository'));
    await userEvent.type(within(dialog).getByLabelText('Repository'), 'arz-credentials');
    expect(within(dialog).getByText('Use owner/name, for example Arzov/arz-org.')).toBeInTheDocument();
    await userEvent.clear(within(dialog).getByLabelText('Repository'));
    await userEvent.type(within(dialog).getByLabelText('Repository'), 'Arzov/arz-signing');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save repository' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Repository already registered.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save repository' }));
    expect(sent(fetchMock, '/api/projects/arzov/repositories/r2', 'PUT')[1]).toEqual({ github: 'Arzov/arz-signing', layer: 'Signing', purpose: 'Match.' });
    expect(await screen.findByRole('status')).toHaveTextContent('Saved. Recorded as ORG-24.');
    await act('Actions for Arzov/arz-org', 'Edit repository');
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Edit Arzov/arz-org' })).getByRole('button', { name: 'Cancel' }));
    refuse = true;
    await act('Actions for Arzov/arz-org', 'Remove repository');
    const confirm = screen.getByRole('dialog', { name: 'Remove Arzov/arz-org?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Remove repository' }));
    expect(await within(confirm).findByRole('alert')).toHaveTextContent('Tasks still reference it.');
    await userEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    await act('Actions for Arzov/arz-org', 'Remove repository');
    expect(within(screen.getByRole('dialog', { name: 'Remove Arzov/arz-org?' })).queryByRole('alert')).toBeNull();
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Remove Arzov/arz-org?' })).getByRole('button', { name: 'Remove repository' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Arzov/arz-org was removed. Recorded as ORG-25.');
    expect(sent(fetchMock, '/api/projects/arzov/repositories/r1', 'DELETE')).toEqual([undefined, undefined]);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('shows a placeholder ORG scope and an empty state when the catalog has no projects', () => {
    server();
    render(<ProjectsPage data={{ ...catalog, projects: [] }} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.getByText('No projects yet.')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'System scope' })).getByText('ORG')).toBeInTheDocument();
  });
});
