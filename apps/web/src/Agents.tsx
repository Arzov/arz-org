import { Pencil, Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, failureMessage, request, type User } from './api';
import type { CatalogData } from './Catalog';
import { Modal } from './Modal';
import type { Task } from './tasks';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';
import { Field } from './ui/Field';
import { Notice } from './ui/Notice';
import { PageHeader } from './ui/PageHeader';
import { Select } from './ui/Select';

type Agent = CatalogData['agents'][number];
interface Draft { key: string; name: string; description: string; reportsTo: string; skills: string[]; instructions: string; rationale: string }

const slug = (name: string) => name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

/** Proposes a new agent or a change to one. Saving files a task in review; nothing changes until it is approved and applied. */
function AgentEditor({ agent, data, onClose, onProposed, onSessionExpired }: {
  agent?: Agent; data: CatalogData; onClose: () => void; onProposed: (task: Task) => void; onSessionExpired: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({ key: agent?.key ?? '', name: agent?.name ?? '', description: agent?.description ?? '', reportsTo: agent ? agent.reportsTo ?? '' : 'ceo', skills: agent?.skills ?? [], instructions: '', rationale: '' });
  const [loading, setLoading] = useState(!!agent);
  const [keyEdited, setKeyEdited] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!agent) return;
    const controller = new AbortController();
    void request(`/api/agents/${encodeURIComponent(agent.key)}`, undefined, controller.signal).then(response => response.json() as Promise<{ instructions: string }>)
      .then(({ instructions }) => { setDraft(current => ({ ...current, instructions })); setLoading(false); })
      .catch(caught => {
        if (controller.signal.aborted) return;
        if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
        else { setError(failureMessage(caught, 'Unable to load the current instructions.')); setLoading(false); }
      });
    return () => controller.abort();
  }, [agent, onSessionExpired]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true); setError('');
    try {
      const { reportsTo, ...rest } = draft;
      const { task } = await (await request('/api/agents/proposals', { ...rest, key: slug(draft.key), ...agent ? { baseKey: agent.key } : {}, reportsTo: reportsTo || null })).json() as { task: Task };
      onProposed(task);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      else setError(caught instanceof ApiError && caught.status === 409 ? 'An agent with this key already exists. Choose another key.'
        : caught instanceof ApiError && caught.status === 400 ? 'The proposal was rejected. Check the key, manager and skills.' : failureMessage(caught, 'Unable to submit the proposal.'));
    } finally { setPending(false); }
  }

  const managers = data.agents.filter(entry => entry.key !== draft.key);
  const toggle = (key: string, on: boolean) => setDraft(current => ({ ...current, skills: on ? [...current.skills, key] : current.skills.filter(entry => entry !== key) }));
  const ready = !loading && !!draft.key && !!draft.name.trim() && !!draft.description.trim() && !!draft.instructions.trim();
  return <Modal title={agent ? `Edit ${agent.name}` : 'New agent'} onClose={onClose} busy={pending}>
    <form onSubmit={submit} aria-busy={pending || loading}><fieldset disabled={pending}>
      <div className="field-pair">
        <Field id="agent-name" label="Name"><input id="agent-name" maxLength={60} required value={draft.name}
          onChange={event => { const name = event.target.value; setDraft(current => ({ ...current, name, key: agent || keyEdited ? current.key : slug(name) })); }} /></Field>
        <Field id="agent-key" label="Key" hint={agent ? 'Keys cannot change.' : 'Lowercase identifier used in files and runtimes.'}>
          <input id="agent-key" className="mono" maxLength={40} required disabled={!!agent} aria-describedby="agent-key-hint" value={draft.key}
            onChange={event => { const key = event.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40); setKeyEdited(true); setDraft(current => ({ ...current, key })); }} /></Field>
      </div>
      <Field id="agent-reports" label="Reports to"><Select id="agent-reports" value={draft.reportsTo} onChange={reportsTo => setDraft({ ...draft, reportsTo })}
        options={[{ value: '', label: 'Nobody (primary agent, available in Chat)' }, ...managers.map(entry => ({ value: entry.key, label: `${entry.name} (subagent, reached by delegation)` }))]} /></Field>
      <Field id="agent-description" label="What it does"><textarea id="agent-description" rows={3} maxLength={400} required value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} /></Field>
      <fieldset className="skill-picker"><legend>Skills</legend>
        <ul>{data.skills.map(skill => <li key={skill.key} title={skill.description}><Checkbox id={`agent-skill-${skill.name}`} label={skill.name} checked={draft.skills.includes(skill.key)} onChange={on => toggle(skill.key, on)} /></li>)}</ul>
      </fieldset>
      <Field id="agent-instructions" label="Instructions (AGENTS.md)" hint={loading ? 'Loading the current instructions…' : 'Markdown the runtime gives the agent as its role and rules.'}>
        <textarea id="agent-instructions" className="mono" rows={10} maxLength={4500} required aria-describedby="agent-instructions-hint" value={draft.instructions} onChange={event => setDraft({ ...draft, instructions: event.target.value })} /></Field>
      <Field id="agent-rationale" label="Why (optional)"><textarea id="agent-rationale" rows={2} maxLength={800} value={draft.rationale} onChange={event => setDraft({ ...draft, rationale: event.target.value })} /></Field>
      <p className="form-note">Saving creates a task in review. The agent changes only after an administrator approves it and the definition is updated in Git.</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="form-actions"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" disabled={!ready}>{pending ? 'Submitting…' : 'Submit for review'}</Button></div>
    </fieldset></form>
  </Modal>;
}

/** Agents: what each one does and which skills it uses. Changes are proposals reviewed as tasks. */
export function AgentsPage({ data, user, onSessionExpired }: { data: CatalogData; user: User; onSessionExpired: () => void }) {
  const [editing, setEditing] = useState<{ agent?: Agent } | null>(null);
  const [proposed, setProposed] = useState<Task | null>(null);
  const skill = (key: string) => data.skills.find(entry => entry.key === key);
  const known = new Set(data.agents.map(agent => agent.key));
  // An agent whose manager is missing from the catalog is still shown, as a root.
  const roots = data.agents.filter(agent => !agent.reportsTo || !known.has(agent.reportsTo));
  const reports = (key: string) => data.agents.filter(agent => agent.reportsTo === key && agent.key !== key);
  const node = (agent: Agent): ReactNode => {
    const team = reports(agent.key);
    return <li className="org-node" key={agent.key}>
      <article className="card agent-card" aria-labelledby={`agent-${agent.key}`}>
        <div className="card-title"><h2 id={`agent-${agent.key}`}>{agent.name}</h2><Badge tone={agent.reportsTo ? 'solid' : 'brand'}>{agent.reportsTo ? `Reports to ${data.agents.find(entry => entry.key === agent.reportsTo)?.name ?? agent.reportsTo}` : 'Primary'}</Badge></div>
        <p className="card-description">{agent.description ?? 'No description yet.'}</p>
        {!!agent.skills?.length && <div className="card-section"><span className="card-label">Skills</span>
          <ul className="chip-list">{agent.skills.map(key => <li key={key} className="chip" title={skill(key)?.description}>{skill(key)?.name ?? key}</li>)}</ul></div>}
        <div className="card-actions">{!!team.length && <span className="org-team">{team.length} {team.length === 1 ? 'subagent' : 'subagents'}</span>}<Button icon={Pencil} aria-label={`Edit ${agent.name}`} onClick={() => { setProposed(null); setEditing({ agent }); }}>Edit</Button></div>
      </article>
      {!!team.length && <ul className="org-level" aria-label={`Reports to ${agent.name}`}>{team.map(node)}</ul>}
    </li>;
  };
  return <div className="catalog">
    <PageHeader title="Agents" description="Primary agents work in Chat; subagents are reached by delegation." actions={<Button variant="primary" icon={Plus} onClick={() => { setProposed(null); setEditing({}); }}>New agent</Button>} />
    {proposed && <Notice tone="success">Proposal <a href="#tasks">{proposed.identifier}</a> is waiting for review. {user.role === 'admin' ? 'Approve it from Tasks when ready.' : 'An administrator will approve or cancel it.'}</Notice>}
    {/* Organization chart: primary agents on top, each subagent under the agent it reports to. */}
    <div className="org-chart">{!!roots.length && <ul className="org-level" aria-label="Organization chart">{roots.map(node)}</ul>}</div>
    {!data.agents.length && <p className="muted">No agents in this snapshot.</p>}
    {editing && <AgentEditor agent={editing.agent} data={data} onSessionExpired={onSessionExpired} onClose={() => setEditing(null)} onProposed={task => { setEditing(null); setProposed(task); }} />}
  </div>;
}
