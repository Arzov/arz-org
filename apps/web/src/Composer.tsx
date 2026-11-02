import { ArrowUp, Folder, Square } from 'lucide-react';
import type { FormEvent, KeyboardEvent } from 'react';
import type { RuntimeOption } from '../../../packages/domain/src/runtimes';
import type { CatalogData } from './Catalog';
import { RuntimePicker, type RuntimeChoice } from './RuntimePicker';
import { Select } from './ui/Select';

/** Docked message composer: text, agent/runtime/model/effort pills, and Send that turns into Stop while a run is active. */
export function Composer({ body, onBody, choice, onChoice, agents, runtimes, running, sending, stopping, locked = false, onSend, onStop, placeholder, projects, project = '', onProject }: {
  body: string; onBody: (value: string) => void; choice: RuntimeChoice; onChoice: (choice: RuntimeChoice) => void;
  agents: CatalogData['agents']; runtimes: RuntimeOption[]; running: boolean; sending: boolean; stopping?: boolean;
  /** Blocks typing and sending while a local runner step owns the conversation. */
  locked?: boolean;
  onSend: () => void; onStop?: () => void; placeholder: string;
  /** Optional project the chat works on ('' for none). */
  projects?: { key: string; name: string }[]; project?: string; onProject?: (key: string) => void;
}) {
  const available = runtimes.some(runtime => runtime.harness === choice.harness && runtime.installed && runtime.connected && runtime.models.some(model => model.id === choice.model));
  const ready = !sending && !running && !locked && !!body.trim() && available;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (ready) onSend();
  }
  // Enter sends, Shift+Enter adds a line, as in other chat tools.
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }
  return <form className="composer" onSubmit={submit}>
    <label className="sr-only" htmlFor="chat-body">Message</label>
    <textarea id="chat-body" rows={2} maxLength={8000} placeholder={placeholder} value={body} disabled={locked} onChange={event => onBody(event.target.value)} onKeyDown={keyDown} />
    <div className="composer-bar">
      {projects && onProject && <><label className="sr-only" htmlFor="chat-project">Project</label>
        <Select id="chat-project" compact icon={Folder} value={project} onChange={onProject} options={[{ value: '', label: 'No project' }, ...projects.map(entry => ({ value: entry.key, label: entry.name }))]} /></>}
      <RuntimePicker agents={agents} runtimes={runtimes} value={choice} onChange={onChoice} idPrefix="chat" />
      {running && onStop
        ? <button type="button" className="primary composer-send" aria-label="Stop" disabled={stopping} onClick={onStop}><Square size={12} fill="currentColor" aria-hidden="true" /></button>
        : <button type="submit" className="primary composer-send" aria-label="Send" disabled={!ready}><ArrowUp size={16} aria-hidden="true" /></button>}
    </div>
  </form>;
}
