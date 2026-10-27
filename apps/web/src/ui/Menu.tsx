import { Ellipsis, type LucideIcon } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

export interface MenuAction { label: string; icon?: LucideIcon; danger?: boolean; onSelect: () => void }

/** Overflow menu: an icon trigger that opens a themed list of actions. */
export function Menu({ label, actions }: { label: string; actions: MenuAction[] }) {
  return <DropdownMenu.Root>
    <DropdownMenu.Trigger asChild>
      <button type="button" className="ghost icon-button menu-trigger" aria-label={label}><Ellipsis size={16} aria-hidden="true" /></button>
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content className="menu-content" align="end" sideOffset={4} collisionPadding={8}>
        {actions.map(({ label: text, icon: Icon, danger, onSelect }) => <DropdownMenu.Item key={text} className={`menu-item${danger ? ' is-danger' : ''}`} onSelect={onSelect}>
          {Icon && <Icon size={14} aria-hidden="true" />}{text}
        </DropdownMenu.Item>)}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>;
}
