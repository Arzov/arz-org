import { ChevronDown, FolderGit2, Search } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useMemo, useState } from 'react';
import { Checkbox } from './ui/Checkbox';

/**
 * The repositories a chat keeps as reference: any number of the person's own GitHub repositories, picked with a
 * searchable checklist. Picking one only names it to the agent; GitHub access still decides what it can read.
 */
export function RepositoryPicker({ value, onChange, repositories, error, disabled }: {
  value: string[]; onChange: (value: string[]) => void; repositories: string[]; error?: string; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  // Picked repositories stay listed even when GitHub no longer returns them, so they can be cleared.
  const all = useMemo(() => [...new Set([...value, ...repositories])], [value, repositories]);
  const shown = all.filter(name => name.toLowerCase().includes(query.trim().toLowerCase()));
  const toggle = (name: string, checked: boolean) => onChange(checked ? [...value, name] : value.filter(entry => entry !== name));
  const summary = !value.length ? 'No repositories' : value.length === 1 ? value[0]! : `${value.length} repositories`;
  return <Popover.Root open={open} onOpenChange={next => { setOpen(next); if (!next) setQuery(''); }}>
    <Popover.Trigger asChild>
      <button type="button" className="select-trigger is-compact" aria-label="Reference repositories" disabled={disabled} title={value.join(', ') || undefined}>
        <FolderGit2 size={13} aria-hidden="true" /><span className="select-value">{summary}</span><span className="select-icon"><ChevronDown size={14} aria-hidden="true" /></span>
      </button>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content className="select-content repository-picker" align="start" sideOffset={4} collisionPadding={8}>
        <div className="search-select-box"><Search size={13} aria-hidden="true" />
          <input className="search-select-input" type="search" aria-label="Search repositories" placeholder="Search repositories" value={query} onChange={event => setQuery(event.target.value)} />
        </div>
        <div className="repository-picker-list search-select-viewport" role="group" aria-label="Repositories">
          {shown.map(name => <Checkbox key={name} id={`reference-${name}`} label={name} checked={value.includes(name)} onChange={checked => toggle(name, checked)} />)}
          {!shown.length && <p className="search-select-empty">{error || (all.length ? 'No matches' : 'No repositories to pick yet.')}</p>}
        </div>
        {error && shown.length > 0 && <p className="form-note">{error}</p>}
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}
