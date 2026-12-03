// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CatalogData } from '../../apps/web/src/Catalog.tsx';
import { SkillsPage } from '../../apps/web/src/Skills.tsx';
import { filesProblem, formatBytes, nameProblem, pathProblem } from '../../apps/web/src/skillFiles.ts';
import { choose, json, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const builtin = { id: 'builtin:org-tasks', key: 'org-tasks', name: 'org-tasks', description: 'Task tools', scope: 'builtin' as const, version: 1 };
const sdd = { id: 's-sdd', key: 'sdd', name: 'sdd', description: 'Specification-driven delivery', scope: 'organization' as const, version: 2 };
const notes = { id: 's-notes', key: 'my-notes', name: 'my-notes', description: 'Private notes', scope: 'personal' as const, ownerId: 'u1', version: 1 };
const pending = { id: 's-pending', key: 'draft-review', name: 'draft-review', scope: 'personal' as const, ownerId: 'u1', version: 1, pendingTask: 'ORG-7' };
const shared = { id: 's-shared', key: 'shared-notes', name: 'shared-notes', description: 'Already shared', scope: 'personal' as const, ownerId: 'u1', version: 2, publishedTo: 's-sdd' };
const catalog: CatalogData = { organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, revision: 'r', projects: [], agents: [], skills: [builtin, sdd, notes, pending, shared] };
const admin = { id: 'u1', email: 'admin@aurora.local', role: 'admin' as const, mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, organizations: [{ id: 'org-aurora', key: 'AUR', name: 'Aurora', role: 'admin' as const }] };
const collaborator = { ...admin, role: 'collaborator' as const };
const versions = [{ number: 2, authorName: 'Ada Admin', note: 'Tighter steps', createdAt: '2026-10-20T10:00:00Z', task: 'ORG-3' }];
type Route = (path: string, init?: RequestInit) => Response | undefined;
function server(route: Route = () => undefined) {
  // The pending-publications panel reads its own list on mount; tests here only count the page's own calls.
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => path === '/api/publications' ? json({ publications: [] }) : route(path, init) ?? json({ error: 'Not found' }, 404));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
const own = (mock: ReturnType<typeof vi.fn>) => mock.mock.calls.filter(([path]) => path !== '/api/publications');
const tab = (name: RegExp) => screen.getByRole('tab', { name });
async function act(skill: string, action: string) {
  await userEvent.click(screen.getByRole('button', { name: `Actions for ${skill}` }));
  await userEvent.click(await screen.findByRole('menuitem', { name: action }));
}

describe('skill file rules', () => {
  it('validates names, paths, counts and sizes like the server does', () => {
    expect(nameProblem('release-notes')).toBe('');
    expect(nameProblem('r')).toMatch(/2 to 64/);
    expect(nameProblem('org-tasks')).toMatch(/reserved/);
    for (const path of ['../x.md', '.hidden', 'a//b', '/abs', 'a/.b', 'a b.md', '']) expect(pathProblem(path)).not.toBe('');
    expect(pathProblem('references/check_list-1.md')).toBe('');
    const file = (path: string, size = 1) => ({ path, content: 'x'.repeat(size) });
    expect(filesProblem([file('SKILL.md')])).toBe('');
    expect(filesProblem([file('SKILL.md', 100_000)])).toBe('');
    expect(filesProblem([file('SKILL.md', 100_001)])).toMatch(/100 KB/);
    expect(filesProblem([file('README.md')])).toMatch(/SKILL.md/);
    expect(filesProblem([file('SKILL.md'), file('a.md'), file('a.md')])).toMatch(/twice/);
    expect(filesProblem([file('SKILL.md'), file('references'), file('references/a.md')])).toMatch(/conflict|ancestor/i);
    expect(filesProblem([file('SKILL.md'), file('A.md'), file('a.md')])).toMatch(/conflict/i);
    expect(filesProblem([{ path: 'SKILL.md', content: ' ' }])).not.toBe('');
    expect(filesProblem([file('SKILL.md'), file('../a.md')])).toMatch(/\.\.\/a\.md/);
    expect(filesProblem(Array.from({ length: 101 }, (_, index) => file(index ? `f${index}.md` : 'SKILL.md')))).toMatch(/100 files/);
    expect(filesProblem([file('SKILL.md', 100 * 1024 + 1)])).toMatch(/SKILL.md is larger than 100 KB/);
    expect(filesProblem(Array.from({ length: 11 }, (_, index) => file(index ? `f${index}.md` : 'SKILL.md', 100_000)))).toMatch(/1 MB/);
    expect([formatBytes(512), formatBytes(1536), formatBytes(1024 * 1024)]).toEqual(['512 B', '1.5 KB', '1.0 MB']);
  });
});

describe('skills page', () => {
  it.each([undefined, 0])('blocks updates without a usable loaded skill version %s', async (version) => {
    const fetchMock = server(() => json({ skill: { ...sdd, description: undefined, version }, files: { 'SKILL.md': '# Current' }, versions: [] }));
    render(<SkillsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    await act('sdd', 'Edit');
    await waitFor(() => expect(screen.getByLabelText('SKILL.md')).toHaveValue('# Current'));
    expect(screen.getByLabelText('Description')).toHaveValue('');
    await userEvent.type(screen.getByLabelText('Description'), 'Draft description.');
    const save = screen.getByRole('button', { name: 'Save skill' });
    expect(save).toBeDisabled();
    fireEvent.submit(save.closest('form')!);
    expect(own(fetchMock)).toHaveLength(1);
  });

  it('separates organization, personal and built-in skills and shows read-only built-in details', async () => {
    const fetchMock = server(path => path === '/api/skills/builtin%3Aorg-tasks'
      ? json({ skill: builtin, files: { 'SKILL.md': '# Task tools\n\nUse them.', 'references/statuses.md': 'Backlog, Todo' }, versions: [] }) : undefined);
    render(<SkillsPage data={catalog} user={collaborator} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    expect(tab(/^Organization/)).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: 'sdd' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'my-notes' })).toBeNull();
    await userEvent.click(tab(/^Mine/));
    expect(screen.getByRole('button', { name: 'my-notes' })).toBeInTheDocument();
    expect(screen.getByText('In review · ORG-7')).toBeInTheDocument();
    expect(screen.getByText('Published')).toBeInTheDocument();
    await userEvent.click(tab(/^Built-in/));
    expect(screen.getByText('Always active')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions for org-tasks' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'org-tasks' }));
    const dialog = screen.getByRole('dialog', { name: 'org-tasks' });
    expect(await within(dialog).findByRole('heading', { name: 'Task tools' })).toBeInTheDocument();
    expect(within(dialog).getByText('references/statuses.md')).toBeInTheDocument();
    expect(within(dialog).getByText(/Ships with the app/)).toBeInTheDocument();
    expect(within(dialog).getByText('No earlier versions.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Edit/ })).toBeNull();
    expect(own(fetchMock)).toHaveLength(1);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close org-tasks' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lets a collaborator create a personal skill with reference files', async () => {
    const fetchMock = server(path => path === '/api/skills' ? json({ skill: { ...notes, id: 's-new', name: 'release-notes' } }, 201) : undefined);
    const changed = vi.fn();
    render(<SkillsPage data={catalog} user={collaborator} onSessionExpired={vi.fn()} onChanged={changed} />);
    await userEvent.click(screen.getByRole('button', { name: 'New skill' }));
    const dialog = screen.getByRole('dialog', { name: 'New skill' });
    expect(within(dialog).queryByLabelText('Visibility')).toBeNull();
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Release Notes');
    expect(within(dialog).getByLabelText('Name')).toHaveValue('release-notes');
    await userEvent.type(within(dialog).getByLabelText('Description'), 'Drafts release notes.');
    const body = within(dialog).getByLabelText('SKILL.md');
    await userEvent.clear(body);
    await userEvent.type(body, '# Release notes{enter}{enter}Summarize merged work.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Preview' }));
    expect(within(dialog).getByRole('heading', { name: 'Release notes' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Edit' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add file' }));
    const path = within(dialog).getByLabelText('Path of file 2');
    expect(path).toHaveValue('references/file-2.md');
    await userEvent.clear(path);
    await userEvent.type(path, 'references/checklist.md');
    await userEvent.type(within(dialog).getByLabelText('Content of references/checklist.md'), '- [[ ] Links');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add file' }));
    expect(within(dialog).getByText(/3 files/)).toBeInTheDocument();
    // Removing the file being edited closes its editor.
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove references/file-3.md' }));
    expect(within(dialog).queryByLabelText(/^Content of/)).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add file' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add file' }));
    // Removing an earlier file keeps the same file open.
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove references/file-3.md' }));
    expect(within(dialog).getByLabelText('Content of references/file-4.md')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Edit references/checklist.md' }));
    // Removing a later file keeps the open one too.
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove references/file-4.md' }));
    expect(within(dialog).getByRole('button', { name: 'Edit references/checklist.md' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(dialog).getByText(/2 files · .* of 1 MB/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save skill' }));
    expect(sent(fetchMock, '/api/skills')).toEqual([{ name: 'release-notes', description: 'Drafts release notes.', files: { 'SKILL.md': '# Release notes\n\nSummarize merged work.', 'references/checklist.md': '- [ ] Links' } }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Personal skill created. Only you can use it until you publish it.');
    expect(changed).toHaveBeenCalledTimes(1);
    expect(tab(/^Mine/)).toHaveAttribute('aria-selected', 'true');
  });

  it('blocks invalid names and files before sending them', async () => {
    const fetchMock = server();
    render(<SkillsPage data={catalog} user={collaborator} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'New skill' }));
    const dialog = screen.getByRole('dialog', { name: 'New skill' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'org-copy');
    await userEvent.type(within(dialog).getByLabelText('Description'), 'Copy.');
    expect(within(dialog).getByText(/reserved for built-in skills/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Save skill' })).toBeDisabled();
    await userEvent.clear(within(dialog).getByLabelText('Name'));
    await userEvent.type(within(dialog).getByLabelText('Name'), 'copy');
    expect(within(dialog).getByRole('button', { name: 'Save skill' })).toBeEnabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add file' }));
    fireEvent.change(within(dialog).getByLabelText('Path of file 2'), { target: { value: '../secrets' } });
    expect(within(dialog).getByText(/\.\.\/secrets is not a valid path/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Save skill' })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Path of file 2'), { target: { value: 'big.md' } });
    fireEvent.change(within(dialog).getByLabelText('Content of big.md'), { target: { value: 'x'.repeat(100 * 1024 + 1) } });
    expect(within(dialog).getByText(/big.md is larger than 100 KB/)).toBeInTheDocument();
    fireEvent.submit(within(dialog).getByRole('button', { name: 'Save skill' }).closest('form')!);
    expect(own(fetchMock)).toHaveLength(0);
    fireEvent.change(within(dialog).getByLabelText('Content of big.md'), { target: { value: 'Small.' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save skill' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Not found');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('publishes personal skills: proposals for collaborators, immediate for admins', async () => {
    let status = 202;
    const fetchMock = server(path => path.endsWith('/publish')
      ? status === 202 ? json({ task: { identifier: 'ORG-8' } }, 202)
        : status === 200 ? json({ skill: sdd, task: { identifier: 'ORG-9' } })
          : json({ error: 'A publication is already pending.' }, status)
      : undefined);
    const changed = vi.fn();
    const view = render(<SkillsPage data={catalog} user={collaborator} onSessionExpired={vi.fn()} onChanged={changed} />);
    await userEvent.click(tab(/^Mine/));
    await act('my-notes', 'Publish to organization');
    expect(await screen.findByRole('status')).toHaveTextContent('Proposed as ORG-8. An admin will review it.');
    expect(sent(fetchMock, '/api/skills/s-notes/publish')).toEqual([{}]);
    await userEvent.click(screen.getByRole('button', { name: 'Actions for draft-review' }));
    expect(await screen.findByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Publish to organization' })).toBeNull();
    await userEvent.keyboard('{Escape}');
    status = 409;
    await act('my-notes', 'Publish to organization');
    expect(await screen.findByRole('alert')).toHaveTextContent('A publication is already pending.');
    view.unmount();
    status = 200;
    render(<SkillsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={changed} />);
    await userEvent.click(tab(/^Mine/));
    await act('shared-notes', 'Publish to organization');
    expect(await screen.findByRole('status')).toHaveTextContent('Published to the organization. Recorded as ORG-9.');
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('proposes a change to an organization skill by forking it into a personal copy', async () => {
    const copy = { ...sdd, id: 's-copy', name: 'sdd-copy', key: 'sdd-copy', scope: 'personal' as const, ownerId: 'u1', version: 1 };
    const fetchMock = server((path, init) => path === '/api/skills/s-sdd/fork' ? json({ skill: copy }, 201)
      : path === '/api/skills/s-copy' && init?.method === 'PUT' ? json({ skill: copy })
        : path === '/api/skills/s-copy' ? json({ skill: copy, files: { 'references/b.md': 'B', 'SKILL.md': '# SDD' }, versions: [] }) : undefined);
    const changed = vi.fn();
    render(<SkillsPage data={catalog} user={collaborator} onSessionExpired={vi.fn()} onChanged={changed} />);
    await userEvent.click(screen.getByRole('button', { name: 'Actions for sdd' }));
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Archive' })).toBeNull();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Propose a change' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit sdd-copy' });
    expect(screen.getByRole('status')).toHaveTextContent('Personal copy created. Edit it, then publish it to propose the change.');
    expect(tab(/^Mine/)).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(within(dialog).getByLabelText('SKILL.md')).toHaveValue('# SDD'));
    expect(within(dialog).getByLabelText('Path of file 2')).toHaveValue('references/b.md');
    expect(within(dialog).getByLabelText('Name')).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText('SKILL.md'), '{enter}More.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save skill' }));
    expect(sent(fetchMock, '/api/skills/s-copy', 'PUT')).toEqual([{ version: 1, description: 'Specification-driven delivery', files: { 'SKILL.md': '# SDD\nMore.', 'references/b.md': 'B' } }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Saved.');
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('uses the loaded skill version and preserves its draft after a conflict', async () => {
    const changed = vi.fn();
    const fetchMock = server((_path, init) => init?.method === 'PUT'
      ? json({ error: 'Definition version conflict' }, 409)
      : json({ skill: { ...sdd, description: 'Current description.', version: 4 }, files: { 'SKILL.md': '# Current content' }, versions: [] }));
    render(<SkillsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={changed} />);
    await act('sdd', 'Edit');
    await waitFor(() => expect(screen.getByLabelText('SKILL.md')).toHaveValue('# Current content'));
    expect(screen.getByLabelText('Description')).toHaveValue('Current description.');
    await userEvent.type(screen.getByLabelText('SKILL.md'), '{enter}My unsaved addition.');
    await userEvent.click(screen.getByRole('button', { name: 'Save skill' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/draft is unchanged.*reload/i);
    expect(screen.getByLabelText('SKILL.md')).toHaveValue('# Current content\nMy unsaved addition.');
    expect(sent(fetchMock, '/api/skills/s-sdd', 'PUT')[0]).toMatchObject({ version: 4, description: 'Current description.' });
    expect(changed).not.toHaveBeenCalled();
  });

  it('lets admins create, edit and archive organization skills with recorded tasks', async () => {
    let archive = 409;
    const fetchMock = server((path, init) => {
      if (path === '/api/skills' && init?.method === 'POST') return json({ skill: sdd, task: { identifier: 'ORG-11' } }, 201);
      if (path === '/api/skills/s-sdd' && init?.method === 'PUT') return json({ skill: sdd, task: { identifier: 'ORG-10' } });
      if (path === '/api/skills/s-sdd' && init?.method === 'DELETE') return archive === 200 ? json({ removed: true, task: { identifier: 'ORG-12' } }) : json({ error: 'Remove it from agents first.' }, archive);
      if (path === '/api/skills/s-sdd') return json({ skill: sdd, files: { 'SKILL.md': '# SDD' }, versions });
      return undefined;
    });
    render(<SkillsPage data={catalog} user={admin} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'sdd' }));
    const details = screen.getByRole('dialog', { name: 'sdd' });
    const history = await within(details).findByRole('list', { name: 'Version history' });
    expect(history).toHaveTextContent('Version 2');
    expect(history).toHaveTextContent('Tighter steps');
    expect(history).toHaveTextContent('ORG-3');
    expect(within(details).getByText('No reference files.')).toBeInTheDocument();
    await userEvent.click(within(details).getByRole('button', { name: 'Close sdd' }));

    await act('sdd', 'Edit');
    const editor = screen.getByRole('dialog', { name: 'Edit sdd' });
    await waitFor(() => expect(within(editor).getByLabelText('SKILL.md')).toHaveValue('# SDD'));
    expect(within(editor).getByText('Saving changes it for every agent that uses it.')).toBeInTheDocument();
    await userEvent.clear(within(editor).getByLabelText('Description'));
    await userEvent.type(within(editor).getByLabelText('Description'), 'Delivery plans.');
    await userEvent.type(within(editor).getByLabelText('Change note (optional)'), 'Shorter');
    await userEvent.click(within(editor).getByRole('button', { name: 'Save skill' }));
    expect(sent(fetchMock, '/api/skills/s-sdd', 'PUT')).toEqual([{ version: 2, description: 'Delivery plans.', files: { 'SKILL.md': '# SDD' }, note: 'Shorter' }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Saved. Recorded as ORG-10.');

    await userEvent.click(screen.getByRole('button', { name: 'New skill' }));
    const creator = screen.getByRole('dialog', { name: 'New skill' });
    await userEvent.type(within(creator).getByLabelText('Name'), 'ops');
    await userEvent.type(within(creator).getByLabelText('Description'), 'Operations.');
    await choose(userEvent, within(creator).getByLabelText('Visibility'), /Organization/);
    await userEvent.click(within(creator).getByRole('button', { name: 'Save skill' }));
    expect(sent(fetchMock, '/api/skills')[0]).toMatchObject({ name: 'ops', scope: 'organization' });
    expect(await screen.findByRole('status')).toHaveTextContent('Saved. Recorded as ORG-11.');
    expect(tab(/^Organization/)).toHaveAttribute('aria-selected', 'true');

    await act('sdd', 'Archive');
    const confirm = screen.getByRole('dialog', { name: 'Archive sdd?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Archive skill' }));
    expect(await within(confirm).findByRole('alert')).toHaveTextContent('Remove it from agents first.');
    archive = 200;
    await userEvent.click(within(confirm).getByRole('button', { name: 'Archive skill' }));
    expect(await screen.findByRole('status')).toHaveTextContent('sdd was archived. Recorded as ORG-12.');
  });

  it('archives a personal skill and reports load failures and expired sessions', async () => {
    let status = 500;
    const expire = vi.fn();
    server((path, init) => path === '/api/skills/s-notes' && init?.method === 'DELETE' ? json({ removed: true }) : json({ error: 'x' }, status));
    render(<SkillsPage data={catalog} user={collaborator} onSessionExpired={expire} onChanged={vi.fn()} />);
    await userEvent.click(tab(/^Mine/));
    await act('my-notes', 'Archive');
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Archive my-notes?' })).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await act('my-notes', 'Archive');
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Archive my-notes?' })).getByRole('button', { name: 'Archive skill' }));
    expect(await screen.findByRole('status')).toHaveTextContent('my-notes was archived.');
    await userEvent.click(screen.getByRole('button', { name: 'my-notes' }));
    expect(await within(screen.getByRole('dialog', { name: 'my-notes' })).findByRole('alert')).toHaveTextContent('temporarily unavailable');
    await userEvent.click(screen.getByRole('button', { name: 'Close my-notes' }));
    await act('my-notes', 'Edit');
    expect(await within(screen.getByRole('dialog', { name: 'Edit my-notes' })).findByRole('alert')).toHaveTextContent('temporarily unavailable');
    expect(within(screen.getByRole('dialog', { name: 'Edit my-notes' })).getByRole('button', { name: 'Save skill' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    status = 401;
    await userEvent.click(screen.getByRole('button', { name: 'my-notes' }));
    await waitFor(() => expect(expire).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getByRole('button', { name: 'Close my-notes' }));
    await act('my-notes', 'Edit');
    await waitFor(() => expect(expire).toHaveBeenCalledTimes(2));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await act('my-notes', 'Publish to organization');
    await waitFor(() => expect(expire).toHaveBeenCalledTimes(3));
    await userEvent.click(tab(/^Organization/));
    await act('sdd', 'Propose a change');
    await waitFor(() => expect(expire).toHaveBeenCalledTimes(4));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('drops an unfinished skill load when its dialog closes', async () => {
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn((_path: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))));
    render(<SkillsPage data={catalog} user={collaborator} onSessionExpired={expire} onChanged={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'sdd' }));
    expect(screen.getByText('Loading the skill…')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close sdd' }));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(expire).not.toHaveBeenCalled();
  });

  it('explains empty sections', async () => {
    vi.stubGlobal('fetch', vi.fn());
    render(<SkillsPage data={{ ...catalog, skills: [] }} user={collaborator} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.getByText('No organization skills yet.')).toBeInTheDocument();
    await userEvent.click(tab(/^Mine/));
    expect(screen.getByText(/You have no personal skills yet/)).toBeInTheDocument();
    await userEvent.click(tab(/^Built-in/));
    expect(screen.getByText('No built-in skills.')).toBeInTheDocument();
  });
});
