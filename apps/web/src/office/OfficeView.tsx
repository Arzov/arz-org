import { Maximize2, Minus, MessageSquare, Plus, RotateCcw, RotateCw, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, request } from '../api';
import type { Agent } from '../Catalog';
import { Badge, type BadgeTone } from '../ui/Badge';
import { Button } from '../ui/Button';
import { describe, type OfficeAgent, type OfficeState } from './behavior';
import { OfficeScene } from './scene';
import { buildLayout } from './layout';
import { agentColor, readPalette } from './palette';
import { avatars } from './avatars';
import { Portrait } from '../AgentAvatar';

const POLL_MS = 4000;
const LABELS: Record<OfficeState, string> = { working: 'Working', waiting: 'Needs you', stuck: 'Stuck', done: 'Finished', idle: 'Idle' };
const TONES: Record<OfficeState, BadgeTone> = { working: 'brand', waiting: 'danger', stuck: 'warning', done: 'success', idle: 'neutral' };
const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The agent office: every agent of the organization at its desk in a small 3D office, as a toy mascot, moving as it works in your
 * chats. Only your own chats are read. Pick an agent to see what it is doing and open that chat.
 */
export function OfficeView({ agents, slots, onOpenChat, onSessionExpired }: { agents: Agent[]; slots: Map<string, number>; onOpenChat?: (sessionId: string) => void; onSessionExpired: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const engine = useRef<OfficeScene | null>(null);
  const [states, setStates] = useState<OfficeAgent[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [drawable, setDrawable] = useState(true);
  const shape = JSON.stringify(agents.map(agent => [agent.key, agent.reportsTo, agent.name]));
  const layout = useMemo(() => buildLayout(agents), [shape]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = (key: string) => agents.find(agent => agent.key === key)?.name ?? key;
  const expired = useRef(onSessionExpired); expired.current = onSessionExpired;

  // One engine per canvas; the theme and size are followed live.
  useEffect(() => {
    const element = canvas.current, tags = overlay.current;
    if (!element || !tags) return;
    const office = new OfficeScene(element, tags, readPalette(), { onSelect: setSelected, reducedMotion });
    engine.current = office;
    setDrawable(office.drawable);
    if (!office.drawable) return () => { office.destroy(); engine.current = null; };
    office.start();
    const themed = new MutationObserver(() => office.setPalette(readPalette()));
    themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
    const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(() => office.fit()) : null;
    sized?.observe(element);
    return () => { themed.disconnect(); sized?.disconnect(); office.destroy(); engine.current = null; };
  }, []);

  useEffect(() => {
    const palette = readPalette();
    const order = [...layout.desks.keys()];
    engine.current?.setScene(layout, order.map(key => {
      const avatar = slots.get(key)!;
      return { key, name: name(key), avatar, color: agentColor(palette, avatars[avatar].jacket) };
    }));
    if (states) engine.current?.setStates(states);
  }, [layout, slots]); // eslint-disable-line react-hooks/exhaustive-deps

  // Read the office every few seconds while the tab is visible, and right away when it comes back.
  useEffect(() => {
    let cancelled = false, timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      clearTimeout(timer);
      try {
        const data = await (await request('/api/office')).json() as { agents: OfficeAgent[] };
        if (cancelled) return;
        setStates(data.agents); setError('');
        engine.current?.setStates(data.agents);
      } catch (caught) {
        if (cancelled) return;
        if (caught instanceof ApiError && caught.status === 401) { expired.current(); return; }
        setError('Unable to read what the agents are doing. Trying again…');
      }
      if (!cancelled) timer = setTimeout(() => { if (document.visibilityState === 'visible') void read(); else timer = setTimeout(read, POLL_MS); }, POLL_MS);
    };
    const visible = () => { if (document.visibilityState === 'visible') void read(); };
    void read();
    document.addEventListener('visibilitychange', visible);
    return () => { cancelled = true; clearTimeout(timer); document.removeEventListener('visibilitychange', visible); };
  }, []);

  useEffect(() => { engine.current?.select(selected); }, [selected]);
  const byKey = new Map((states ?? []).map(entry => [entry.key, entry]));
  const counts = (['working', 'waiting', 'stuck', 'done', 'idle'] as OfficeState[]).map(state => [state, agents.filter(agent => (byKey.get(agent.key)?.state ?? 'idle') === state).length] as const).filter(([, count]) => count > 0);
  const chosen = selected ? agents.find(agent => agent.key === selected) : undefined;
  const chosenState = chosen ? byKey.get(chosen.key) : undefined;

  return <section className="office" aria-label="Agent office">
    <div className="office-toolbar">
      <p className="form-note">Your agents at work: they move as they work in your chats. Only your own chats are shown.</p>
      <div className="office-legend" aria-label="Agents by state">{counts.map(([state, count]) => <Badge key={state} tone={TONES[state]}>{LABELS[state]} {count}</Badge>)}</div>
      {drawable && <div className="button-group office-zoom">
        <Button icon={Minus} iconOnly aria-label="Zoom out" onClick={() => engine.current?.zoom(-1)} />
        <Button icon={Maximize2} iconOnly aria-label="Fit the office" onClick={() => engine.current?.fit()} />
        <Button icon={Plus} iconOnly aria-label="Zoom in" onClick={() => engine.current?.zoom(1)} />
        <Button icon={RotateCcw} iconOnly aria-label="Turn the room left" onClick={() => engine.current?.rotate(-1)} />
        <Button icon={RotateCw} iconOnly aria-label="Turn the room right" onClick={() => engine.current?.rotate(1)} />
      </div>}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    <div className={`office-stage${chosen ? ' has-panel' : ''}`}>
      <canvas ref={canvas} className="office-canvas" role="img" aria-label="3D office with your agents" hidden={!drawable} />
      <div ref={overlay} className="office-tags" aria-hidden="true" hidden={!drawable} />
      {!drawable && <p className="muted office-fallback">This browser cannot draw the office in 3D. The list below shows what each agent is doing.</p>}
      {chosen && <aside className="office-panel card" aria-label={`${chosen.name} in the office`}>
        <div className="card-title"><Portrait avatar={avatars[slots.get(chosen.key)!]} />
          <div className="office-identity">
            <h2>{chosen.name}</h2>
            <Badge tone={TONES[chosenState?.state ?? 'idle']}>{LABELS[chosenState?.state ?? 'idle']}</Badge>
          </div>
          <Button icon={X} iconOnly aria-label="Close agent details" onClick={() => setSelected(null)} /></div>
        <p className="card-description">{describe(chosenState, name)}</p>
        {!!chosenState?.sessions.length && <ul className="office-sessions">{chosenState.sessions.map(session => <li key={`${session.id}:${session.state}`}>
          <strong>{session.title}</strong>
          <span className="muted">{LABELS[session.state]}{session.step ? ` · ${session.step}` : ''}</span>
          {onOpenChat && <Button icon={MessageSquare} onClick={() => onOpenChat(session.id)}>Open chat</Button>}
        </li>)}</ul>}
      </aside>}
    </div>
    {/* The same picture in words, for screen readers and when the canvas cannot draw. */}
    <ul className={drawable ? 'sr-only' : 'office-list'} aria-label="What each agent is doing">
      {agents.map(agent => <li key={agent.key}>
        <button type="button" className="link-button" onClick={() => setSelected(agent.key)}>{agent.name}</button>: {LABELS[byKey.get(agent.key)?.state ?? 'idle']} · {describe(byKey.get(agent.key), name)}
      </li>)}
    </ul>
  </section>;
}
