import { Bot, CircleCheck, Folder, ImageUp, ListTodo, Pencil, Puzzle, Trash2, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ApiError, failureMessage, request, type User } from './api';
import { Button } from './ui/Button';
import { Notice } from './ui/Notice';

interface Overview {
  organization: { id: string; key: string; name: string; description: string; createdAt: string; logo: string | null };
  counts: { members: number; admins: number; projects: number; repositories: number; agents: number; skills: number; tasks: { total: number; open: number; done: number } };
}
const TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const MAX_BYTES = 1_000_000;
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const readAsDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(new Error('Unreadable file'));
  reader.readAsDataURL(file);
});

/** The organization at a glance: who it is, its people and definitions, and how its work stands. Admins change its photo. */
export function OverviewPage({ user, onSessionExpired, onChanged }: { user: User; onSessionExpired: () => void; onChanged: () => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [editingDescription, setEditingDescription] = useState(false);
  const [savingDescription, setSavingDescription] = useState(false);
  const [pending, setPending] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const admin = user.role === 'admin';

  const fail = useCallback((caught: unknown, set: (message: string) => void, fallback: string) => {
    if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
    else set(caught instanceof ApiError && caught.detail && caught.status < 500 ? caught.detail : failureMessage(caught, fallback));
  }, [onSessionExpired]);
  const load = useCallback(async () => {
    setLoadError('');
    try { setData(await (await request('/api/organization/overview')).json() as Overview); }
    catch (caught) { fail(caught, setLoadError, 'Unable to load the overview.'); }
  }, [fail]);
  useEffect(() => { void load(); }, [load]);

  async function changeLogo(body?: { image: string }) {
    setPending(true); setError('');
    try {
      const { organization } = await (await request('/api/organization/logo', body, undefined, body ? 'PUT' : 'DELETE')).json() as { organization: { logo: string | null } };
      setData(current => current && { ...current, organization: { ...current.organization, logo: organization.logo } });
      // The sidebar shows the photo too.
      onChanged();
    } catch (caught) { fail(caught, setError, 'Unable to change the photo.'); }
    finally { setPending(false); }
  }
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    if (!TYPES.includes(chosen.type)) { setError('Choose a PNG, JPEG, GIF or WebP image.'); return; }
    if (chosen.size > MAX_BYTES) { setError('Choose an image of up to 1 MB.'); return; }
    await changeLogo({ image: await readAsDataUrl(chosen) });
  }

  async function saveDescription() {
    setSavingDescription(true); setError('');
    try {
      const description = descriptionDraft.trim();
      const response = await request('/api/organization', { description }, undefined, 'PATCH');
      const result = await response.json() as { organization: { description: string } };
      setData(current => current && { ...current, organization: { ...current.organization, description: result.organization.description } });
      setEditingDescription(false);
      onChanged();
    } catch (caught) { fail(caught, setError, 'Unable to save the organization description.'); }
    finally { setSavingDescription(false); }
  }

  if (!data) return <div className="overview-page">{loadError ? <><Notice tone="error">{loadError}</Notice><Button onClick={() => void load()}>Retry</Button></> : <p role="status" className="loading">Loading the overview…</p>}</div>;
  const { organization, counts } = data;
  const stats = [
    { label: 'Members', route: 'members', icon: Users, value: counts.members, detail: plural(counts.admins, 'admin') },
    { label: 'Projects', route: 'projects', icon: Folder, value: counts.projects, detail: plural(counts.repositories, 'repository', 'repositories') },
    { label: 'Agents', route: 'agents', icon: Bot, value: counts.agents },
    { label: 'Skills', route: 'skills', icon: Puzzle, value: counts.skills, detail: 'in the organization' },
    { label: 'Open tasks', route: 'tasks', icon: ListTodo, value: counts.tasks.open, detail: `of ${counts.tasks.total}` },
    { label: 'Done tasks', route: 'tasks', icon: CircleCheck, value: counts.tasks.done },
  ];
  return <div className="overview-page">
    <section className="overview-identity">
      {organization.logo ? <img className="overview-photo" src={organization.logo} alt={`${organization.name} photo`} />
        : <span className="overview-photo is-initial" role="img" aria-label={`${organization.name} photo`}>{organization.name.slice(0, 1).toUpperCase()}</span>}
      <div className="overview-heading">
        <h1>{organization.name}</h1>
         <p className="muted"><span className="badge">{organization.key}</span> · since {new Date(organization.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</p>
         {editingDescription ? <div className="organization-description-editor">
           <label htmlFor="organization-description">Organization description</label>
           <textarea id="organization-description" rows={3} maxLength={1000} value={descriptionDraft} onChange={event => setDescriptionDraft(event.target.value)} />
           <div className="form-actions"><Button variant="ghost" disabled={savingDescription} onClick={() => setEditingDescription(false)}>Cancel</Button>
             <Button variant="primary" disabled={savingDescription || descriptionDraft.trim().length > 1000} onClick={() => void saveDescription()}>{savingDescription ? 'Saving…' : 'Save description'}</Button></div>
         </div> : <>
           {organization.description ? <p>{organization.description}</p> : <p className="muted">No organization description yet.</p>}
         </>}
        {/* Description and photo actions share one left-aligned row. */}
        {admin && <div className="overview-actions">
          {!editingDescription && <Button icon={Pencil} onClick={() => { setError(''); setDescriptionDraft(organization.description); setEditingDescription(true); }}>Edit description</Button>}
          <input ref={file} id="organization-photo" className="sr-only" type="file" accept={TYPES.join(',')} aria-label="Upload photo" onChange={event => void upload(event)} />
          <Button icon={ImageUp} disabled={pending} onClick={() => file.current?.click()}>Change photo</Button>
          {organization.logo && <Button variant="ghost" icon={Trash2} disabled={pending} onClick={() => void changeLogo()}>Remove photo</Button>}
        </div>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </section>
    <ul className="overview-stats" aria-label="Organization at a glance">{stats.map(({ label, route, icon: Icon, value, detail }) => <li key={label} aria-label={label}>
      <a className="card overview-stat" href={`#${route}`}>
        <span className="overview-stat-label"><Icon size={15} aria-hidden="true" />{label}</span>
        <strong>{value}</strong>
        {detail && <span className="muted">{detail}</span>}
      </a>
    </li>)}</ul>
  </div>;
}
