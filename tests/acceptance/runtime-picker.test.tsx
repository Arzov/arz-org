// @vitest-environment jsdom
import React, { useState } from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { defaultChoice, RuntimePicker, type RuntimeChoice } from '../../apps/web/src/RuntimePicker.tsx';
import { choose, optionsOf } from '../ui.ts';
import type { RuntimeOption } from '../../packages/domain/src/runtimes.ts';

afterEach(cleanup);
const runtimes: RuntimeOption[] = [
  { harness: 'claude', name: 'Claude Code', installed: true, connected: false, models: [{ id: 'opus', label: 'opus', efforts: ['high'] }] },
  { harness: 'codex', name: 'Codex', installed: true, connected: true, models: [{ id: 'default', label: 'Default', efforts: ['low'] }] },
  { harness: 'opencode', name: 'OpenCode', installed: true, connected: true, models: [] },
];
const agents = [
  { key: 'ceo', name: 'CEO', role: 'ceo', profiles: ['claude', 'codex'] },
  { key: 'designer', name: 'Designer', role: 'ceo', profiles: ['opencode'] },
  { key: 'worker', name: 'Worker', role: 'general', reportsTo: 'ceo' },
];

function Harness({ initial }: { initial: RuntimeChoice }) {
  const [value, setValue] = useState(initial);
  return <><RuntimePicker agents={agents} runtimes={runtimes} value={value} onChange={setValue} idPrefix="t" /><output>{JSON.stringify(value)}</output></>;
}
const output = (): RuntimeChoice => JSON.parse(document.querySelector('output')!.textContent!);

describe('runtime picker', () => {
  it('picks a connected default, disables disconnected runtimes and keeps an unlisted previous model and effort', async () => {
    expect(defaultChoice(agents, runtimes)).toEqual({ agentKey: 'ceo', harness: 'codex', model: 'default', effort: '' });
    expect(defaultChoice([], [])).toEqual({ agentKey: '', harness: '', model: '', effort: '' });
    render(<Harness initial={{ agentKey: 'ceo', harness: 'claude', model: 'legacy-model', effort: 'max' }} />);
    expect((await optionsOf(userEvent, 'Agent')).labels).toEqual(['CEO', 'Designer']);
    // One grouped list: the previous model stays reachable, and a disconnected provider's models stay visible but disabled.
    expect(await optionsOf(userEvent, 'Model')).toEqual({ labels: ['Legacy Model', 'Opus', 'Default'], disabled: ['Opus'] });
    expect((await optionsOf(userEvent, 'Effort')).labels).toEqual(['Auto effort', 'max']);
  });

  it('searches a long model list by text and still exposes option roles', async () => {
    const many: RuntimeOption[] = [{ harness: 'opencode', name: 'OpenCode', installed: true, connected: true,
      models: ['opencode/big-pickle', 'opencode-go/glm-5.3', 'opencode-go/kimi-k3', 'z.ai/glm-4.6'].map(id => ({ id, label: id, efforts: [] })) }];
    const only = [{ key: 'ceo', name: 'CEO', role: 'ceo', profiles: ['opencode'] }];
    function Local() {
      const [value, setValue] = useState<RuntimeChoice>({ agentKey: 'ceo', harness: 'opencode', model: 'opencode/big-pickle', effort: '' });
      return <><RuntimePicker agents={only} runtimes={many} value={value} onChange={setValue} idPrefix="m" /><output>{JSON.stringify(value)}</output></>;
    }
    render(<Local />);
    await userEvent.click(screen.getByLabelText('Model'));
    const search = await screen.findByRole('combobox', { name: 'Search models' });
    // The model picker keeps the OpenCode providers separated by their model-id prefix.
    expect(screen.getByText('OpenCode Zen')).toBeInTheDocument();
    expect(screen.getByText('OpenCode Go')).toBeInTheDocument();
    expect(screen.getByText('z.ai')).toBeInTheDocument();
    await userEvent.type(search, 'kimi');
    const list = screen.getByRole('listbox', { name: 'Model' });
    expect(within(list).getAllByRole('option').map(option => option.textContent)).toEqual(['Kimi K3']);
    expect(screen.getByText('OpenCode Go')).toBeInTheDocument();
    await userEvent.clear(search);
    await userEvent.type(search, 'z.ai');
    expect(within(screen.getByRole('listbox', { name: 'Model' })).getAllByRole('option').map(option => option.textContent)).toEqual(['Glm 4.6']);
    await userEvent.click(within(screen.getByRole('listbox', { name: 'Model' })).getByRole('option', { name: 'Glm 4.6' }));
    expect(output()).toMatchObject({ model: 'z.ai/glm-4.6' });
  });

  it('keeps the runtime when the new agent supports it and otherwise moves to its first connected runtime', async () => {
    render(<Harness initial={{ agentKey: 'ceo', harness: 'codex', model: 'default', effort: '' }} />);
    await choose(userEvent, 'Effort', 'low');
    expect(output()).toMatchObject({ effort: 'low' });
    await choose(userEvent, 'Agent', 'Designer');
    expect(output()).toEqual({ agentKey: 'designer', harness: 'opencode', model: '', effort: '' });
    await choose(userEvent, 'Agent', 'CEO');
    expect(output()).toEqual({ agentKey: 'ceo', harness: 'codex', model: 'default', effort: '' });
    await choose(userEvent, 'Agent', 'CEO');
    expect(output()).toMatchObject({ agentKey: 'ceo', harness: 'codex' });
  });
});
