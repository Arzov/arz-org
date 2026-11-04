import type { LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

/** The one button: primary (one per view), secondary (default), ghost (toolbar, low emphasis), danger (destructive). */
export function Button({ variant = 'secondary', icon: Icon, iconOnly = false, className = '', children, type = 'button', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; icon?: LucideIcon; iconOnly?: boolean }) {
  const classes = [variant === 'secondary' ? '' : variant, iconOnly ? 'icon-button' : '', className].filter(Boolean).join(' ');
  return <button type={type} className={classes || undefined} {...props}>{Icon && <Icon size={iconOnly ? 16 : 15} aria-hidden="true" />}{children}</button>;
}
