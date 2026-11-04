import type { ReactNode } from 'react';

/** Page title (the only h1), one-line purpose, and the page's primary actions on the right. */
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return <header className="page-header">
    <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {actions && <div className="button-group">{actions}</div>}
  </header>;
}
