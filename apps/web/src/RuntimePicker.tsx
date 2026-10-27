import { HARNESSES, type Harness, type RuntimeOption } from '../../../packages/domain/src/runtimes';
import type { CatalogData } from './Catalog';

export interface RuntimeChoice { agentKey: string; harness: Harness | ''; model: string; effort: string }
type Agents = CatalogData['agents'];

const primaryAgents = (agents: Agents) => agents.filter(agent => !agent.reportsTo);
function offeredFor(agents: Agents, runtimes: RuntimeOption[], agentKey: string) {
  const agent = agents.find(entry => entry.key === agentKey);
  return runtimes.filter(runtime => ((agent?.profiles ?? HARNESSES) as readonly string[]).includes(runtime.harness));
}

/** First primary agent on its first installed runtime and model. */
export function defaultChoice(agents: Agents, runtimes: RuntimeOption[]): RuntimeChoice {
  const agentKey = primaryAgents(agents)[0]?.key ?? '';
  const runtime = offeredFor(agents, runtimes, agentKey).find(entry => entry.installed);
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
    else chooseRuntime(next.find(entry => entry.installed)?.harness ?? '', agentKey);
  }

  return <div className="runtime-picker">
    <div><label htmlFor={`${idPrefix}-agent`}>Agent</label>
      <select id={`${idPrefix}-agent`} value={value.agentKey} onChange={event => chooseAgent(event.target.value)}>
        {primary.map(agent => <option key={agent.key} value={agent.key}>{agent.name}</option>)}
      </select></div>
    <div><label htmlFor={`${idPrefix}-runtime`}>Runtime</label>
      <select id={`${idPrefix}-runtime`} value={value.harness} onChange={event => chooseRuntime(event.target.value as Harness)}>
        {offered.map(entry => <option key={entry.harness} value={entry.harness} disabled={!entry.installed}>
          {entry.name}{!entry.installed ? ' (not installed)' : !entry.connected ? ' (not connected)' : ''}</option>)}
      </select></div>
    <div><label htmlFor={`${idPrefix}-model`}>Model</label>
      <select id={`${idPrefix}-model`} value={value.model} onChange={event => onChange({ ...value, model: event.target.value, effort: '' })}>
        {models.map(entry => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
      </select></div>
    <div><label htmlFor={`${idPrefix}-effort`}>Effort</label>
      <select id={`${idPrefix}-effort`} value={value.effort} onChange={event => onChange({ ...value, effort: event.target.value })}>
        <option value="">Default</option>
        {efforts.map(entry => <option key={entry} value={entry}>{entry}</option>)}
      </select></div>
  </div>;
}
