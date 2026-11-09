import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { GcloudProject, GcloudStatus } from '../../../packages/runner/src/gcloud-auth';
import { ApiError, failureMessage, request } from './api';
import { GoogleCloudIcon } from './ui/BrandIcons';
import { Button } from './ui/Button';
import { ConnectorCard } from './ui/ConnectorCard';
import { SearchSelect } from './ui/SearchSelect';

const base = '/api/runtime/gcloud';

/**
 * The person's own Google Cloud CLI sign-in. Nobody registers anything: they open Google's link, sign in and paste the code it
 * shows. From then on `gcloud` runs as them, for them and for their agents, and Google's IAM decides what it may do.
 */
export function GoogleCloudCard({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [status, setStatus] = useState<GcloudStatus | null>(null);
  const [url, setUrl] = useState('');
  const [code, setCode] = useState('');
  const [projects, setProjects] = useState<GcloudProject[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const fail = useCallback((caught: unknown, fallback: string) => {
    if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
    else setError(caught instanceof ApiError && caught.detail ? caught.detail : failureMessage(caught, fallback));
  }, [onSessionExpired]);
  const act = useCallback(async (path: string, body: object | undefined, failure: string, method?: 'PUT') => {
    setPending(true); setError('');
    try {
      const data = await (await request(path, body, undefined, method)).json() as { status?: GcloudStatus; url?: string };
      if (data.status) setStatus(data.status);
      return data;
    } catch (caught) { fail(caught, failure); }
    finally { setPending(false); }
  }, [fail]);

  useEffect(() => { void act(base, undefined, 'Unable to read the Google Cloud status.'); }, [act]);
  // The list of projects is read once connected; it is the person's own, as Google reports it.
  useEffect(() => {
    if (!status?.connected) { setProjects(null); return; }
    let alive = true;
    void request(`${base}/projects`).then(async response => { if (alive) setProjects((await response.json() as { projects: GcloudProject[] }).projects); })
      .catch(caught => { if (alive) { setProjects([]); if (caught instanceof ApiError && caught.status === 401) onSessionExpired(); } });
    return () => { alive = false; };
  }, [status?.connected, status?.account, onSessionExpired]);

  async function connect() {
    const data = await act(`${base}/login`, {}, 'Sign-in could not start.');
    if (data?.url) setUrl(data.url);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const data = await act(`${base}/login/code`, { code }, 'The code was not accepted. Start a new sign-in.');
    setCode('');
    if (data?.status?.connected) setUrl('');
  }
  async function cancel() {
    await act(`${base}/login/cancel`, {}, 'Unable to cancel the sign-in.');
    setUrl(''); setCode('');
  }

  const state = !status ? null : !status.installed ? { label: 'Not installed', tone: 'warning' as const }
    : status.needsReconnect ? { label: 'Reconnect needed', tone: 'warning' as const }
    : status.connected ? { label: `Connected as ${status.account ?? 'an account'}`, tone: 'success' as const } : { label: 'Not connected', tone: 'neutral' as const };
  const options = (projects ?? []).map(project => ({ value: project.id, label: project.name === project.id ? project.id : `${project.name} (${project.id})` }));
  const current = status?.project && !options.some(option => option.value === status.project) ? [{ value: status.project, label: status.project }, ...options] : options;
  return <ConnectorCard id="gcloud" icon={GoogleCloudIcon} title="Google Cloud" state={state}>
    <p className="muted">Your Google account for the <code>gcloud</code> CLI: you and your agents manage Google Cloud with exactly the permissions your account has there.</p>
    {status && !status.installed && <p className="notice is-warning">The Google Cloud CLI is not installed in this runtime. Rebuild the container image.</p>}
    {status?.needsReconnect && <p className="notice is-warning" role="status">Google ended this sign-in (it was revoked, or your organization asks you to sign in again). Connect again to keep using Google Cloud.</p>}
    {status?.loginPending && !url && <p className="form-note">A sign-in is in progress. Connect again to reopen its link, or cancel it.</p>}
    {status?.installed && !url && <div className="form-actions">
      {status.connected ? <Button disabled={pending} onClick={() => void act(`${base}/logout`, {}, 'Unable to disconnect Google Cloud.')}>Disconnect</Button>
        : <Button variant="primary" disabled={pending} onClick={() => void connect()}>{status.needsReconnect ? 'Reconnect Google Cloud' : 'Connect Google Cloud'}</Button>}
      {status.loginPending && <Button disabled={pending} onClick={() => void cancel()}>Cancel sign-in</Button>}
    </div>}
    {url && <form className="device-code" onSubmit={submit}>
      <ol><li><a href={url} target="_blank" rel="noopener noreferrer">Open the Google sign-in</a> and allow access.</li><li>Paste the verification code Google shows you.</li></ol>
      <label htmlFor="gcloud-code">Verification code</label>
      <input id="gcloud-code" autoComplete="off" spellCheck={false} value={code} onChange={event => setCode(event.target.value)} />
      <div className="form-actions"><Button disabled={pending} onClick={() => void cancel()}>Cancel sign-in</Button>
        <Button variant="primary" type="submit" disabled={pending || !code.trim()}>Complete sign-in</Button></div>
    </form>}
    {status?.connected && <div className="gcloud-project">
      <label htmlFor="gcloud-project">Default project</label>
      {projects === null ? <p className="form-note">Reading your projects…</p>
        : <SearchSelect id="gcloud-project" ariaLabel="Default project" searchLabel="Search projects" emptyLabel="No projects" placeholder="No default project" value={status.project ?? ''} disabled={pending}
          options={current} onChange={project => { if (project && project !== status.project) void act(`${base}/project`, { project }, 'Unable to use that project.', 'PUT'); }} />}
      <p className="form-note">Commands your agents run use this project unless they are told another one.</p>
    </div>}
    {error && <p className="error" role="alert">{error}</p>}
  </ConnectorCard>;
}
