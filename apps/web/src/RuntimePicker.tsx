import { Bot, Cpu, Gauge, Sparkles } from 'lucide-react';
import { HARNESSES, type Harness, type RuntimeOption } from '../../../packages/domain/src/runtimes';
import { Select } from './ui/Select';
import type { CatalogData } from './Catalog';

export interface RuntimeChoice { agentKey: string; harness: Harness | ''; model: string; effort: string }
type Agents = CatalogData['agents'];

const primaryAgents = (agents: Agents) => agents.filter(agent => !agent.reportsTo);
function offeredFor(agents: Agents, runtimes: RuntimeOption[], agentKey: string) {
  const agent = agents.find(entry => entry.key === agentKey);
  return runtimes.filter(runtime => ((agent?.profiles ?? HARNESSES) as readonly string[]).includes(runtime.harness));
}

/** First primary agent on its first usable (installed and connected) runtime and model. */
const usable = (entry: RuntimeOption) => entry.installed && entry.connected;
export function defaultChoice(agents: Agents, runtimes: RuntimeOption[]): RuntimeChoice {
  const agentKey = primaryAgents(agents)[0]?.key ?? '';
  const runtime = offeredFor(agents, runtimes, agentKey).find(usable);
  return { agentKey, harness: runtime?.harness ?? '', model: runtime?.models[0]?.id ?? '', effort: '' };
}

/** Agent (primary only), runtime, model and effort; usable when starting a session and on every message. */
export function RuntimePicker({ agents, runtimes, value, onChange, idPrefix }: {
  agents: Agents; runtimes: RuntimeOption[]; value: RuntimeChoice; onChange: (choice: RuntimeChoice) => void; idPrefix: string;
}) {
  const primary = primaryAgents(agents);
  const offered = offeredFor(agents, runtimes, value.agentKey);
  const listed = offered.find(entry => entry.harness === value.harness)?.models ?? [];
  // A session's previous model stays selectable even if the runtime no longer lists it.
  const models = value.model && !listed.some(entry => entry.id === value.model) ? [{ id: value.model, label: value.model, efforts: [] as string[] }, ...listed] : listed;
  const efforts = [...new Set([...(models.find(entry => entry.id === value.model)?.efforts ?? []), ...(value.effort ? [value.effort] : [])])];

  function chooseRuntime(harness: Harness | '', agentKey = value.agentKey) {
    const first = runtimes.find(entry => entry.harness === harness)?.models[0];
    onChange({ agentKey, harness, model: first?.id ?? '', effort: '' });
  }
  function chooseAgent(agentKey: string) {
    const next = offeredFor(agents, runtimes, agentKey);
    if (next.some(entry => entry.harness === value.harness)) onChange({ ...value, agentKey });
    else chooseRuntime(next.find(usable)?.harness ?? '', agentKey);
  }

  return <div className="runtime-picker">
    <label className="sr-only" htmlFor={`${idPrefix}-agent`}>Agent</label>
    <Select id={`${idPrefix}-agent`} compact icon={Bot} value={value.agentKey} onChange={chooseAgent} options={primary.map(agent => ({ value: agent.key, label: agent.name }))} />
    <label className="sr-only" htmlFor={`${idPrefix}-runtime`}>Runtime</label>
    <Select id={`${idPrefix}-runtime`} compact icon={Cpu} value={value.harness} onChange={next => chooseRuntime(next as Harness)}
      options={offered.map(entry => ({ value: entry.harness, label: `${entry.name}${!entry.installed ? ' (not installed)' : !entry.connected ? ' (connect in My connections)' : ''}`, disabled: !entry.installed || !entry.connected }))} />
    <label className="sr-only" htmlFor={`${idPrefix}-model`}>Model</label>
    <Select id={`${idPrefix}-model`} compact icon={Sparkles} value={value.model} onChange={model => onChange({ ...value, model, effort: '' })} options={models.map(entry => ({ value: entry.id, label: entry.label }))} />
    <label className="sr-only" htmlFor={`${idPrefix}-effort`}>Effort</label>
    <Select id={`${idPrefix}-effort`} compact icon={Gauge} value={value.effort} onChange={effort => onChange({ ...value, effort })} options={[{ value: '', label: 'Auto effort' }, ...efforts.map(entry => ({ value: entry, label: entry }))]} />
  </div>;
}
