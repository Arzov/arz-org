import { Eye, Pencil } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ApiError, failureMessage, request } from './api';
import { Markdown } from './Markdown';
import { Modal } from './Modal';
import { Button } from './ui/Button';
import { Notice } from './ui/Notice';

/** The `ORG` task that records a definition change. */
export interface RecordedTask { identifier: string }
export interface Version { number: number; authorName: string; note: string; createdAt: string; task: string | null }

export async function send<T>(path: string, body?: object, method?: 'PUT' | 'DELETE'): Promise<T> {
  return await (await request(path, body, undefined, method)).json() as T;
}

export const expired = (error: unknown) => error instanceof ApiError && error.status === 401;

/** The server's explanation for 4xx answers (except 429); generic text otherwise. */
export function writeFailure(error: unknown, fallback: string) {
  return failureMessage(error, error instanceof ApiError && error.detail ? error.detail : fallback);
}

export const recorded = (message: string, task?: RecordedTask | null) => task ? `${message} Recorded as ${task.identifier}.` : message;

/** Lowercase slug from a name: letters, numbers and single hyphens, starting with a letter. */
export function keyFrom(name: string, max: number) {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+/, '').slice(0, max).replace(/-+$/, '');
}
/** Organization and project keys: three uppercase letters, typed or derived from the name's letters. */
export const threeLetters = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
export const organizationKey = threeLetters;
export const THREE_LETTERS = /^[A-Z]{3}$/;
/** Keeps what the person types as a key, replacing characters keys cannot hold. */
export const typedKey = (value: string, max: number) => value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, max);

/** Pending state and error text for one write; 401 ends the session. */
export function useWrite(onSessionExpired: () => void) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function run<T>(action: () => Promise<T>, fallback: string): Promise<T | undefined> {
    setPending(true);
    setError('');
    try { return await action(); }
    catch (caught) {
      if (expired(caught)) onSessionExpired();
      else setError(writeFailure(caught, fallback));
      return undefined;
    } finally { setPending(false); }
  }
  return { pending, error, setError, run };
}

/** Markdown source with an Edit / Preview toggle. */
export function MarkdownField({ id, label, value, onChange, hint, rows = 10 }: { id: string; label: string; value: string; onChange: (value: string) => void; hint: ReactNode; rows?: number }) {
  const [preview, setPreview] = useState(false);
  return <div className="description-field">
    <div className="description-toolbar"><label htmlFor={id}>{label}</label>
      <Button variant="ghost" icon={preview ? Pencil : Eye} onClick={() => setPreview(!preview)}>{preview ? 'Edit' : 'Preview'}</Button></div>
    {preview ? <div className="description-preview"><Markdown>{value || '_Nothing yet._'}</Markdown></div>
      : <textarea id={id} className="mono" rows={rows} value={value} aria-describedby={`${id}-hint`} onChange={event => onChange(event.target.value)} />}
    <p className="form-note" id={`${id}-hint`}>{hint}</p>
  </div>;
}

/** Destructive confirmation; the server's refusal (for example "Reassign its subagents first.") stays in the dialog. */
export function Confirm({ title, action, pending, error, onConfirm, onClose, children }: {
  title: string; action: string; pending: boolean; error: string; onConfirm: () => void; onClose: () => void; children: ReactNode;
}) {
  return <Modal title={title} busy={pending} onClose={onClose}>
    {children}
    {error && <Notice tone="error">{error}</Notice>}
    <div className="form-actions">
      <Button onClick={onClose} disabled={pending}>Cancel</Button>
      <Button variant="danger" className="solid" onClick={onConfirm} disabled={pending}>{pending ? 'Working…' : action}</Button>
    </div>
  </Modal>;
}

export function VersionHistory({ versions }: { versions: Version[] }) {
  return <section className="version-history" aria-labelledby="version-history-title">
    <h3 id="version-history-title">History</h3>
    {versions.length ? <ol className="version-list" aria-label="Version history">{versions.map(version => <li key={version.number}>
      <strong>Version {version.number}</strong>
      <span className="muted"> · {version.authorName} · <time dateTime={version.createdAt}>{new Date(version.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</time>{version.task && <> · <code>{version.task}</code></>}</span>
      {version.note && <p>{version.note}</p>}
    </li>)}</ol> : <p className="muted">No earlier versions.</p>}
  </section>;
}
