import { ArrowUp, FileText, Folder, Paperclip, SlidersHorizontal, Square } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { safeAttachmentImage, type DraftChatAttachment } from './useChatAttachments';
import type { RuntimeOption } from '../../../packages/domain/src/runtimes';
import type { CatalogData } from './Catalog';
import { RepositoryPicker } from './RepositoryPicker';
import { RuntimePicker, type RuntimeChoice } from './RuntimePicker';
import { Select } from './ui/Select';

/** Docked message composer: text, agent/runtime/model/effort pills, and Send that turns into Stop while a run is active. */
export function Composer({ body, onBody, choice, onChoice, agents, runtimes, running, localWorking = false, sending, stopping, locked = false, onSend, onStop, placeholder, projects, project = '', onProject, references = [], onReferences, referenceOptions = [], referenceError, attachments = [], onAddFiles, onRemoveAttachment, attachmentsBusy = false, attachmentError, onRetryAttachments }: {
  body: string; onBody: (value: string) => void; choice: RuntimeChoice; onChoice: (choice: RuntimeChoice) => void;
  agents: CatalogData['agents']; runtimes: RuntimeOption[]; running: boolean; localWorking?: boolean; sending: boolean; stopping?: boolean;
  /** Blocks typing and sending while a local runner step owns the conversation. */
  locked?: boolean;
  onSend: () => void; onStop?: () => void; placeholder: string;
  /** Optional project the chat works on ('' for none). */
  projects?: { key: string; name: string }[]; project?: string; onProject?: (key: string) => void;
  /** Optional reference repositories (owner/name) for the chat, picked from the person's own GitHub repositories. */
  references?: string[]; onReferences?: (names: string[]) => void; referenceOptions?: string[]; referenceError?: string;
  attachments?: DraftChatAttachment[]; onAddFiles?: (files: File[]) => void; onRemoveAttachment?: (clientId: string) => void;
  attachmentsBusy?: boolean; attachmentError?: string | null; onRetryAttachments?: () => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  // On a phone the project, repository and model pickers hide behind a button so the message box gets the room.
  const [optionsOpen, setOptionsOpen] = useState(false);
  // The box grows with what is typed (the CSS caps it, then it scrolls) and shrinks back once the message is sent.
  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  }, [body]);
  const attachmentLocked = attachmentsBusy || sending || locked || running || stopping;
  const available = runtimes.some(runtime => runtime.harness === choice.harness && runtime.installed && runtime.connected && runtime.models.some(model => model.id === choice.model));
  const ready = !attachmentLocked && attachments.every(item => item.status === 'ready') && (!!body.trim() || attachments.length > 0) && available;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (ready) onSend();
  }
  // Enter sends and Shift+Enter adds a line, as in other chat tools. On a touch screen Enter adds the line (there is no Shift on the keyboard); the Send button sends.
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const touch = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (!touch && event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }
  return <form className="composer" onSubmit={submit}>
    <label className="sr-only" htmlFor="chat-body">Message</label>
    <textarea id="chat-body" ref={field} rows={2} maxLength={8000} placeholder={placeholder} value={body} disabled={locked || sending} onChange={event => onBody(event.target.value)} onKeyDown={keyDown} onPaste={event => {
      const direct = Array.from(event.clipboardData.files ?? []);
      const files = direct.length ? direct : Array.from(event.clipboardData.items ?? []).flatMap(item => { const file = item.kind === 'file' ? item.getAsFile() : null; return file ? [file] : []; });
      if (files.length && onAddFiles) { event.preventDefault(); if (!attachmentLocked) onAddFiles(files); }
    }} />
    {attachments.length > 0 && <ul className="composer-attachments">{attachments.map(item => <li className="attachment-card" key={item.clientId}>
      {safeAttachmentImage(item.previewUrl) && <img className="attachment-thumbnail" src={item.previewUrl} alt={item.name} />}
      {!safeAttachmentImage(item.previewUrl) && <FileText size={24} className="attachment-file-icon" aria-hidden="true" />}
      <span className="attachment-name">{item.name}</span><span className="attachment-size">{Math.ceil(item.size / 1024)} KB</span>
      <span className="attachment-status">{item.status === 'uploading' ? 'Uploading…' : item.error}</span>
      <button type="button" aria-label={`Remove attachment ${item.name}`} disabled={attachmentLocked} onClick={() => onRemoveAttachment?.(item.clientId)}>Remove</button>
    </li>)}</ul>}
    {attachmentError && <p className="error attachment-error" role="alert">{attachmentError}</p>}
    {attachments.some(item => item.status === 'error') && onRetryAttachments && <button type="button" className="ghost" disabled={attachmentLocked} onClick={onRetryAttachments}>Retry attachments</button>}
    {attachments.length > 0 && <p className="form-note attachment-hint">Image and document understanding depends on the selected model and runtime.</p>}
    <div className="composer-bar">
      {onAddFiles && <><input ref={picker} type="file" className="sr-only" multiple aria-label="Attach files" disabled={attachmentLocked} onChange={event => {
        const files = Array.from(event.target.files ?? []); if (files.length) onAddFiles(files); event.target.value = '';
      }} /><button type="button" className="composer-attach" aria-label="Choose attachments" title="Attach files" disabled={attachmentLocked} onClick={() => picker.current?.click()}><Paperclip size={16} aria-hidden="true" /></button></>}
      <button type="button" className={`composer-options-toggle${optionsOpen ? ' is-open' : ''}`} aria-label="Chat options" title="Project, repositories and model" aria-expanded={optionsOpen} aria-controls="composer-options" onClick={() => setOptionsOpen(open => !open)}><SlidersHorizontal size={16} aria-hidden="true" /></button>
      <div id="composer-options" className={`composer-options${optionsOpen ? ' is-open' : ''}`}>
      {projects && onProject && <><label className="sr-only" htmlFor="chat-project">Project</label>
        <Select id="chat-project" compact icon={Folder} value={project} onChange={onProject} options={[{ value: '', label: 'No project' }, ...projects.map(entry => ({ value: entry.key, label: entry.name }))]} /></>}
      {onReferences && <RepositoryPicker value={references} onChange={onReferences} repositories={referenceOptions} error={referenceError} />}
      <RuntimePicker agents={agents} runtimes={runtimes} value={choice} onChange={onChoice} idPrefix="chat" />
      </div>
      <span className="composer-actions">
        {(running || localWorking) && onStop && <button type="button" className="primary composer-send" aria-label={stopping ? 'Stopping…' : 'Stop'} aria-busy={stopping || undefined} disabled={stopping} onClick={onStop}><Square size={12} fill="currentColor" aria-hidden="true" /></button>}
        {(!running || !onStop) && <button type="submit" className="primary composer-send" aria-label="Send" disabled={!ready}><ArrowUp size={16} aria-hidden="true" /></button>}
      </span>
    </div>
  </form>;
}
