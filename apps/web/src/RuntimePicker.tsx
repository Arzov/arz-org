import { Bot, Gauge, Sparkles } from 'lucide-react';
import { HARNESSES, type Harness, type RuntimeOption } from '../../../packages/domain/src/runtimes';
import { Select } from './ui/Select';
import { SearchSelect } from './ui/SearchSelect';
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

const reason = (entry: RuntimeOption) => !entry.installed ? ' (not installed)' : !entry.connected ? ' (connect in Connectors)' : '';
/** One OpenCode runtime carries several providers, so the group comes from the model id, not from the runtime alone. */
const providerNames: Record<string, string> = { opencode: 'OpenCode Zen', 'opencode-go': 'OpenCode Go' };
function groupOf(runtime: RuntimeOption, modelId: string): string {
  const provider = modelId.includes('/') ? modelId.slice(0, modelId.indexOf('/')) : '';
  return providerNames[provider] ?? (provider || runtime.name);
}
const keyOf = (harness: string, model: string) => `${harness}|${model}`;
/** The provider is already the group heading, so an option label drops the redundant `<provider>/` prefix. */
const ACRONYMS = new Set(['gpt', 'api', 'cli', 'ai', 'sdk', 'ui', 'ux', 'cpu']);
function prettyLabel(text: string) {
  return text.split(/[-_\s/]+/).filter(Boolean).map(word => ACRONYMS.has(word.toLowerCase())
    ? word.toUpperCase()
    : /^\d/.test(word) ? word : `${word.charAt(0).toUpperCase()}${word.slice(1)}`).join(' ');
}
export function displayLabel(id: string, label: string) {
  const provider = id.includes('/') ? id.slice(0, id.indexOf('/')) : '';
  const slash = label.indexOf('/');
  const stripped = slash > 0 && (!provider || label.slice(0, slash) === provider) ? label.slice(slash + 1) || label : label;
  // Providers that already publish a display name (Codex) keep it; raw ids (Claude, OpenCode) become Title Case.
  return label !== id && stripped === label ? label : prettyLabel(stripped);
}


/**
 * Agent, one grouped model list (every provider and its models in a single searchable control) and effort.
 * Choosing a model also chooses its runtime, so the two can no longer disagree.
 */
export function RuntimePicker({ agents, runtimes, value, onChange, idPrefix }: {
  agents: Agents; runtimes: RuntimeOption[]; value: RuntimeChoice; onChange: (choice: RuntimeChoice) => void; idPrefix: string;
}) {
  const primary = primaryAgents(agents);
  const offered = offeredFor(agents, runtimes, value.agentKey);
  const entries = offered.flatMap(runtime => runtime.models.map(model => ({
    key: keyOf(runtime.harness, model.id), harness: runtime.harness as Harness, model, group: `${groupOf(runtime, model.id)}${reason(runtime)}`, disabled: !usable(runtime),
  }))).sort((left, right) => left.group.localeCompare(right.group) || left.model.label.localeCompare(right.model.label));
  // A session's previous model stays selectable even if the runtime no longer lists it.
  if (value.model && !entries.some(entry => entry.key === keyOf(value.harness, value.model))) {
    entries.unshift({ key: keyOf(value.harness, value.model), harness: value.harness as Harness, model: { id: value.model, label: value.model, efforts: [] }, group: 'Current', disabled: false });
  }
  const selected = entries.find(entry => entry.key === keyOf(value.harness, value.model));
  const efforts = [...new Set([...(selected?.model.efforts ?? []), ...(value.effort ? [value.effort] : [])])];

  function chooseRuntime(harness: Harness | '', agentKey = value.agentKey) {
    const first = runtimes.find(entry => entry.harness === harness)?.models[0];
    onChange({ agentKey, harness, model: first?.id ?? '', effort: '' });
  }
  function chooseAgent(agentKey: string) {
    const next = offeredFor(agents, runtimes, agentKey);
    if (next.some(entry => entry.harness === value.harness)) onChange({ ...value, agentKey });
    else chooseRuntime(next.find(usable)?.harness ?? '', agentKey);
  }
  function chooseModel(key: string) {
    const entry = entries.find(candidate => candidate.key === key);
    if (entry) onChange({ ...value, harness: entry.harness, model: entry.model.id, effort: '' });
  }

  return <div className="runtime-picker">
    <label className="sr-only" htmlFor={`${idPrefix}-agent`}>Agent</label>
    <Select id={`${idPrefix}-agent`} compact icon={Bot} value={value.agentKey} onChange={chooseAgent} options={primary.map(agent => ({ value: agent.key, label: agent.name }))} />
    <label className="sr-only" htmlFor={`${idPrefix}-model`}>Model</label>
    <SearchSelect id={`${idPrefix}-model`} compact icon={Sparkles} value={keyOf(value.harness, value.model)} ariaLabel="Model"
      placeholder="Choose a model" searchLabel="Search models" onChange={chooseModel}
      options={entries.map(entry => ({ value: entry.key, label: displayLabel(entry.model.id, entry.model.label), group: entry.group, disabled: entry.disabled }))} />
    <label className="sr-only" htmlFor={`${idPrefix}-effort`}>Effort</label>
    <Select id={`${idPrefix}-effort`} compact icon={Gauge} value={value.effort} onChange={effort => onChange({ ...value, effort })} options={[{ value: '', label: 'Auto effort' }, ...efforts.map(entry => ({ value: entry, label: entry }))]} />
  </div>;
}
