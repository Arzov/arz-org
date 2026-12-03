// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CatalogData } from '../../apps/web/src/Catalog.tsx';
import { ProjectsPage } from '../../apps/web/src/Projects.tsx';
import { choose, json, optionsOf, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const custom = { description: 'Signing branches.', branches: [{ pattern: 'main', purpose: 'Administrative' }, { pattern: '{project}-dev', purpose: 'DEV signing state', base: 'main' }], mergeStrategy: 'direct', neverDelete: ['main'] };
const catalog: CatalogData = {
  organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, revision: 'r', agents: [], skills: [],
  projects: [
    { key: 'ORG', name: 'Organization', acronym: 'ORG', description: 'Organization changes', system: true, repositories: [] },
    { key: 'AUR', name: 'Aurora', acronym: 'AUR', description: 'Company configuration.', system: false, repositories: [
      { id: 'r1', github: 'Aurora/aur-org', purpose: 'Agents and skills.' },
      { id: 'r2', github: 'Aurora/aur-credentials', purpose: 'Match.', branchModel: custom },
    ] },
    { key: 'empty', name: 'Empty', acronym: 'EMP', system: false, repositories: [] },
  ],
};
const admin = { id: 'u1', email: 'admin@aurora.local', role: 'admin' as const, mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, organizations: [{ id: 'org-aurora', key: 'AUR', name: 'Aurora', role: 'admin' as const }] };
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
    expect(screen.getByRole('heading', { name: 'Aurora' })).toBeInTheDocument();
    expect(screen.getByText('Company configuration.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'aur-org' })).toHaveAttribute('href', 'https://github.com/Aurora/aur-org');
    expect(screen.getByText('No description yet.')).toBeInTheDocument();
    expect(screen.getByText('No repositories registered.')).toBeInTheDocument();
    // The ORG system scope is implicit and never listed.
    expect(screen.queryByRole('region', { name: 'System scope' })).toBeNull();
    expect(screen.queryByText('Reserved for organization and app changes')).toBeNull();
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).not.toContain('Organization');
    // Collaborators can only check their own access; nothing here edits projects.
    expect(screen.getAllByRole('button').map(button => button.textContent)).toEqual(['Check my access']);
  });

  it('names GitHub as the authority and tells a person what to do when a referenced repo is inaccessible', async () => {
    server(path => path === '/api/projects/access' ? json({ access: { 'Aurora/aur-org': 'none', 'Aurora/aur-credentials': 'read' } }) : undefined);
    render(<ProjectsPage data={catalog} user={{ ...admin, role: 'collaborator' }} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    expect(await screen.findByText(/Your GitHub account cannot access Aurora\/aur-org/)).toBeInTheDocument();
    expect(screen.getByText(/Ask the repository owner or GitHub organization admin to grant access/)).toBeInTheDocument();
    expect(screen.getByText('No access')).toBeInTheDocument();
  });

  it('lets an admin create a project with a live identifier preview', async () => {
    const fetchMock = server(() => json({ project: { key: 'STL' }, task: { identifier: 'ORG-21' } }, 201));
    const changed = vi.fn();
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={changed} />);
    await userEvent.click(screen.getByRole('button', { name: 'New project' }));
    const dialog = screen.getByRole('dialog', { name: 'New project' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Stellar App');
    // One three-letter key, derived from the name and forced to uppercase letters; it is also the first prefix.
    expect(within(dialog).getByLabelText('Key')).toHaveValue('STE');
    expect(within(dialog).queryByLabelText('Task prefix')).toBeNull();
    expect(within(dialog).getByText('STE-1')).toBeInTheDocument();
    await userEvent.clear(within(dialog).getByLabelText('Key'));
    await userEvent.type(within(dialog).getByLabelText('Key'), 'org');
    expect(within(dialog).getByLabelText('Key')).toHaveValue('ORG');
    expect(within(dialog).getByText(/ORG is reserved/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Save project' })).toBeDisabled();
    await userEvent.clear(within(dialog).getByLabelText('Key'));
    await userEvent.type(within(dialog).getByLabelText('Key'), 's-1');
    expect(within(dialog).getByLabelText('Key')).toHaveValue('S');
    expect(within(dialog).getByText(/3 uppercase letters/)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('Key'), 'tlx');
    expect(within(dialog).getByLabelText('Key')).toHaveValue('STL');
    expect(within(dialog).getByText('STL-1')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('Name'), '!');
    expect(within(dialog).getByLabelText('Key')).toHaveValue('STL');
    await userEvent.type(within(dialog).getByLabelText('Description'), 'Synthetic mobile product.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save project' }));
    expect(sent(fetchMock, '/api/projects')).toEqual([{ key: 'STL', name: 'Stellar App!', prefix: 'STL', description: 'Synthetic mobile product.' }]);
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
    await userEvent.click(screen.getByRole('button', { name: 'Edit Aurora' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Aurora' });
    expect(within(dialog).queryByLabelText('Key')).toBeNull();
    expect(within(dialog).getByText(/issued identifiers never change/)).toBeInTheDocument();
    await userEvent.clear(within(dialog).getByLabelText('Task prefix'));
    await userEvent.type(within(dialog).getByLabelText('Task prefix'), 'azrx');
    expect(within(dialog).getByLabelText('Task prefix')).toHaveValue('AZR');
    expect(within(dialog).getByText('AZR-n')).toBeInTheDocument();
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
    expect(sent(fetchMock, '/api/projects/AUR', 'PUT')[3]).toEqual({ name: 'Aurora', prefix: 'AZR', description: 'Company configuration.' });
    expect(await screen.findByRole('status')).toHaveTextContent('Saved. Recorded as ORG-22.');
  });

  it('adds a repository picked from the person’s own GitHub repositories, with only its purpose', async () => {
    const fetchMock = server(path => path === '/api/repositories'
      ? json({ repositories: [{ fullName: 'Aurora/aur-web', private: true }, { fullName: 'Aurora/aur-org', private: true }] })
      : json({ repository: {}, task: { identifier: 'ORG-23' } }, 201));
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add repository to Empty' }));
    const dialog = screen.getByRole('dialog', { name: 'Add repository to Empty' });
    expect(within(dialog).queryByLabelText('Layer')).toBeNull();
    expect(within(dialog).queryByLabelText('Branch model')).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Save repository' })).toBeDisabled();
    const picker = await within(dialog).findByRole('button', { name: 'Repository' });
    // Already registered repositories are listed but cannot be picked twice.
    const { labels, disabled } = await optionsOf(userEvent, picker);
    expect(labels).toEqual(['Aurora/aur-web', 'Aurora/aur-org · already registered']);
    expect(disabled).toEqual(['Aurora/aur-org · already registered']);
    await choose(userEvent, picker, 'Aurora/aur-web');
    await userEvent.type(within(dialog).getByLabelText('Purpose'), 'Marketing site.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save repository' }));
    expect(sent(fetchMock, '/api/projects/empty/repositories')).toEqual([{ github: 'Aurora/aur-web', purpose: 'Marketing site.' }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Saved. Recorded as ORG-23.');
  });

  it('says to connect GitHub when the person’s repositories cannot be listed', async () => {
    server(path => path === '/api/repositories' ? json({ error: 'Connect GitHub in Connectors to see repositories.' }, 503) : undefined);
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add repository to Empty' }));
    const dialog = screen.getByRole('dialog', { name: 'Add repository to Empty' });
    expect(await within(dialog).findByText('Connect GitHub in Connectors to see repositories.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Save repository' })).toBeDisabled();
  });

  it('edits a repository’s purpose and removes repositories', async () => {
    let refuse = true;
    const fetchMock = server((path, init) => {
      if (path.startsWith('/api/projects/access')) return json({ access: {} });
      if (path === '/api/repositories') return json({ repositories: [{ fullName: 'Aurora/aur-credentials' }, { fullName: 'Aurora/aur-signing' }] });
      if (refuse) { refuse = false; return json({ error: init?.method === 'DELETE' ? 'Tasks still reference it.' : 'Repository already registered.' }, 409); }
      return init?.method === 'DELETE' ? json({ removed: true, task: { identifier: 'ORG-25' } }) : json({ repository: {}, task: { identifier: 'ORG-24' } });
    });
    const changed = vi.fn();
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={changed} />);
    await act('Actions for Aurora/aur-credentials', 'Edit repository');
    const dialog = screen.getByRole('dialog', { name: 'Edit Aurora/aur-credentials' });
    expect(await within(dialog).findByRole('button', { name: 'Repository' })).toHaveTextContent('Aurora/aur-credentials');
    expect(within(dialog).getByLabelText('Purpose')).toHaveValue('Match.');
    await userEvent.clear(within(dialog).getByLabelText('Purpose'));
    await userEvent.type(within(dialog).getByLabelText('Purpose'), 'Match certificates.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save repository' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Repository already registered.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save repository' }));
    expect(sent(fetchMock, '/api/projects/AUR/repositories/r2', 'PUT')[1]).toEqual({ github: 'Aurora/aur-credentials', purpose: 'Match certificates.' });
    expect(await screen.findByRole('status')).toHaveTextContent('Saved. Recorded as ORG-24.');
    await act('Actions for Aurora/aur-org', 'Edit repository');
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Edit Aurora/aur-org' })).getByRole('button', { name: 'Cancel' }));
    refuse = true;
    await act('Actions for Aurora/aur-org', 'Remove repository');
    const confirm = screen.getByRole('dialog', { name: 'Remove Aurora/aur-org?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Remove repository' }));
    expect(await within(confirm).findByRole('alert')).toHaveTextContent('Tasks still reference it.');
    await userEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    await act('Actions for Aurora/aur-org', 'Remove repository');
    expect(within(screen.getByRole('dialog', { name: 'Remove Aurora/aur-org?' })).queryByRole('alert')).toBeNull();
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Remove Aurora/aur-org?' })).getByRole('button', { name: 'Remove repository' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Aurora/aur-org was removed. Recorded as ORG-25.');
    expect(sent(fetchMock, '/api/projects/AUR/repositories/r1', 'DELETE')).toEqual([undefined, undefined]);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('shows an empty state when the catalog has no projects and still hides the ORG scope', () => {
    server();
    render(<ProjectsPage data={{ ...catalog, projects: [] }} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.getByText('No projects yet.')).toBeInTheDocument();
    expect(screen.queryByText('ORG')).toBeNull();
  });
});

describe('what the person may do in each repository', () => {
  it('marks each repository with the person\'s own GitHub access, never hiding a project, and checks again on request', async () => {
    let access: Record<string, string> = { 'Aurora/aur-org': 'write', 'Aurora/aur-credentials': 'none' };
    const fetchMock = server(path => path.startsWith('/api/projects/access') ? json({ access }) : undefined);
    render(<ProjectsPage data={catalog} user={{ ...admin, role: 'collaborator' }} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    const list = screen.getByRole('list', { name: 'Aurora repositories' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('You can push'));
    expect(within(list).getAllByRole('listitem')[1]).toHaveTextContent('No access');
    access = { 'Aurora/aur-org': 'read', 'Aurora/aur-credentials': 'disconnected' };
    await userEvent.click(screen.getByRole('button', { name: 'Check my access' }));
    await waitFor(() => expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('Read only'));
    expect(within(list).getAllByRole('listitem')[1]).toHaveTextContent('Connect GitHub');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/projects/access?refresh=true', expect.anything());
  });

  it('shows nothing about access when the server cannot tell, and ends the session on 401', async () => {
    server(path => path.startsWith('/api/projects/access') ? json({ error: 'Runtime connection unavailable' }, 503) : undefined);
    const { unmount } = render(<ProjectsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check my access' })).toBeEnabled());
    expect(screen.queryByText(/You can push|No access|Read only/)).toBeNull();
    unmount();
    const expired = vi.fn();
    server(path => path.startsWith('/api/projects/access') ? json({}, 401) : undefined);
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={expired} onChanged={vi.fn()} />);
    await waitFor(() => expect(expired).toHaveBeenCalled());
  });
});

describe('project deletion', () => {
  it('deletes a project only after an explicit confirmation', async () => {
    const changed = vi.fn();
    const fetchMock = server((path, init) => init?.method === 'DELETE' && path === '/api/projects/empty'
      ? json({ deleted: true, task: { identifier: 'ORG-30' } }) : undefined);
    render(<ProjectsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={changed} />);
    await userEvent.click(screen.getByRole('button', { name: 'Delete Empty' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete Empty?' });
    expect(within(dialog).getByText(/repository registrations are removed/i)).toBeInTheDocument();
    expect(sent(fetchMock, '/api/projects/empty', 'DELETE')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete project' }));
    expect(sent(fetchMock, '/api/projects/empty', 'DELETE')).toHaveLength(1);
    expect(await screen.findByRole('status')).toHaveTextContent('Empty was deleted. Recorded as ORG-30.');
    expect(changed).toHaveBeenCalled();
  });
});
