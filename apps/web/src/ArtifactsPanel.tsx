import React, { useEffect, useRef, useState } from 'react';
import { activeOrganizationId, ApiError, request } from './api';
import { Select } from './ui/Select';
import { downloadArtifact } from './artifactDownload';
import { Confirm } from './Definitions';
import { Menu } from './ui/Menu';
import { Download, Folder, Pin, PinOff, Trash2, Upload } from 'lucide-react';

export interface Artifact {
  id: string; projectKey: string | null; originSessionId?: string | null; name: string;
  source: 'upload' | 'generated'; size: number; mime: string; sha256: string;
  runId: string | null; createdAt: string;
  /** When the person pinned it, to find it again easily; pinned artifacts are listed first. */
  pinnedAt?: string | null;
}
function base64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file.'));
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.readAsDataURL(file);
  });
}
export function ArtifactsPanel({ projects, focusArtifact, onFocusCleared, onOpen, onSessionExpired }: {
  projects: { key: string; name: string }[]; focusArtifact?: { id: string; version: number } | null; onFocusCleared?: () => void;
  onOpen: (artifact: Artifact) => void; onSessionExpired: () => void;
}) {
  const [search, setSearch] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [linkedId, setLinkedId] = useState(focusArtifact?.id ?? null);
  const [editingProject, setEditingProject] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Artifact | null>(null);
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const organization = activeOrganizationId();
  const context = organization ?? '';
  const current = useRef(context); current.current = context;
  const callbacks = useRef({ onSessionExpired }); callbacks.current = { onSessionExpired };
  const operation = useRef<AbortController | null>(null);
  const version = useRef(0);
  const options = [{ value: '', label: 'Global' }, ...projects.map(project => ({ value: project.key, label: project.name }))];
  useEffect(() => { setSearch(''); setLinkedId(null); setEditingProject(null); setRemoving(null); }, [organization]);
  useEffect(() => {
    if (focusArtifact) { setLinkedId(focusArtifact.id); setSearch(''); }
  }, [focusArtifact?.id, focusArtifact?.version]);
  function clearLinked() { setLinkedId(null); onFocusCleared?.(); }
  function valid(key: string, controller: AbortController) {
    return !controller.signal.aborted && current.current === key && activeOrganizationId() === organization;
  }
  function report(reason: unknown) {
    if (reason instanceof ApiError && reason.status === 401) callbacks.current.onSessionExpired();
    setError(reason instanceof ApiError ? reason.detail ?? reason.message : reason instanceof Error ? reason.message : 'Artifact request failed.');
  }
  useEffect(() => {
    operation.current?.abort(); operation.current = null;
    setPending(false); setArtifacts([]); setError(''); setLoading(true);
    let disposed = false;
    let controller: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      if (!operation.current) {
        controller = new AbortController();
        const active = controller;
        const revision = ++version.current;
        try {
          const response = await request('/api/artifacts?all=true', undefined, active.signal);
          const data = await response.json() as { artifacts: Artifact[] };
          if (!disposed && valid(context, active) && revision === version.current) { setArtifacts(data.artifacts); setError(''); }
        } catch (reason) {
          if (!disposed && valid(context, active) && revision === version.current) report(reason);
        } finally { if (!disposed && valid(context, active)) setLoading(false); }
      }
      if (!disposed) timer = setTimeout(() => void refresh(), 3000);
    }
    void refresh();
    return () => { disposed = true; controller?.abort(); clearTimeout(timer); operation.current?.abort(); };
  }, [context]);
  async function mutate(action: (controller: AbortController) => Promise<void>) {
    if (operation.current) return;
    const controller = new AbortController(); operation.current = controller;
    ++version.current; setPending(true); setError('');
    try { await action(controller); }
    catch (reason) { if (valid(context, controller)) report(reason); }
    finally { if (operation.current === controller) { operation.current = null; setPending(false); setLoading(false); } }
  }
  async function upload(files: File[]) {
    if (!files.length) return;
    if (files.some(file => file.size > 10 * 1024 * 1024)) { setError('Each file must be 10 MiB or smaller.'); return; }
    await mutate(async controller => {
      for (const file of files) {
        const content = await base64(file);
        if (!valid(context, controller)) return;
        const response = await request('/api/artifacts', { name: file.name, base64: content, projectKey: null }, controller.signal);
        const data = await response.json() as { artifact: Artifact };
        if (valid(context, controller)) setArtifacts(previous => [...previous.filter(item => item.id !== data.artifact.id), data.artifact]);
      }
    });
  }
  async function reassign(artifact: Artifact, projectKey: string) {
    await mutate(async controller => {
      const response = await request(`/api/artifacts/${encodeURIComponent(artifact.id)}`, { projectKey: projectKey || null }, controller.signal, 'PATCH');
      const data = await response.json() as { artifact: Artifact };
      if (valid(context, controller)) { setArtifacts(previous => previous.map(item => item.id === artifact.id ? data.artifact : item)); setEditingProject(null); }
    });
  }
  async function pin(artifact: Artifact, pinned: boolean) {
    await mutate(async controller => {
      const response = await request(`/api/artifacts/${encodeURIComponent(artifact.id)}/pin`, { pinned }, controller.signal, 'PUT');
      const data = await response.json() as { artifact: Artifact };
      if (valid(context, controller)) setArtifacts(previous => previous.map(item => item.id === artifact.id ? data.artifact : item));
    });
  }
  async function remove(artifact: Artifact) {
    await mutate(async controller => {
      await request(`/api/artifacts/${encodeURIComponent(artifact.id)}`, { confirmation: 'delete' }, controller.signal, 'DELETE');
      if (valid(context, controller)) {
        setArtifacts(previous => previous.filter(item => item.id !== artifact.id));
        setRemoving(null);
        if (linkedId === artifact.id) clearLinked();
      }
    });
  }
  const terms = search.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const shown = artifacts.filter(artifact => {
    if (linkedId && artifact.id !== linkedId) return false;
    if (pinnedOnly && !artifact.pinnedAt) return false;
    const project = projects.find(entry => entry.key === artifact.projectKey);
    const extension = artifact.name.includes('.') ? artifact.name.split('.').pop() : '';
    const text = `${artifact.name} ${artifact.projectKey ?? 'Global'} ${project?.name ?? ''} ${extension}`.toLocaleLowerCase();
    return terms.every(term => text.includes(term));
  }).sort((left, right) => Number(!!right.pinnedAt) - Number(!!left.pinnedAt) || (Date.parse(right.pinnedAt ?? '') || 0) - (Date.parse(left.pinnedAt ?? '') || 0)
    || (Date.parse(right.createdAt) || 0) - (Date.parse(left.createdAt) || 0) || right.id.localeCompare(left.id));
  return <section className="artifacts-panel" aria-label="Artifacts" aria-busy={loading || pending}>
    <p className="form-note">All your artifacts in this organization. Uploads start in Global; use the file menu to change project. Up to 10 MiB per file.</p>
    <label className={`artifact-upload${pending ? ' is-disabled' : ''}`}><Upload size={14} aria-hidden="true" /> Upload files<input type="file" className="sr-only" multiple aria-label="Upload files" disabled={pending} onChange={event => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ''; void upload(files); }} /></label>
    <div className="artifact-search"><input type="search" aria-label="Search artifacts" placeholder="Search name, project or extension" value={search} onChange={event => { setSearch(event.target.value); clearLinked(); }} />
      <button type="button" className={`ghost artifact-pinned-filter${pinnedOnly ? ' is-active' : ''}`} aria-pressed={pinnedOnly} onClick={() => { setPinnedOnly(value => !value); clearLinked(); }}><Pin size={13} aria-hidden="true" /> Pinned</button></div>
    {linkedId && <div className="artifact-link-filter"><span>Linked artifact</span><button type="button" className="ghost" onClick={() => { clearLinked(); setSearch(''); }}>Show all artifacts</button></div>}
    {(loading || pending) && <span className="artifact-spinner" role="status">{pending ? 'Processing files…' : 'Loading artifacts…'}</span>}
    {error && <p role="alert" className="artifact-error">{error}</p>}
    {!loading && !shown.length && <p className="artifact-empty">{pinnedOnly && !terms.length && !linkedId ? 'No pinned artifacts yet. Pin one from its menu to find it here.' : artifacts.length || linkedId ? 'No matching artifacts.' : 'No artifacts yet.'}</p>}
    <ul className="artifact-list">{shown.map(artifact => <li key={artifact.id} className={`artifact-row${artifact.pinnedAt ? ' is-pinned' : ''}`}>
      <span className="artifact-name">{artifact.pinnedAt && <Pin size={12} className="artifact-pin" role="img" aria-label="Pinned" />}{artifact.name}</span><span className="artifact-source">{artifact.source === 'upload' ? 'Uploaded' : 'Generated'}</span>
      <span className="artifact-size">{artifact.size.toLocaleString()} bytes</span>
      <time className="artifact-created" dateTime={artifact.createdAt} title={artifact.createdAt}>Created {new Date(artifact.createdAt).toLocaleString(undefined, { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</time>
      <div className="artifact-actions"><button type="button" className="artifact-action" disabled={pending} aria-label={`Preview ${artifact.name}`} onClick={() => onOpen(artifact)}>Preview</button>
        <Menu label={`Actions for ${artifact.name}`} disabled={pending} actions={[
          artifact.pinnedAt ? { label: 'Unpin', icon: PinOff, onSelect: () => void pin(artifact, false) } : { label: 'Pin', icon: Pin, onSelect: () => void pin(artifact, true) },
          { label: 'Download', icon: Download, onSelect: () => { void mutate(controller => downloadArtifact(artifact.id, artifact.name, controller.signal)); } },
          { label: 'Change project', icon: Folder, onSelect: () => setEditingProject(artifact.id) },
          { label: 'Delete', icon: Trash2, danger: true, onSelect: () => { setError(''); setRemoving(artifact); } },
        ]} /></div>
      <div className="artifact-project">{editingProject === artifact.id
        ? <Select id={`artifact-project-${artifact.id}`} ariaLabel={`Project for ${artifact.name}`} compact disabled={pending} value={artifact.projectKey ?? ''} options={options} onChange={value => void reassign(artifact, value)} />
        : <span className="muted">{projects.find(project => project.key === artifact.projectKey)?.name ?? artifact.projectKey ?? 'Global'}</span>}</div>
    </li>)}</ul>
    {removing && <Confirm title="Delete this artifact?" action="Delete artifact" pending={pending} error={error} onClose={() => setRemoving(null)} onConfirm={() => void remove(removing)}>
      <p>Permanently delete <strong>{removing.name}</strong> and its stored file? This cannot be undone.</p>
      <p className="form-note">An agent may already have a copy in its active run.</p>
    </Confirm>}
  </section>;
}
