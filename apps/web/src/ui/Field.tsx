import type { ReactNode } from 'react';

/** Label, control and optional hint. The control receives `id`; the hint is linked with `aria-describedby` by the caller. */
export function Field({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    {children}
    {hint && <p className="form-note" id={`${id}-hint`}>{hint}</p>}
  </div>;
}
