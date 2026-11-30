import { Check, ChevronDown, Search, type LucideIcon } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useEffect, useMemo, useRef, useState } from 'react';

export interface SearchSelectOption { value: string; label: string; group?: string; disabled?: boolean }

/**
 * The one searchable select control. Same trigger and option roles as `Select`, plus an input that filters by
 * label or value, so long lists (for example every OpenCode model) stay usable with a keyboard or a mouse.
 */
export function SearchSelect({ id, value, onChange, options, disabled, compact, icon: Icon, ariaLabel, searchLabel, emptyLabel = 'No matches', placeholder = '' }: {
  id: string; value: string; onChange: (value: string) => void; options: SearchSelectOption[];
  disabled?: boolean; compact?: boolean; icon?: LucideIcon; ariaLabel?: string; searchLabel?: string; emptyLabel?: string; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // Only keyboard movement may scroll the list; opening it or filtering must not jump away from what the person sees.
  const keyboardScroll = useRef(false);
  const current = options.find(option => option.value === value);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle ? options.filter(option => `${option.label} ${option.value} ${option.group ?? ''}`.toLowerCase().includes(needle)) : options;
  }, [options, query]);
  // Keyboard movement skips disabled entries, so Enter never selects a provider that is not connected.
  const movable = filtered.map((option, index) => option.disabled ? -1 : index).filter(index => index >= 0);
  const step = (direction: 1 | -1) => {
    if (!movable.length) return;
    const at = movable.indexOf(active);
    const next = at < 0 ? (direction > 0 ? movable[0]! : movable[movable.length - 1]!) : movable[Math.min(movable.length - 1, Math.max(0, at + direction))]!;
    keyboardScroll.current = true;
    setActive(next);
  };

  // Opening starts a fresh search at the current choice. Only opening does: the parent rebuilds `options` on every render
  // (a chat refreshes every few seconds), and resetting on that wiped what the person was typing.
  function openChange(next: boolean) {
    if (next) { setQuery(''); setActive(Math.max(0, options.findIndex(option => option.value === value))); }
    setOpen(next);
  }

  useEffect(() => {
    if (!open || !keyboardScroll.current) return;
    keyboardScroll.current = false;
    const item = list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    item?.scrollIntoView?.({ block: 'nearest' });
  }, [active, open]);

  function pick(option: SearchSelectOption) {
    onChange(option.value);
    setOpen(false);
  }

  function key(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') { event.preventDefault(); step(1); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); step(-1); }
    else if (event.key === 'Enter') { event.preventDefault(); const option = filtered[active]; if (option && !option.disabled) pick(option); }
    else if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
  }

  return <Popover.Root open={open} onOpenChange={openChange}>
    <Popover.Trigger asChild>
      <button type="button" id={id} className={`select-trigger${compact ? ' is-compact' : ''}`} aria-label={ariaLabel} disabled={disabled} aria-haspopup="listbox" aria-expanded={open}>
        {Icon && <Icon size={13} aria-hidden="true" />}
        <span className="select-value">{current?.label ?? placeholder}</span>
        <span className="select-icon"><ChevronDown size={14} aria-hidden="true" /></span>
      </button>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content className="select-content" sideOffset={4} collisionPadding={8} onOpenAutoFocus={event => { event.preventDefault(); input.current?.focus(); }}>
        <div className="search-select-box"><Search size={13} aria-hidden="true" />
          <input ref={input} className="search-select-input" type="text" role="combobox" aria-expanded="true" aria-controls={`${id}-list`}
            aria-autocomplete="list" aria-label={searchLabel ?? 'Search options'} aria-activedescendant={filtered[active] ? `${id}-option-${active}` : undefined}
            placeholder={searchLabel ?? 'Search options'} value={query} onChange={event => { setQuery(event.target.value); setActive(0); if (list.current) list.current.scrollTop = 0; }} onKeyDown={key} />
        </div>
        <div ref={list} id={`${id}-list`} role="listbox" aria-label={ariaLabel} className="select-viewport search-select-viewport">
          {filtered.map((option, index) => {
            const heading = option.group && option.group !== filtered[index - 1]?.group;
            return <div key={option.value} role="presentation">
              {heading && <p className="search-select-group" role="presentation">{option.group}</p>}
              <button type="button" id={`${id}-option-${index}`} data-index={index} role="option"
                aria-selected={option.value === value} aria-disabled={option.disabled} disabled={option.disabled} tabIndex={-1}
                className={`select-item${index === active ? ' is-active' : ''}`}
                onMouseEnter={() => { if (!option.disabled) setActive(index); }} onClick={() => { if (!option.disabled) pick(option); }}>
                <span>{option.label}</span>
                {option.value === value && <span className="select-check"><Check size={14} aria-hidden="true" /></span>}
              </button>
            </div>;
          })}
          {!filtered.length && <p className="search-select-empty" role="status">{emptyLabel}</p>}
        </div>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}
