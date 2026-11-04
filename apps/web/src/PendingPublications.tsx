import { useCallback, useEffect, useState } from 'react';
import { ApiError, failureMessage, request } from './api';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Notice } from './ui/Notice';

interface Proposal {
  id: string; name: string; description: string; files: Record<string, string>; sourceVersion: number; targetVersion: number | null;
  legacy: boolean; proposedBy: { id: string; name: string }; task: string | null; createdAt: string;
}

const byPath = ([left]: [string, string], [right]: [string, string]) => left === 'SKILL.md' ? -1 : right === 'SKILL.md' ? 1 : left.localeCompare(right);

/** Skills waiting to become organization skills. An admin approves or rejects here; no task is involved in the decision. */
export function PendingPublications({ admin, onDecided, onSessionExpired, reload = 0 }: { admin: boolean; onDecided: (message: string) => void; onSessionExpired: () => void; reload?: number }) {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await (await request('/api/publications')).json() as { publications?: Proposal[] };
      setProposals(Array.isArray(data.publications) ? data.publications : []);
    } catch (failure) { if (failure instanceof ApiError && failure.status === 401) onSessionExpired(); }
  }, [onSessionExpired]);
  useEffect(() => { void load(); }, [load, reload]);

  async function decide(proposal: Proposal, decision: 'approve' | 'reject') {
    setPending(proposal.id); setError('');
    try {
      const result = await (await request(`/api/publications/${proposal.id}/decision`, { decision })).json() as { task: string | null };
      await load();
      const closed = result.task ? ` (${result.task} closed)` : '';
      onDecided(decision === 'approve' ? `${proposal.name} was published to the organization${closed}.` : `${proposal.name} was rejected${closed}.`);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired();
      else setError(failure instanceof ApiError && failure.detail ? failure.detail : failureMessage(failure, 'Unable to record the decision. Try again.'));
    } finally { setPending(''); }
  }

  if (!proposals.length) return null;
  return <section className="pending-publications" aria-labelledby="pending-publications-title">
    <h2 id="pending-publications-title" className="section-title">Pending publications</h2>
    {error && <Notice tone="error">{error}</Notice>}
    <ul aria-label="Proposals">{proposals.map(proposal => <li key={proposal.id} aria-label={proposal.name} className="card">
      <div className="pending-heading"><strong>{proposal.name}</strong>
        <Badge tone="neutral">{proposal.targetVersion === null ? 'New organization skill' : `Updates version ${proposal.targetVersion}`}</Badge></div>
      <p className="muted">Proposed by {proposal.proposedBy.name}{proposal.task ? ` · Tracked by ${proposal.task}` : ''}</p>
      <p>{proposal.description}</p>
      {admin && <details><summary>Review the files</summary>
        {Object.entries(proposal.files).sort(byPath).map(([path, content]) => <div key={path}><h3>{path}</h3><pre>{content}</pre></div>)}</details>}
      {admin ? <>
        {proposal.legacy && <p className="form-note">Proposed before approvals recorded their target. Reject it and ask for a resubmission.</p>}
        <div className="form-actions">
          <Button variant="primary" disabled={!!pending || proposal.legacy} onClick={() => void decide(proposal, 'approve')}>Approve</Button>
          <Button disabled={!!pending} onClick={() => void decide(proposal, 'reject')}>Reject</Button>
        </div></>
        : <p className="form-note">Waiting for an admin to approve it.</p>}
    </li>)}</ul>
  </section>;
}
