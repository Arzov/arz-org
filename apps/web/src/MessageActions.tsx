import { Check, Copy, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/** Copies text with the Clipboard API, or a hidden textarea where the browser has none (plain HTTP, older browsers). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { return false; }
  try {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    return copied;
  } catch { return false; }
}

/** Small icon buttons under a message, shown on hover or focus: copy it, and (your own messages) send it again. */
export function MessageActions({ text, copyLabel, onResend, resendDisabled, align = 'start' }: {
  text: string; copyLabel: string; onResend?: () => void; resendDisabled?: boolean; align?: 'start' | 'end';
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    setState(await copyText(text) ? 'copied' : 'failed');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 2000);
  }
  const label = state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : copyLabel;
  return <div className={`message-actions is-${align}`}>
    <button type="button" className="ghost icon-button" aria-label={label} title={label} data-state={state} onClick={() => void copy()}>
      {state === 'copied' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
    </button>
    {onResend && <button type="button" className="ghost icon-button" aria-label="Resend message" title="Resend message" disabled={resendDisabled} onClick={onResend}>
      <RotateCcw size={14} aria-hidden="true" />
    </button>}
  </div>;
}
