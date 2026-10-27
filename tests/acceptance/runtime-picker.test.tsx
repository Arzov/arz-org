// @vitest-environment jsdom
import React, { useState } from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { defaultChoice, RuntimePicker, type RuntimeChoice } from '../../apps/web/src/RuntimePicker.tsx';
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
  it('picks a default, marks disconnected runtimes and keeps an unlisted previous model and effort', () => {
    expect(defaultChoice(agents, runtimes)).toEqual({ agentKey: 'ceo', harness: 'claude', model: 'opus', effort: '' });
    expect(defaultChoice([], [])).toEqual({ agentKey: '', harness: '', model: '', effort: '' });
    render(<Harness initial={{ agentKey: 'ceo', harness: 'claude', model: 'legacy-model', effort: 'max' }} />);
    expect(within(screen.getByLabelText('Agent')).getAllByRole('option').map((option) => option.textContent)).toEqual(['CEO', 'Designer']);
    expect(within(screen.getByLabelText('Runtime')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Claude Code (not connected)', 'Codex']);
    expect(within(screen.getByLabelText('Model')).getAllByRole('option').map((option) => option.textContent)).toEqual(['legacy-model', 'opus']);
    expect(within(screen.getByLabelText('Effort')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Default', 'max']);
  });

  it('keeps the runtime when the new agent supports it and otherwise moves to its first installed runtime', async () => {
    render(<Harness initial={{ agentKey: 'ceo', harness: 'codex', model: 'default', effort: '' }} />);
    await userEvent.selectOptions(screen.getByLabelText('Effort'), 'low');
    expect(output()).toMatchObject({ effort: 'low' });
    await userEvent.selectOptions(screen.getByLabelText('Agent'), 'designer');
    expect(output()).toEqual({ agentKey: 'designer', harness: 'opencode', model: '', effort: '' });
    await userEvent.selectOptions(screen.getByLabelText('Agent'), 'ceo');
    expect(output()).toEqual({ agentKey: 'ceo', harness: 'claude', model: 'opus', effort: '' });
    await userEvent.selectOptions(screen.getByLabelText('Agent'), 'ceo');
    await userEvent.selectOptions(screen.getByLabelText('Model'), 'opus');
    expect(output()).toMatchObject({ agentKey: 'ceo', harness: 'claude', model: 'opus' });
  });
});
