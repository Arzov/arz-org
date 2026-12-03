import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

const storageKey = 'zorg-theme';

function initialTheme(): Theme {
  try { return localStorage.getItem(storageKey) === 'dark' ? 'dark' : 'light'; }
  catch { return 'light'; }
}

/** The person's light or dark choice, applied to the document and remembered in this browser. */
export function useTheme() {
  const [theme, setTheme] = useState(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => { delete document.documentElement.dataset.theme; };
  }, [theme]);
  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try { localStorage.setItem(storageKey, next); } catch { /* Storage is optional; never block navigation. */ }
  }
  return { theme, toggleTheme };
}

/** `iconOnly` keeps the label for assistive technology and as a tooltip when the text is hidden. */
export function ThemeToggle({ theme, onToggle, iconOnly = false }: { theme: Theme; onToggle: () => void; iconOnly?: boolean }) {
  const label = `Theme: ${theme === 'light' ? 'Light' : 'Dark'}`;
  return <button className="theme-toggle" type="button" aria-label={iconOnly ? label : undefined} title={iconOnly ? label : undefined} onClick={onToggle}>
    {theme === 'light' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />} <span className="nav-label">{label}</span>
  </button>;
}
