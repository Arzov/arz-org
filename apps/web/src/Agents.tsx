import { Pencil, Plus, Trash2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, request, type User } from './api';
import { AvatarPicker, Portrait } from './AgentAvatar';
import { avatars, findAvatar, nextAvatar, useWardrobe } from './office/avatars';
import type { Agent, CatalogData } from './Catalog';
import { Confirm, expired, keyFrom, MarkdownField, recorded, send, typedKey, useWrite, VersionHistory, writeFailure, type RecordedTask, type Version } from './Definitions';
import { Modal } from './Modal';
import { OrganizationCanvas } from './OrganizationCanvas';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';
import { Field } from './ui/Field';
import { Menu } from './ui/Menu';
import { Notice } from './ui/Notice';
import { PageHeader } from './ui/PageHeader';
import { Select } from './ui/Select';

interface Draft { key: string; name: string; description: string; reportsTo: string; skills: string[]; instructions: string; note: string; avatar?: string }

/** Creates or edits an agent. Admin changes apply immediately and are recorded as a closed ORG task. */
function AgentEditor({ agent, slot, data, onClose, onSaved, onSessionExpired }: {
  agent?: Agent; slot: number; data: CatalogData; onClose: () => void; onSaved: (message: string) => void; onSessionExpired: () => void;
}) {
  const primary = data.agents.find(entry => !entry.reportsTo)?.key ?? '';
  const [draft, setDraft] = useState<Draft>({ key: agent?.key ?? '', name: '', description: '', reportsTo: agent ? '' : primary, skills: [], instructions: '', note: '' });
  const [version, setVersion] = useState<number | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [loading, setLoading] = useState(!!agent);
  const [keyEdited, setKeyEdited] = useState(false);
  const { pending, error, setError, run } = useWrite(onSessionExpired);

  useEffect(() => {
    if (!agent) return;
    const controller = new AbortController();
    void request(`/api/agents/${encodeURIComponent(agent.key)}`, undefined, controller.signal).then(response => response.json() as Promise<{ agent: Agent; instructions: string; versions: Version[] }>)
      .then(({ agent: current, instructions, versions }) => {
        if (controller.signal.aborted) return;
        const version = current.version;
        if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1) throw new Error('Invalid agent version');
        setDraft({ key: current.key, name: current.name, avatar: current.avatar, description: current.description ?? '', reportsTo: current.reportsTo ?? '', skills: current.skills ?? [], instructions, note: '' });
        setVersion(version); setVersions(versions); setLoading(false);
      })
      .catch(caught => {
        if (controller.signal.aborted) return;
        if (expired(caught)) onSessionExpired();
        else { setError(writeFailure(caught, 'Unable to load the current instructions.')); setLoading(false); }
      });
    return () => controller.abort();
  }, [agent, onSessionExpired, setError]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || !ready) return;
    const { key, note, reportsTo, ...fields } = draft;
    const body = { ...fields, reportsTo: reportsTo || null, ...note.trim() ? { note: note.trim() } : {} };
    const result = await run(async () => {
      try {
        return agent
          ? await send<{ task: RecordedTask }>(`/api/agents/${encodeURIComponent(agent.key)}`, { ...body, version }, 'PUT')
          : await send<{ task: RecordedTask }>('/api/agents', { key, ...body });
      } catch (caught) {
        if (agent && caught instanceof ApiError && caught.status === 409) throw new ApiError(409, `${caught.detail ?? 'Agent version conflict.'} Your draft is unchanged. Copy it before closing and reopening this editor to reload the current version.`);
        throw caught;
      }
    }, 'Unable to save the agent.');
    if (result) onSaved(recorded('Saved.', result.task));
  }

  const assignable = data.skills.filter(skill => skill.scope === 'organization');
  const unavailable = draft.skills.filter(name => !assignable.some(skill => skill.key === name));
  const builtins = data.skills.filter(skill => skill.scope === 'builtin');
  const managers = data.agents.filter(entry => entry.key !== draft.key && !entry.reportsTo);
  const toggle = (key: string, on: boolean) => setDraft(current => ({ ...current, skills: on ? [...current.skills, key] : current.skills.filter(entry => entry !== key) }));
  const ready = !loading && (!agent || version !== null) && !!draft.key && !!draft.name.trim() && !!draft.description.trim() && !!draft.instructions.trim();
  return <Modal title={agent ? `Edit ${agent.name}` : 'New agent'} onClose={onClose} busy={pending}>
    <form className="agent-editor" onSubmit={submit} aria-busy={pending || loading}><fieldset disabled={pending || loading}>
      <AvatarPicker value={findAvatar(draft.avatar) ?? avatars[slot]} onChange={avatar => setDraft({ ...draft, avatar })} />
      <div className="field-pair">
        <Field id="agent-name" label="Name"><input id="agent-name" maxLength={60} required value={draft.name}
          onChange={event => { const name = event.target.value; setDraft(current => ({ ...current, name, key: agent || keyEdited ? current.key : keyFrom(name, 40) })); }} /></Field>
        {!agent && <Field id="agent-key" label="Key" hint="Lowercase identifier; it cannot change later.">
          <input id="agent-key" className="mono" maxLength={40} required aria-describedby="agent-key-hint" value={draft.key}
            onChange={event => { const key = typedKey(event.target.value, 40); setKeyEdited(true); setDraft(current => ({ ...current, key })); }} /></Field>}
      </div>
      <Field id="agent-reports" label="Reports to"><Select id="agent-reports" value={draft.reportsTo} onChange={reportsTo => setDraft({ ...draft, reportsTo })}
        options={[{ value: '', label: 'Nobody (primary agent, available in Chat)' }, ...managers.map(entry => ({ value: entry.key, label: `${entry.name} (subagent reports to this primary agent)` }))]} /></Field>
      <Field id="agent-description" label="What it does"><textarea id="agent-description" rows={3} maxLength={400} required value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} /></Field>
      <fieldset className="skill-picker"><legend>Skills</legend>
        <ul>{assignable.map(skill => <li key={skill.key} title={skill.description}><Checkbox id={`agent-skill-${skill.key}`} label={skill.name} checked={draft.skills.includes(skill.key)} onChange={on => toggle(skill.key, on)} /></li>)}
          {unavailable.map(name => <li key={name}><Checkbox id={`agent-skill-${name}`} label={`${name} (unavailable)`} checked onChange={on => toggle(name, on)} /></li>)}</ul>
      </fieldset>
      {!!builtins.length && <div className="builtin-skills"><span className="card-label">Built-in skills <Badge tone="brand">Always active</Badge></span>
        <ul className="chip-list" aria-label="Always active">{builtins.map(skill => <li key={skill.key} className="chip" title={skill.description}>{skill.name}</li>)}</ul></div>}
      <MarkdownField id="agent-instructions" label="Instructions" value={draft.instructions} onChange={instructions => setDraft({ ...draft, instructions })}
        hint={loading ? 'Loading the current instructions…' : 'Markdown the runtime gives the agent as its role and rules.'} />
      {/* A new agent has no previous version to describe a change against. */}
      {agent && <Field id="agent-note" label="Change note (optional)"><input id="agent-note" maxLength={200} value={draft.note} onChange={event => setDraft({ ...draft, note: event.target.value })} /></Field>}
    </fieldset>
      {agent && !loading && <VersionHistory versions={versions} />}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="form-actions"><Button variant="ghost" disabled={pending} onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" disabled={pending || !ready}>{pending ? 'Saving…' : 'Save agent'}</Button></div>
    </form>
  </Modal>;
}

/** Agents as an organization chart. Admins create, edit and delete them; everyone else reads. */
// The office brings in three.js; it loads only when its tab is opened.
const OfficeView = lazy(() => import('./office/OfficeView').then(module => ({ default: module.OfficeView })));
type AgentsTab = 'organization' | 'office';
const TAB_KEY = 'zorg.agents-tab';
const savedTab = (): AgentsTab => { try { return sessionStorage.getItem(TAB_KEY) === 'office' ? 'office' : 'organization'; } catch { return 'organization'; } };

export function AgentsPage({ data, user, onSessionExpired, onChanged, onOpenChat }: { data: CatalogData; user: User; onSessionExpired: () => void; onChanged: () => void; onOpenChat?: (sessionId: string) => void }) {
  const admin = user.role === 'admin';
  // The organization chart or the office; remembered for this tab only.
  const [tab, setTab] = useState<AgentsTab>(savedTab);
  const choose = (next: AgentsTab) => { setTab(next); try { sessionStorage.setItem(TAB_KEY, next); } catch { /* Remembering the tab is a convenience. */ } };
  const organization = data.organization.id ?? data.organization.key;
  const slots = useWardrobe(organization, data.agents);
  const [editing, setEditing] = useState<{ agent?: Agent } | null>(null);
  const [deleting, setDeleting] = useState<Agent | null>(null);
  const [notice, setNotice] = useState('');
  const removal = useWrite(onSessionExpired);
  const known = new Map(data.agents.map(agent => [agent.key, agent]));
  // An agent whose manager is missing from the catalog is still shown, as a root.
  const roots: Agent[] = [];
  const teams = new Map<string, Agent[]>();
  for (const agent of data.agents) {
    if (!agent.reportsTo || !known.has(agent.reportsTo) || agent.reportsTo === agent.key) roots.push(agent);
    else {
      if (!teams.has(agent.reportsTo)) teams.set(agent.reportsTo, []);
      teams.get(agent.reportsTo)!.push(agent);
    }
  }
  function saved(message: string) { setEditing(null); setDeleting(null); setNotice(message); onChanged(); }
  async function remove(agent: Agent) {
    const result = await removal.run(() => send<{ task: RecordedTask }>(`/api/agents/${encodeURIComponent(agent.key)}`, undefined, 'DELETE'), 'Unable to delete the agent.');
    if (result) saved(recorded(`${agent.name} was deleted.`, result.task));
  }
  const node = (agent: Agent, endBranch = false): ReactNode => {
    const team = teams.get(agent.key) ?? [];
    // A large set of direct reports can share columns, but never mix hierarchy levels.
    const columns = team.length > 4 && team.every(child => !teams.has(child.key)) ? Math.ceil(Math.sqrt(team.length)) : 0;
    const description = agent.description || 'No description yet.';
    const manager = agent.reportsTo ? `Reports to ${known.get(agent.reportsTo)?.name ?? agent.reportsTo}` : undefined;
    const summary = description.length > 96 ? `${description.slice(0, 96).replace(/\s+\S*$/, '')}…` : description;
    return <li className={endBranch ? 'org-node is-end' : 'org-node'} key={agent.key}>
      <article className="card agent-card" aria-labelledby={`agent-${agent.key}`}>
        <div className="agent-heading">
          <Portrait avatar={avatars[slots.get(agent.key)!]} />
          <div className="card-title"><h2 id={`agent-${agent.key}`} title={agent.name}>{agent.name}</h2>
            {admin && <><Button variant="ghost" icon={Pencil} iconOnly title="Edit" aria-label={`Edit ${agent.name}`} onClick={() => { setNotice(''); setEditing({ agent }); }} />
              <Menu label={`Actions for ${agent.name}`} actions={[{ label: 'Delete agent', icon: Trash2, danger: true, onSelect: () => { setNotice(''); removal.setError(''); setDeleting(agent); } }]} /></>}
          </div>
          <div className="org-team" title={manager}>
            <Badge tone={manager ? 'solid' : 'brand'}>{manager ?? 'Primary'}</Badge>
            {!!team.length && <span>{team.length} {team.length === 1 ? 'subagent' : 'subagents'}</span>}
          </div>
        </div>
        <p className="card-description" title={!admin ? description : undefined}>{summary}</p>
      </article>
      {!!team.length && <ul className={columns ? 'org-level org-branches' : 'org-level'} aria-label={`Reports to ${agent.name}`}
        style={columns ? { gridTemplateColumns: `repeat(${columns}, max-content)` } : undefined}>
        {team.map((child, i) => node(child, i + columns >= team.length))}
      </ul>}
    </li>;
  };
  return <div className="catalog">
    <PageHeader title="Agents" description={admin ? 'Primary agents work in Chat; subagents are reached by delegation.' : 'Primary agents work in Chat; subagents are reached by delegation. Only admins change agents.'}
      actions={admin && <Button variant="primary" icon={Plus} onClick={() => { setNotice(''); setEditing({}); }}>New agent</Button>} />
    {notice && <Notice tone="success">{notice}</Notice>}
    <div className="tabs" role="tablist" aria-label="Agent views">{([['organization', 'Organization'], ['office', 'Office']] as const).map(([key, label]) => <button key={key} type="button" role="tab" id={`agents-tab-${key}`} aria-controls="agents-panel" aria-selected={tab === key}
      className={tab === key ? 'is-active' : undefined} onClick={() => choose(key)}>{label}</button>)}</div>
    <div id="agents-panel" role="tabpanel" aria-labelledby={`agents-tab-${tab}`}>
      {tab === 'office'
        ? data.agents.length ? <Suspense fallback={<p className="muted" role="status">Loading the office…</p>}>
          <OfficeView key={organization} slots={slots} agents={data.agents} onOpenChat={onOpenChat} onSessionExpired={onSessionExpired} />
        </Suspense> : <p className="muted">No agents yet.</p>
        : <>
          {/* Organization chart: primary agents on top, each subagent under the agent it reports to. */}
          {!!roots.length && <OrganizationCanvas key={organization}>{roots.map(root => node(root))}</OrganizationCanvas>}
          {!data.agents.length && <p className="muted">No agents yet.</p>}
        </>}
    </div>
    {editing && <AgentEditor agent={editing.agent} data={data} onSessionExpired={onSessionExpired} onClose={() => setEditing(null)} onSaved={saved}
      slot={editing.agent ? slots.get(editing.agent.key)! : nextAvatar(slots)} />}
    {deleting && <Confirm title={`Delete ${deleting.name}?`} action="Delete agent" pending={removal.pending} error={removal.error} onClose={() => setDeleting(null)} onConfirm={() => void remove(deleting)}>
      <p>{deleting.name} stops working in Chat and delegation immediately. The change is recorded as an ORG task.</p>
    </Confirm>}
  </div>;
}
