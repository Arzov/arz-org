// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AgentsPage } from '../../apps/web/src/Agents.tsx';
import { choose } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const catalog = {
  organization: { key: 'arzov', name: 'Arzov' }, revision: 'r', projects: [],
  skills: [{ key: 'arzov/arz-str-sdd', name: 'arz-str-sdd', description: 'Specification-driven delivery' }, { key: 'arzov/arz-dsn-impeccable', name: 'arz-dsn-impeccable', description: 'UI review' }],
  agents: [
    { key: 'ceo', name: 'CEO', role: 'ceo', description: 'Plans and delegates.', skills: ['arzov/arz-str-sdd', 'arzov/arz-str-missing'] },
    { key: 'worker', name: 'Worker', role: 'general', reportsTo: 'ceo' },
  ],
};
const admin = { id: 'u1', email: 'admin@arzov.local', role: 'admin' as const, mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-arzov', key: 'arzov', name: 'Arzov' }, organizations: [{ id: 'org-arzov', key: 'arzov', name: 'Arzov', role: 'admin' as const }] };
const task = { id: 't1', identifier: 'ARZ-7', title: 'Agent change', status: 'in_review' };
const posted = (mock: ReturnType<typeof vi.fn>) => mock.mock.calls.filter(([url]) => url === '/api/agents/proposals').map(([, init]) => JSON.parse(String((init as RequestInit).body)));

describe('agents page', () => {
  it('shows what each agent does and proposes an edit as a task in review', async () => {
    const fetchMock = vi.fn(async (path: string) => path === '/api/agents/ceo' ? json({ agent: catalog.agents[0], instructions: '# CEO\n\nPlan.' }) : json({ task }, 201));
    vi.stubGlobal('fetch', fetchMock);
    render(<AgentsPage data={catalog} user={admin} onSessionExpired={vi.fn()} />);
    expect(screen.getByText('Plans and delegates.')).toBeInTheDocument();
    expect(screen.getByText('No description yet.')).toBeInTheDocument();
    expect(screen.getByText('Primary')).toBeInTheDocument();
    expect(screen.getByText('Reports to CEO')).toBeInTheDocument();
    expect(screen.getByText('arz-str-sdd')).toHaveAttribute('title', 'Specification-driven delivery');
    expect(screen.getByText('arzov/arz-str-missing')).toBeInTheDocument();
    expect(screen.queryByText(/claude|codex|opencode/i)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Edit CEO' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit CEO' });
    await waitFor(() => expect(within(dialog).getByLabelText('Instructions (AGENTS.md)')).toHaveValue('# CEO\n\nPlan.'));
    expect(within(dialog).getByLabelText('Key')).toBeDisabled();
    await userEvent.clear(within(dialog).getByLabelText('What it does'));
    await userEvent.type(within(dialog).getByLabelText('What it does'), 'Plans, delegates and reports.');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'arz-dsn-impeccable' }));
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'arz-str-sdd' }));
    await userEvent.type(within(dialog).getByLabelText('Why (optional)'), 'Clearer brief');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit for review' }));
    expect(posted(fetchMock)).toEqual([{ key: 'ceo', name: 'CEO', description: 'Plans, delegates and reports.', skills: ['arzov/arz-str-missing', 'arzov/arz-dsn-impeccable'], instructions: '# CEO\n\nPlan.', rationale: 'Clearer brief', baseKey: 'ceo', reportsTo: null }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Proposal ARZ-7 is waiting for review. Approve it from Tasks when ready.');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('draws the organization chart: subagents nested under the agent they report to, orphans as roots', async () => {
    const team = { ...catalog, agents: [...catalog.agents, { key: 'designer', name: 'Designer', role: 'general', reportsTo: 'worker' }, { key: 'scout', name: 'Scout', role: 'general', reportsTo: 'ceo' }, { key: 'stray', name: 'Stray', role: 'general', reportsTo: 'gone' }] };
    vi.stubGlobal('fetch', vi.fn());
    render(<AgentsPage data={team} user={admin} onSessionExpired={vi.fn()} />);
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

  it('proposes a new subagent with a derived key and explains conflicts and the review path to collaborators', async () => {
    let conflict = true;
    const fetchMock = vi.fn(async () => { if (conflict) { conflict = false; return json({ error: 'exists' }, 409); } return json({ task }, 201); });
    vi.stubGlobal('fetch', fetchMock);
    render(<AgentsPage data={catalog} user={{ ...admin, role: 'collaborator' }} onSessionExpired={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'New agent' }));
    const dialog = screen.getByRole('dialog', { name: 'New agent' });
    expect(within(dialog).getByRole('button', { name: 'Submit for review' })).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Diseño UX');
    expect(within(dialog).getByLabelText('Key')).toHaveValue('diseno-ux');
    expect(within(dialog).getByLabelText('Reports to')).toHaveTextContent('CEO (subagent');
    await choose(userEvent, within(dialog).getByLabelText('Reports to'), 'Nobody (primary agent, available in Chat)');
    await userEvent.type(within(dialog).getByLabelText('What it does'), 'Reviews screens.');
    await userEvent.type(within(dialog).getByLabelText('Instructions (AGENTS.md)'), 'Review UI.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit for review' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('already exists');
    await userEvent.clear(within(dialog).getByLabelText('Key'));
    await userEvent.type(within(dialog).getByLabelText('Key'), 'UX Lead');
    await userEvent.type(within(dialog).getByLabelText('Name'), '!');
    expect(within(dialog).getByLabelText('Key')).toHaveValue('ux-lead');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit for review' }));
    expect(posted(fetchMock)[1]).toMatchObject({ key: 'ux-lead', name: 'Diseño UX!', reportsTo: null, skills: [] });
    expect(posted(fetchMock)[1]).not.toHaveProperty('baseKey');
    expect(await screen.findByRole('status')).toHaveTextContent('An administrator will approve or cancel it.');
  });

  it('reports rejected proposals, unreadable instructions and expired sessions', async () => {
    let instructions = 500;
    let proposal = 400;
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path.startsWith('/api/agents/proposals') ? json({ error: 'x' }, proposal) : instructions === 200 ? json({ instructions: 'Body' }) : json({ error: 'x' }, instructions)));
    render(<AgentsPage data={catalog} user={admin} onSessionExpired={expire} />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit Worker' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable|Unable to load the current instructions/);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    instructions = 200;
    await userEvent.click(screen.getByRole('button', { name: 'Edit Worker' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Worker' });
    await waitFor(() => expect(within(dialog).getByLabelText('Instructions (AGENTS.md)')).toHaveValue('Body'));
    await userEvent.type(within(dialog).getByLabelText('What it does'), 'Executes.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit for review' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Check the key, manager and skills');
    proposal = 500;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit for review' }));
    await waitFor(() => expect(within(dialog).getByRole('alert')).not.toHaveTextContent('Check the key'));
    proposal = 401;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit for review' }));
    await waitFor(() => expect(expire).toHaveBeenCalledTimes(1));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    instructions = 401;
    await userEvent.click(screen.getByRole('button', { name: 'Edit CEO' }));
    await waitFor(() => expect(expire).toHaveBeenCalledTimes(2));
  });
});
