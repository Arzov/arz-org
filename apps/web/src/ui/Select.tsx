import { Check, ChevronDown, type LucideIcon } from 'lucide-react';
import { Select as Primitive } from 'radix-ui';

export interface SelectOption { value: string; label: string; disabled?: boolean }
/** Radix reserves the empty value, so "no selection" travels as this sentinel internally. */
const NONE = '__none__';

/** The one select control: themed trigger and listbox, keyboard and screen-reader accessible. */
export function Select({ id, value, onChange, options, disabled, compact, icon: Icon, ariaLabel, ariaDescribedBy }: {
  id: string; value: string; onChange: (value: string) => void; options: SelectOption[];
  disabled?: boolean; compact?: boolean; icon?: LucideIcon; ariaLabel?: string; ariaDescribedBy?: string;
}) {
  const current = options.find(option => option.value === value);
  return <Primitive.Root value={value === '' ? NONE : value} onValueChange={next => onChange(next === NONE ? '' : next)} disabled={disabled}>
    <Primitive.Trigger id={id} className={`select-trigger${compact ? ' is-compact' : ''}`} aria-label={ariaLabel} aria-describedby={ariaDescribedBy}>
      {Icon && <Icon size={13} aria-hidden="true" />}
      <Primitive.Value>{current?.label ?? ''}</Primitive.Value>
      <Primitive.Icon className="select-icon"><ChevronDown size={14} aria-hidden="true" /></Primitive.Icon>
    </Primitive.Trigger>
    <Primitive.Portal>
      <Primitive.Content className="select-content" position="popper" sideOffset={4} collisionPadding={8}>
        <Primitive.Viewport className="select-viewport">
          {options.map(option => <Primitive.Item key={option.value || NONE} value={option.value || NONE} disabled={option.disabled} className="select-item">
            <Primitive.ItemText>{option.label}</Primitive.ItemText>
            <Primitive.ItemIndicator className="select-check"><Check size={14} aria-hidden="true" /></Primitive.ItemIndicator>
          </Primitive.Item>)}
        </Primitive.Viewport>
      </Primitive.Content>
    </Primitive.Portal>
  </Primitive.Root>;
}
