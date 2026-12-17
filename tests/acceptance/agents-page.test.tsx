// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AgentsPage } from '../../apps/web/src/Agents.tsx';
import type { CatalogData } from '../../apps/web/src/Catalog.tsx';
import { choose, json, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const catalog: CatalogData = {
  organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, revision: 'r', projects: [],
  skills: [
    { id: 'builtin:org-tasks', key: 'org-tasks', name: 'org-tasks', description: 'Task tools', scope: 'builtin', version: 1 },
    { id: 's-sdd', key: 'sdd', name: 'sdd', description: 'Specification-driven delivery', scope: 'organization', version: 2 },
    { id: 's-review', key: 'ui-review', name: 'ui-review', description: 'UI review', scope: 'organization', version: 1 },
    { id: 's-mine', key: 'my-notes', name: 'my-notes', description: 'Private notes', scope: 'personal', ownerId: 'u1', version: 1 },
  ],
  agents: [
    { key: 'ceo', name: 'CEO', description: 'Plans and delegates.', reportsTo: null, skills: ['sdd', 'gone-skill'], version: 3 },
    { key: 'worker', name: 'Worker', reportsTo: 'ceo', skills: [], version: 1 },
  ],
};
const admin = { id: 'u1', email: 'admin@aurora.local', role: 'admin' as const, mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, organizations: [{ id: 'org-aurora', key: 'AUR', name: 'Aurora', role: 'admin' as const }] };
const versions = [{ number: 3, authorName: 'Ada Admin', note: 'Clearer brief', createdAt: '2026-10-20T10:00:00Z', task: 'ORG-4' }, { number: 1, authorName: 'Zorg', note: '', createdAt: '2026-10-01T10:00:00Z', task: null }];

describe('agents page', () => {
  it.each([undefined, 0])('blocks editing a malformed loaded agent version %s', async (version) => {
    const fetchMock = vi.fn(async () => json({ agent: { ...catalog.agents[1], version }, instructions: '# Worker', versions: [] }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AgentsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit Worker' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Save agent' });
    expect(save).toBeDisabled();
    fireEvent.submit(save.closest('form')!);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('lets an admin edit an agent directly and reports the recorded task', async () => {
    const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'PUT'
      ? json({ agent: catalog.agents[0], task: { identifier: 'ORG-12' } })
      : json({ agent: catalog.agents[0], instructions: '# CEO\n\nPlan.', versions }));
    vi.stubGlobal('fetch', fetchMock);
    const changed = vi.fn();
    render(<AgentsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={changed} />);
    expect(screen.getByText('Plans and delegates.')).toBeInTheDocument();
    expect(screen.getByText('No description yet.')).toBeInTheDocument();
    expect(screen.getByText('Primary')).toBeInTheDocument();
    expect(screen.getByText('Reports to CEO')).toBeInTheDocument();
    expect(screen.queryByText('sdd')).toBeNull();
    expect(screen.queryByText('gone-skill')).toBeNull();
    expect(screen.queryByText(/proposal|submit for review/i)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Edit CEO' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit CEO' });
    await waitFor(() => expect(within(dialog).getByLabelText('Instructions')).toHaveValue('# CEO\n\nPlan.'));
    expect(within(dialog).queryByLabelText('Key')).toBeNull();
    // Only organization skills can be assigned; built-ins are always active and personal skills never appear.
    expect(within(dialog).getAllByRole('checkbox').map(box => box.closest('label')?.textContent)).toEqual(['sdd', 'ui-review', 'gone-skill (unavailable)']);
    const builtins = within(dialog).getByRole('list', { name: 'Always active' });
    expect(within(builtins).getByText('org-tasks')).toHaveAttribute('title', 'Task tools');
    expect(within(dialog).queryByText('my-notes')).toBeNull();
    const history = within(dialog).getByRole('list', { name: 'Version history' });
    expect(history).toHaveTextContent('Version 3');
    expect(history).toHaveTextContent('Ada Admin');
    expect(history).toHaveTextContent('Clearer brief');
    expect(history).toHaveTextContent('ORG-4');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Preview' }));
    expect(within(dialog).getByRole('heading', { name: 'CEO' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Edit' }));
    await userEvent.clear(within(dialog).getByLabelText('What it does'));
    await userEvent.type(within(dialog).getByLabelText('What it does'), 'Plans, delegates and reports.');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'ui-review' }));
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'sdd' }));
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'gone-skill (unavailable)' }));
    await userEvent.type(within(dialog).getByLabelText('Change note (optional)'), 'Clearer brief');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save agent' }));
    expect(sent(fetchMock, '/api/agents/ceo', 'PUT')).toEqual([{ version: 3, name: 'CEO', description: 'Plans, delegates and reports.', reportsTo: null, skills: ['ui-review'], instructions: '# CEO\n\nPlan.', note: 'Clearer brief' }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Saved. Recorded as ORG-12.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('keeps long descriptions and assigned skills in the editor, with just a summary on the chart', async () => {
    const description = 'Plans and delegates work across the organization. '.repeat(5).trim();
    const agent = { ...catalog.agents[0], description };
    vi.stubGlobal('fetch', vi.fn(async () => json({ agent, instructions: 'Plan.', versions: [] })));
    render(<AgentsPage data={{ ...catalog, agents: [agent] }} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    const card = screen.getByRole('article', { name: 'CEO' });
    expect(card).toHaveTextContent(/Plans and delegates.*…/);
    expect(card).not.toHaveTextContent(description);
    expect(card).not.toHaveTextContent(/Skills|sdd|gone-skill/);
    await userEvent.click(within(card).getByRole('button', { name: 'Edit CEO' }));
    await waitFor(() => expect(screen.getByLabelText('What it does')).toHaveValue(description));
    expect(screen.getByRole('checkbox', { name: 'sdd' })).toBeChecked();
  });

  it('zooms and pans the hierarchy and can frame it again without changing the catalog', async () => {
    const changed = vi.fn();
    render(<AgentsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={changed} />);
    const canvas = screen.getByRole('region', { name: 'Organization canvas' });
    const chart = within(canvas).getByRole('list', { name: 'Organization chart' });
    const initial = chart.style.transform;
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(screen.getByText('125%')).toBeInTheDocument();
    const zoomed = chart.style.transform;
    expect(zoomed).not.toBe(initial);
    fireEvent.keyDown(canvas, { key: 'ArrowRight' });
    expect(chart.style.transform).not.toBe(zoomed);
    await userEvent.click(screen.getByRole('button', { name: 'Fit the chart' }));
    expect(chart.style.transform).toBe(initial);
    expect(changed).not.toHaveBeenCalled();
  });

  it('keeps old outfits and lets admins pick another outfit when creating an agent', async () => {
    const storage = 'zorg.office.avatars.org-aurora';
    localStorage.setItem(storage, JSON.stringify([['ceo', 9], ['worker', 49]]));
    const fetchMock = vi.fn(async () => json({ task: { identifier: 'ORG-21' } }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AgentsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    expect(within(screen.getByRole('article', { name: 'CEO' })).getByRole('img')).toHaveAttribute('src', '/avatars/cat-1.webp');
    expect(JSON.parse(localStorage.getItem(storage)!)).toContainEqual(['ceo', 'cat-1']);
    expect(within(screen.getByRole('article', { name: 'Worker' })).getByRole('img')).toHaveAttribute('src', '/avatars/snap.webp');
    await userEvent.click(screen.getByRole('button', { name: 'New agent' }));
    await userEvent.click(screen.getByRole('button', { name: 'Choose avatar' }));
    const gallery = within(screen.getByRole('group', { name: 'Characters' }));
    expect(gallery.getAllByRole('img').map(image => image.getAttribute('src'))).toEqual(
      ['beanie', 'cat', 'bloom', 'snap', 'onyx', 'orbit', 'dusk'].map(id => `/avatars/full/${id}.webp`));
    for (const character of gallery.getAllByRole('button')) {
      await userEvent.click(character);
      const colors = within(screen.getByRole('group', { name: /Outfit color/ }));
      expect(colors.getAllByRole('button')).toHaveLength(6);
      expect(new Set(colors.getAllByRole('img').map(image => image.getAttribute('src'))).size).toBe(6);
    }
    await userEvent.click(screen.getByRole('button', { name: 'Jinx' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mint' }));
    expect(gallery.getByRole('img', { name: 'Jinx' })).toHaveAttribute('src', '/avatars/full/cat-2.webp');
    for (const label of ['Name', 'What it does', 'Instructions']) fireEvent.change(screen.getByLabelText(label), { target: { value: 'Design' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save agent' }));
    expect(sent(fetchMock, '/api/agents', 'POST')).toEqual([expect.objectContaining({ avatar: 'cat-2' })]);
    localStorage.removeItem(storage);
  });

  it('previews a character on the card and saves a new choice only when the edit is submitted', async () => {
    const agent = { ...catalog.agents[0], skills: [], avatar: 'bloom' };
    const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'PUT'
      ? json({ task: { identifier: 'ORG-20' } }) : json({ agent, instructions: 'Plan.', versions: [] }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AgentsPage data={{ ...catalog, agents: [agent] }} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    const card = within(screen.getByRole('article', { name: 'CEO' }));
    const portrait = card.getByRole('img', { name: 'Bloom' });
    await userEvent.click(card.getByRole('button', { name: 'Edit CEO' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Choose avatar' }));
    expect(screen.getByRole('button', { name: 'Bloom', pressed: true })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Orbit' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(card.getByRole('img', { name: 'Bloom' })).toBe(portrait);
    expect(sent(fetchMock, '/api/agents/ceo', 'PUT')).toHaveLength(0);
    await userEvent.click(card.getByRole('button', { name: 'Edit CEO' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Choose avatar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Orbit' }));
    await userEvent.click(screen.getByRole('button', { name: 'Violet' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save agent' }));
    expect(sent(fetchMock, '/api/agents/ceo', 'PUT')).toEqual([expect.objectContaining({ avatar: 'orbit-4', version: 3 })]);
  });

  it('loads one coherent agent version instead of combining stale catalog fields with current instructions', async () => {
    const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'PUT' ? json({ error: 'Agent version conflict. Reload before retrying.' }, 409)
      : json({ agent: { ...catalog.agents[0], version: 4, name: 'Updated CEO', description: 'Current description.', skills: ['sdd'] }, instructions: '# Current instructions', versions: [] }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AgentsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit CEO' }));
    await waitFor(() => expect(screen.getByLabelText('Instructions')).toHaveValue('# Current instructions'));
    expect(screen.getByLabelText('Name')).toHaveValue('Updated CEO');
    expect(screen.getByLabelText('What it does')).toHaveValue('Current description.');
    await userEvent.click(screen.getByRole('button', { name: 'Save agent' }));
    expect(sent(fetchMock, '/api/agents/ceo', 'PUT')[0]).toMatchObject({ version: 4, name: 'Updated CEO', description: 'Current description.' });
    expect(await screen.findByRole('alert')).toHaveTextContent(/conflict|Reload/i);
  });

  it('draws the organization chart: subagents nested under the agent they report to, orphans as roots', () => {
    const team = { ...catalog, agents: [...catalog.agents, { key: 'designer', name: 'Designer', reportsTo: 'worker' }, { key: 'scout', name: 'Scout', reportsTo: 'ceo' }, { key: 'stray', name: 'Stray', reportsTo: 'gone' }] };
    vi.stubGlobal('fetch', vi.fn());
    render(<AgentsPage data={team} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    const chart = screen.getByRole('list', { name: 'Organization chart' });
    const roots = within(chart).getAllByRole('heading', { level: 2 }).filter((heading) => heading.closest('ul') === chart);
    expect(roots.map((heading) => heading.textContent)).toEqual(['CEO', 'Stray']);
    const ceoTeam = screen.getByRole('list', { name: 'Reports to CEO' });
    expect(within(ceoTeam).getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Worker', 'Designer', 'Scout']);
    expect(within(screen.getByRole('list', { name: 'Reports to Worker' })).getByText('Designer')).toBeInTheDocument();
    expect(screen.getByText('2 subagents')).toBeInTheDocument();
    expect(screen.getByText('1 subagent')).toBeInTheDocument();
    expect(screen.getByText('Reports to gone')).toBeInTheDocument();
  });

  it('creates an agent with a derived key and shows the server explanation of conflicts', async () => {
    let conflict = true;
    const fetchMock = vi.fn(async () => {
      if (conflict) { conflict = false; return json({ error: 'An agent with this key already exists.' }, 409); }
      return json({ agent: { key: 'ux-lead' }, task: { identifier: 'ORG-13' } }, 201);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<AgentsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'New agent' }));
    const dialog = screen.getByRole('dialog', { name: 'New agent' });
    expect(within(dialog).getByRole('button', { name: 'Save agent' })).toBeDisabled();
    expect(within(dialog).queryByRole('list', { name: 'Version history' })).toBeNull();
    expect(within(dialog).queryByLabelText('Change note (optional)')).toBeNull();
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Diseño UX');
    expect(within(dialog).getByLabelText('Key')).toHaveValue('diseno-ux');
    expect(within(dialog).getByLabelText('Reports to')).toHaveTextContent('CEO (subagent');
    await choose(userEvent, within(dialog).getByLabelText('Reports to'), 'Nobody (primary agent, available in Chat)');
    await userEvent.type(within(dialog).getByLabelText('What it does'), 'Reviews screens.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Preview' }));
    expect(within(dialog).getByText('Nothing yet.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Edit' }));
    await userEvent.type(within(dialog).getByLabelText('Instructions'), 'Review UI.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save agent' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('An agent with this key already exists.');
    await userEvent.clear(within(dialog).getByLabelText('Key'));
    await userEvent.type(within(dialog).getByLabelText('Key'), 'UX Lead');
    await userEvent.type(within(dialog).getByLabelText('Name'), '!');
    expect(within(dialog).getByLabelText('Key')).toHaveValue('ux-lead');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save agent' }));
    expect(sent(fetchMock, '/api/agents')[1]).toEqual({ key: 'ux-lead', name: 'Diseño UX!', description: 'Reviews screens.', reportsTo: null, skills: [], instructions: 'Review UI.' });
    expect(await screen.findByRole('status')).toHaveTextContent('Saved. Recorded as ORG-13.');
  });

  it('keeps the chart read-only for collaborators', () => {
    vi.stubGlobal('fetch', vi.fn());
    render(<AgentsPage data={catalog} user={{ ...admin, role: 'collaborator' }} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'CEO' })).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Organization chart' })).queryByRole('button')).toBeNull();
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeEnabled();
    expect(screen.getByText(/Only admins change agents/)).toBeInTheDocument();
  });

  it('deletes an agent after confirmation and explains why the server refused', async () => {
    let refusal = true;
    const fetchMock = vi.fn(async () => {
      if (refusal) { refusal = false; return json({ error: 'Reassign its subagents first.' }, 409); }
      return json({ removed: true, task: { identifier: 'ORG-14' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const changed = vi.fn();
    render(<AgentsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={changed} />);
    await userEvent.click(screen.getByRole('button', { name: 'Actions for CEO' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete agent' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete CEO?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete agent' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Reassign its subagents first.');
    expect(changed).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete agent' }));
    expect(await screen.findByRole('status')).toHaveTextContent('CEO was deleted. Recorded as ORG-14.');
    expect(sent(fetchMock, '/api/agents/ceo', 'DELETE')).toEqual([undefined, undefined]);
    expect(changed).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Worker' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete agent' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Delete Worker?' })).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('reports unreadable definitions, failed saves and expired sessions', async () => {
    let load = 500;
    let save = 500;
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => init?.method !== 'GET'
      ? json({ error: 'x' }, save)
      : load === 200 ? json({ agent: catalog.agents[1], instructions: 'Body', versions: [] }) : json({ error: 'x' }, load)));
    render(<AgentsPage data={catalog} user={admin} onSessionExpired={expire} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit Worker' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    load = 200;
    await userEvent.click(screen.getByRole('button', { name: 'Edit Worker' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Worker' });
    await waitFor(() => expect(within(dialog).getByLabelText('Instructions')).toHaveValue('Body'));
    expect(within(dialog).getByText('No earlier versions.')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('What it does'), 'Executes.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save agent' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('temporarily unavailable');
    save = 400;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save agent' }));
    await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('x'));
    save = 401;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save agent' }));
    await waitFor(() => expect(expire).toHaveBeenCalledTimes(1));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    load = 401;
    await userEvent.click(screen.getByRole('button', { name: 'Edit CEO' }));
    await waitFor(() => expect(expire).toHaveBeenCalledTimes(2));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Worker' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete agent' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Delete Worker?' })).getByRole('button', { name: 'Delete agent' }));
    await waitFor(() => expect(expire).toHaveBeenCalledTimes(3));
  });

  it('drops an unfinished definition load when the editor closes', async () => {
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn((_path: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))));
    render(<AgentsPage data={catalog} user={admin} onSessionExpired={expire} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit CEO' }));
    expect(screen.getByText('Loading the current instructions…')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(expire).not.toHaveBeenCalled();
  });

  it('starts new agents as primary when the organization has none and says when it has no agents', async () => {
    vi.stubGlobal('fetch', vi.fn());
    const view = render(<AgentsPage data={{ ...catalog, agents: [] }} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.getByText('No agents yet.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'New agent' }));
    expect(within(screen.getByRole('dialog', { name: 'New agent' })).getByLabelText('Reports to')).toHaveTextContent('Nobody (primary agent');
    view.unmount();
  });
});
