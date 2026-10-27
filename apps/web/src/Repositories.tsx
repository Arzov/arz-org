import { ChevronLeft, ExternalLink, FolderGit2, GitBranch, GitPullRequest } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, failureMessage, request } from './api';
import { Markdown } from './Markdown';

interface Repository { name: string; description: string | null; private: boolean; defaultBranch: string; updatedAt: string; url: string; language: string | null; archived: boolean }
interface Detail {
  repository: Repository; readme: string | null; branches: { name: string; protected: boolean }[];
  pullRequests: { number: number; title: string; author: string | null; url: string; draft: boolean; branch: string | null; updatedAt: string }[];
}

/** Read-only view of the organization's GitHub repositories through the connected GitHub CLI. */
export function Repositories({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [repositories, setRepositories] = useState<Repository[] | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async <T,>(path: string): Promise<T | undefined> => {
    setError('');
    try { return await (await request(path)).json() as T; }
    catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      // GitHub access is personal: say what this person lacks (a login, or access to a repository).
      else setError(caught instanceof ApiError && (caught.status === 403 || caught.status === 503) ? caught.detail && caught.detail !== 'Runtime connection unavailable' ? caught.detail : 'Connect GitHub in My connections to see repositories.' : failureMessage(caught, 'Unable to load repositories.'));
    }
  }, [onSessionExpired]);

  useEffect(() => { void load<{ repositories: Repository[] }>('/api/repositories').then(data => { if (data) setRepositories(data.repositories); }); }, [load]);
  async function open(name: string) {
    const data = await load<Detail>(`/api/repositories/${encodeURIComponent(name)}`);
    if (data) setDetail(data);
  }

  return <div className="repositories-page">
    {!detail && <div className="page-header"><div><h1>Repositories</h1><p>Read-only view of the organization's GitHub repositories.</p></div></div>}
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
          <h3>Branches</h3><ul>{detail.branches.map(branch => <li key={branch.name}><GitBranch size={14} aria-hidden="true" /><span>{branch.name}{branch.protected ? ' · protected' : ''}</span></li>)}</ul>
          <h3>Open pull requests</h3>
          {detail.pullRequests.length ? <ul>{detail.pullRequests.map(pull => <li key={pull.number}><GitPullRequest size={14} aria-hidden="true" /><a href={pull.url} target="_blank" rel="noopener noreferrer">#{pull.number} {pull.title}</a>
            <span className="muted"> · {pull.author ?? 'unknown'}{pull.draft ? ' · draft' : ''}</span></li>)}</ul> : <p className="muted">No open pull requests.</p>}
        </aside>
      </div>
    </section>
      : repositories && (repositories.length ? <ul className="repository-list">{repositories.map(repository => <li key={repository.name}>
        <button type="button" onClick={() => void open(repository.name)}><FolderGit2 size={16} aria-hidden="true" /><span className="repo-name">{repository.name}</span>
          <span className="repo-meta">{[repository.private ? 'private' : 'public', repository.language, repository.archived ? 'archived' : null].filter(Boolean).join(' · ')}</span>
          {repository.description && <span className="repo-description">{repository.description}</span>}</button></li>)}</ul>
        : <p className="muted">No repositories found.</p>)}
  </div>;
}
