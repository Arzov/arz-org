import { ChevronLeft, Download, ExternalLink, FolderGit2, GitBranch, GitPullRequest, RefreshCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, failureMessage, request } from './api';
import { Markdown } from './Markdown';

interface Repository { fullName: string; name: string; description: string | null; private: boolean; defaultBranch: string; updatedAt: string; url: string; language: string | null; archived: boolean }
interface Detail {
  repository: Repository; readme: string | null; branches: { name: string; protected: boolean }[];
  pullRequests: { number: number; title: string; author: string | null; url: string; draft: boolean; branch: string | null; updatedAt: string }[];
}

interface LocalCopy { repository: string; path: string; branch: string; updatedAt: string; permissions?: { pull: boolean; push: boolean; admin: boolean } }

/** GitHub repositories through the person's own GitHub login (the linked GitHub organization's, or all they reach), and their local copy of each. */
export function Repositories({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [repositories, setRepositories] = useState<Repository[] | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [copies, setCopies] = useState<LocalCopy[]>([]);
  const [working, setWorking] = useState(false);
  const [copyError, setCopyError] = useState('');

  const load = useCallback(async <T,>(path: string): Promise<T | undefined> => {
    setError('');
    try { return await (await request(path)).json() as T; }
    catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      // GitHub access is personal: say what this person lacks (a login, or access to a repository).
      else setError(caught instanceof ApiError && (caught.status === 403 || caught.status === 503) ? caught.detail && caught.detail !== 'Runtime connection unavailable' ? caught.detail : 'Connect GitHub in Connectors to see repositories.' : failureMessage(caught, 'Unable to load repositories.'));
    }
  }, [onSessionExpired]);

  useEffect(() => { void load<{ repositories: Repository[] }>('/api/repositories').then(data => { if (data) setRepositories(data.repositories); }); }, [load]);
  useEffect(() => { void request('/api/clones').then(async response => setCopies(((await response.json()) as { clones?: LocalCopy[] }).clones ?? [])).catch(() => undefined); }, []);
  async function changeCopy(full: string, method?: 'DELETE') {
    setWorking(true); setCopyError('');
    try {
      const response = await request(method ? `/api/clones/${full}` : '/api/clones', method ? undefined : { repository: full }, undefined, method);
      const data = await response.json() as { clone?: LocalCopy };
      setCopies(current => [...current.filter(copy => copy.repository.toLowerCase() !== full.toLowerCase()), ...data.clone ? [data.clone] : []]);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      else setCopyError(caught instanceof ApiError && caught.detail ? caught.detail : failureMessage(caught, 'Unable to change your local copy. Try again.'));
    } finally { setWorking(false); }
  }
  async function open(fullName: string) {
    const [owner = '', name = ''] = fullName.split('/');
    const data = await load<Detail>(`/api/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`);
    if (data) setDetail(data);
  }

  return <div className="repositories-page">
    {!detail && <div className="page-header"><div><h1>Repositories</h1><p>The GitHub repositories you can reach (your organization's, when it linked one), and your own local copy of each.</p></div></div>}
    {error && <p className="notice" role="status">{error}</p>}
    {detail ? <section className="repository-detail" aria-label={detail.repository.name}>
      <button type="button" className="ghost back-link" onClick={() => setDetail(null)}><ChevronLeft size={16} aria-hidden="true" />All repositories</button>
      <h2><FolderGit2 size={18} aria-hidden="true" />{detail.repository.name}
        <span className="badge">{detail.repository.private ? 'Private' : 'Public'}</span>
        <a href={detail.repository.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${detail.repository.name} on GitHub`}><ExternalLink size={14} aria-hidden="true" /></a></h2>
      {detail.repository.description && <p className="muted">{detail.repository.description}</p>}
      <div className="repository-columns">
        <div className="repository-readme">{detail.readme ? <Markdown>{detail.readme}</Markdown> : <p className="muted">No README.</p>}</div>
        <aside className="repository-side">
          {(() => {
            const full = new URL(detail.repository.url).pathname.slice(1);
            const copy = copies.find(entry => entry.repository.toLowerCase() === full.toLowerCase());
            return <section aria-label="Local copy">
              <h3>Local copy</h3>
              {copy ? <>
                <p><code>{copy.path}</code></p>
                <p className="muted">Branch {copy.branch} · updated {new Date(copy.updatedAt).toLocaleString()}{copy.permissions ? (copy.permissions.push ? ' · you can push' : ' · read-only access') : ''}</p>
                <div className="form-actions">
                  <button type="button" disabled={working} onClick={() => void changeCopy(full)}><RefreshCw size={14} aria-hidden="true" />Update</button>
                  <button type="button" className="ghost" disabled={working} onClick={() => void changeCopy(full, 'DELETE')}><Trash2 size={14} aria-hidden="true" />Remove copy</button>
                </div>
              </> : <>
                <p className="muted">Copies the repository into your private folder with your own GitHub login. Others cannot see it.</p>
                <button type="button" className="primary" disabled={working} onClick={() => void changeCopy(full)}><Download size={14} aria-hidden="true" />{working ? 'Copying…' : 'Clone'}</button>
              </>}
              {copyError && <p className="error" role="alert">{copyError}</p>}
            </section>;
          })()}
          <h3>Branches</h3><ul>{detail.branches.map(branch => <li key={branch.name}><GitBranch size={14} aria-hidden="true" /><span>{branch.name}{branch.protected ? ' · protected' : ''}</span></li>)}</ul>
          <h3>Open pull requests</h3>
          {detail.pullRequests.length ? <ul>{detail.pullRequests.map(pull => <li key={pull.number}><GitPullRequest size={14} aria-hidden="true" /><a href={pull.url} target="_blank" rel="noopener noreferrer">#{pull.number} {pull.title}</a>
            <span className="muted"> · {pull.author ?? 'unknown'}{pull.draft ? ' · draft' : ''}</span></li>)}</ul> : <p className="muted">No open pull requests.</p>}
        </aside>
      </div>
    </section>
      : repositories && (repositories.length ? <ul className="repository-list">{repositories.map(repository => <li key={repository.fullName}>
        <button type="button" onClick={() => void open(repository.fullName)}><FolderGit2 size={16} aria-hidden="true" /><span className="repo-name">{repository.fullName}</span>
          <span className="repo-meta">{[repository.private ? 'private' : 'public', repository.language, repository.archived ? 'archived' : null].filter(Boolean).join(' · ')}</span>
          {repository.description && <span className="repo-description">{repository.description}</span>}</button></li>)}</ul>
        : <p className="muted">No repositories found.</p>)}
  </div>;
}
