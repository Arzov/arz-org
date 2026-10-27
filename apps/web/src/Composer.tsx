import { ArrowUp, Square } from 'lucide-react';
import type { FormEvent, KeyboardEvent } from 'react';
import type { RuntimeOption } from '../../../packages/domain/src/runtimes';
import type { CatalogData } from './Catalog';
import { RuntimePicker, type RuntimeChoice } from './RuntimePicker';

/** Docked message composer: text, agent/runtime/model/effort pills, and Send that turns into Stop while a run is active. */
export function Composer({ body, onBody, choice, onChoice, agents, runtimes, running, sending, stopping, onSend, onStop, placeholder }: {
  body: string; onBody: (value: string) => void; choice: RuntimeChoice; onChoice: (choice: RuntimeChoice) => void;
  agents: CatalogData['agents']; runtimes: RuntimeOption[]; running: boolean; sending: boolean; stopping?: boolean;
  onSend: () => void; onStop?: () => void; placeholder: string;
}) {
  const ready = !sending && !running && !!body.trim() && !!choice.harness && !!choice.model;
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
    <textarea id="chat-body" rows={2} maxLength={8000} placeholder={placeholder} value={body} onChange={event => onBody(event.target.value)} onKeyDown={keyDown} />
    <div className="composer-bar">
      <RuntimePicker agents={agents} runtimes={runtimes} value={choice} onChange={onChoice} idPrefix="chat" />
      {running && onStop
        ? <button type="button" className="primary composer-send" aria-label="Stop" disabled={stopping} onClick={onStop}><Square size={12} fill="currentColor" aria-hidden="true" /></button>
        : <button type="submit" className="primary composer-send" aria-label="Send" disabled={!ready}><ArrowUp size={16} aria-hidden="true" /></button>}
    </div>
  </form>;
}
