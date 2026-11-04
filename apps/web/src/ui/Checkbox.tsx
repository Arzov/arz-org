import { Check } from 'lucide-react';
import { Checkbox as Primitive } from 'radix-ui';

/** Themed checkbox with its label; keyboard and screen-reader accessible. */
export function Checkbox({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="checkbox-field" htmlFor={id}>
    <Primitive.Root id={id} className="checkbox" checked={checked} onCheckedChange={value => onChange(value === true)}>
      <Primitive.Indicator><Check size={12} strokeWidth={3} aria-hidden="true" /></Primitive.Indicator>
    </Primitive.Root>
    {label}
  </label>;
}
