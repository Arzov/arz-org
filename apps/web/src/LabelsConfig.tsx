import { Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, failureMessage, request } from './api';
import { Modal } from './Modal';
import { Button } from './ui/Button';
import { Notice } from './ui/Notice';

/** The organization's task labels: everyone's tasks can use them, and only admins add or remove them. */
export function LabelsConfig({ labels: initial, admin, onClose, onChanged, onSessionExpired }: {
  labels: string[]; admin: boolean; onClose: () => void; onChanged: () => void; onSessionExpired: () => void;
}) {
  const [labels, setLabels] = useState(initial);
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function send(path: string, body?: object, method?: 'DELETE') {
    setPending(true);
    setError('');
    try {
      const data = await (await request(path, body, undefined, method)).json() as { labels: string[] };
      setLabels(data.labels);
      onChanged();
      return true;
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired();
      else setError(failure instanceof ApiError && failure.detail ? failure.detail : failureMessage(failure, 'Unable to change the labels. Try again.'));
      return false;
    } finally { setPending(false); }
  }
  async function add(event: FormEvent) {
    event.preventDefault();
    if (await send('/api/labels', { name })) setName('');
  }

  return <Modal title="Task labels" onClose={onClose} busy={pending}>
    <p className="muted">Labels replace task types and departments: each organization defines its own. Tasks can only use these labels.{!admin && ' Only admins can add or remove them.'}</p>
    {error && <Notice tone="error">{error}</Notice>}
    {labels.length ? <ul className="label-list" aria-label="Labels">{labels.map(label => <li key={label}>
      <span className="free-label">{label}</span>
      {admin && <button type="button" className="ghost icon-button" disabled={pending} aria-label={`Remove label ${label}`} onClick={() => void send(`/api/labels/${encodeURIComponent(label)}`, undefined, 'DELETE')}><X size={14} aria-hidden="true" /></button>}
    </li>)}</ul> : <p className="muted">No labels yet.</p>}
    {admin && <form onSubmit={add} aria-busy={pending} className="label-add">
      <label htmlFor="new-label-name">New label</label>
      <div className="attachment-input">
        <input id="new-label-name" autoComplete="off" maxLength={40} required value={name} onChange={event => setName(event.target.value)} />
        <Button type="submit" icon={Plus} disabled={pending || !name.trim()}>Add label</Button>
      </div>
      <p className="form-note">Existing tasks keep a removed label until someone edits them. Examples: bug, feature, finance, release-ready.</p>
    </form>}
    <div className="form-actions"><Button onClick={onClose} disabled={pending}>Close</Button></div>
  </Modal>;
}
