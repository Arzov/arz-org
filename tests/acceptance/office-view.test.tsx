// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { describe as describeAgent, intentFor } from '../../apps/web/src/office/behavior.ts';
import { findPath } from '../../apps/web/src/office/path.ts';
import { buildLayout, deskOrder, FACE, walkable } from '../../apps/web/src/office/layout.ts';
import { OfficeView } from '../../apps/web/src/office/OfficeView.tsx';
import { CanvasGesture } from '../../apps/web/src/ui/CanvasGesture.ts';
import { avatars, assignAvatars } from '../../apps/web/src/office/avatars.ts';
import { json } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const team = [{ key: 'ceo', name: 'CEO' }, { key: 'designer', name: 'Designer', reportsTo: 'ceo' }, { key: 'writer', name: 'Writer', reportsTo: 'ceo' }, { key: 'ops', name: 'Ops' }];

it('gives every agent a desk, primaries first with their team, and keeps seats and lounge spots reachable', () => {
  expect(deskOrder(team).map(entry => [entry.key, entry.lead])).toEqual([['ceo', true], ['designer', false], ['writer', false], ['ops', true]]);
  const layout = buildLayout(team);
  expect([...layout.desks.keys()]).toEqual(['ceo', 'designer', 'writer', 'ops']);
  const seats = [...layout.desks.values()].map(desk => desk.seat);
  expect(new Set(seats.map(seat => seat.join(','))).size).toBe(seats.length);
  for (const [x, y] of seats) expect(walkable(layout, x, y)).toBe(true);
  // From the first seat, every other seat, waiting spot and idle spot can be walked to.
  const from = seats[0]!;
  for (const target of [...seats.slice(1), ...layout.approval, ...layout.idle.map(spot => spot.at)])
    expect(findPath(layout.cols, layout.rows, (x, y) => walkable(layout, x, y), from, target), `path to ${target}`).not.toBeNull();
  // A big team still fits.
  const many = Array.from({ length: 23 }, (_, index) => ({ key: `a${index}`, reportsTo: index ? 'a0' : null }));
  expect(buildLayout(many).desks.size).toBe(23);
});

it.each([1, 4, 7, 23])('keeps %i agents facing into the open studio and leaves the lounge and board accessible', count => {
  const layout = buildLayout(Array.from({ length: count }, (_, i) => ({ key: String(i) })));
  const seats = [...layout.desks.values()].map(desk => desk.seat);
  for (const desk of layout.desks.values()) {
    expect(Math.cos(desk.face - Math.PI / 4)).toBeGreaterThan(0);
    expect(desk.seat).not.toContain(0);
    expect(walkable(layout, ...desk.seat)).toBe(true);
  }
  expect(layout.objects.find(item => item.kind === 'sofa')?.face).toBe(FACE.right);
  const places = [...seats, ...layout.approval, ...layout.idle.map(spot => spot.at)];
  expect(new Set(places.map(place => place.join(','))).size).toBe(places.length);
  for (const place of places)
    expect(findPath(layout.cols, layout.rows, (x, y) => walkable(layout, x, y), seats[0]!, place)).not.toBeNull();
});

it('zooms around the two fingers, then resumes a one-finger pan without selecting an agent', () => {
  const gesture = new CanvasGesture();
  gesture.start(1, 80, 120);
  gesture.start(2, 160, 120);
  expect(gesture.move(2, 240, 120)).toEqual({ from: [120, 120], to: [160, 120], scale: 2 });
  expect(gesture.move(1, 160, 120)?.scale).toBe(0.5);
  expect(gesture.end(2)).toBe(false);
  expect(gesture.move(1, 156, 125)).toEqual({ from: [160, 120], to: [156, 125], scale: 1 });
  expect(gesture.end(1)).toBe(false);
  gesture.start(3, 40, 12);
  gesture.move(3, 41, 13);
  expect(gesture.end(3)).toBe(true);
  expect(gesture.end(3)).toBe(false);
});

it('retains appearances when the team changes and exhausts the wardrobe before repeating', () => {
  const keys = Array.from({ length: 48 }, (_, index) => `agent-${index}`);
  const initial = assignAvatars(keys);
  expect(new Set([...initial.values()].map(i => JSON.stringify(avatars[i]))).size).toBe(48);
  const replaced = assignAvatars(['new', ...keys.slice(1).reverse()], initial);
  expect(replaced.get('new')).toBe(initial.get(keys[0]));
  for (const key of keys.slice(1)) expect(replaced.get(key)).toBe(initial.get(key));
  const expanded = assignAvatars([...keys, 'extra'], initial);
  expect(avatars[expanded.get('extra')!]).toBeDefined();
  for (const key of keys) expect(expanded.get(key)).toBe(initial.get(key));
});

it('adds furnished break areas and leaves a route and a distinct waiting spot for every agent', () => {
  const large = buildLayout(Array.from({ length: 52 }, (_, i) => ({ key: String(i) })));
  expect(large.objects.filter(o => o.kind === 'sofa').length).toBeGreaterThan(1);
  expect(large.objects.filter(o => o.kind === 'bar').length).toBeGreaterThan(1);
  const seats = [...large.desks.values()].map(d => d.seat);
  expect(new Set(large.approval.map(p => p.join(','))).size).toBeGreaterThanOrEqual(seats.length);
  const from = seats[0]!;
  for (const place of [...seats, ...large.approval, ...large.idle.map(p => p.at)])
    expect(findPath(large.cols, large.rows, (x, y) => walkable(large, x, y), from, place)).not.toBeNull();
});

it('never removes floor space or a break area when adding another agent', () => {
  let previous = buildLayout([]);
  for (let count = 1; count <= 100; count++) {
    const next = buildLayout(Array.from({ length: count }, (_, i) => ({ key: String(i) })));
    expect(next.rows).toBeGreaterThanOrEqual(previous.rows);
    expect(next.cols).toBeGreaterThanOrEqual(previous.cols);
    expect(next.idle.length).toBeGreaterThanOrEqual(previous.idle.length);
    previous = next;
  }
});

it('finds a path around blocked tiles without cutting corners', () => {
  const blocked = new Set(['1,0', '1,1']);
  const path = findPath(3, 3, (x, y) => !blocked.has(`${x},${y}`), [0, 0], [2, 0])!;
  expect(path.at(-1)).toEqual([2, 0]);
  expect(path.some(([x, y]) => blocked.has(`${x},${y}`))).toBe(false);
  expect(findPath(3, 1, (x) => x !== 1, [0, 0], [2, 0])).toBeNull();
});

it('sends each state where it belongs and says it in words', () => {
  const layout = buildLayout(team);
  const seat = layout.desks.get('designer')!.seat;
  expect(intentFor('working', layout, 'designer')).toEqual({ target: seat, pose: 'sit', effect: 'type', wander: false });
  expect(intentFor('waiting', layout, 'designer', 1)).toMatchObject({ target: layout.approval[1], effect: 'hand' });
  expect(intentFor('stuck', layout, 'designer')).toMatchObject({ target: seat, effect: 'sweat' });
  expect(intentFor('idle', layout, 'designer')).toMatchObject({ wander: true });
  const name = (key: string) => team.find(agent => agent.key === key)!.name;
  expect(describeAgent({ key: 'ceo', state: 'working', sessions: [{ id: 's', title: 'T', state: 'working', step: 'Read a.ts', since: '', delegatingTo: ['designer'] }] }, name)).toBe('Delegating to Designer');
  expect(describeAgent({ key: 'ceo', state: 'working', sessions: [{ id: 's', title: 'T', state: 'working', step: 'Read a.ts', since: '' }] }, name)).toBe('Read a.ts');
  expect(describeAgent(undefined, name)).toBe('Idle');
});

it('lists what each agent does from your chats, and opens the chat of the one you pick', async () => {
  const fetchMock = vi.fn(async (path: string) => path === '/api/office' ? json({ updatedAt: '2026-12-16T12:00:00Z', agents: [
    { key: 'ceo', state: 'waiting', sessions: [{ id: 's1', title: 'Release notes', state: 'waiting', step: 'Waiting for your approval', since: '2026-12-16T12:00:00Z' }] },
    { key: 'designer', state: 'working', sessions: [{ id: 's2', title: 'Landing page', state: 'working', step: 'Workspace · npm run build', since: '2026-12-16T11:59:00Z' }] },
    { key: 'writer', state: 'idle', sessions: [] }, { key: 'ops', state: 'idle', sessions: [] },
  ] }) : json({ error: 'not found' }, 404));
  vi.stubGlobal('fetch', fetchMock);
  const onOpenChat = vi.fn();
  render(<OfficeView organization="ORG" agents={team} onOpenChat={onOpenChat} onSessionExpired={vi.fn()} />);
  const list = await screen.findByRole('list', { name: 'What each agent is doing' });
  await waitFor(() => expect(within(list).getByText(/Needs you · Waiting for your approval/)).toBeInTheDocument());
  expect(within(list).getByText(/Working · Workspace · npm run build/)).toBeInTheDocument();
  expect(screen.getByText('Needs you 1')).toBeInTheDocument();
  expect(screen.getByText('Idle 2')).toBeInTheDocument();
  await userEvent.click(within(list).getByRole('button', { name: 'Designer' }));
  const panel = screen.getByRole('complementary', { name: 'Designer in the office' });
  expect(within(panel).getByText('Landing page')).toBeInTheDocument();
  await userEvent.click(within(panel).getByRole('button', { name: 'Open chat' }));
  expect(onOpenChat).toHaveBeenCalledWith('s2');
  await userEvent.click(within(panel).getByRole('button', { name: 'Close agent details' }));
  expect(screen.queryByRole('complementary')).toBeNull();
  expect(fetchMock).toHaveBeenCalledWith('/api/office', expect.anything());
});
