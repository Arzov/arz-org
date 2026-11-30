import { Check, ChevronsUpDown } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useState } from 'react';
import { ApiError, acceptSession, failureMessage, request, roleLabels, userRoleLabel, type User } from './api';
import { Badge } from './ui/Badge';
import { Notice } from './ui/Notice';

/** Sidebar brand: the organization this instance is, and the person's role in it. A menu to switch appears only for a person who belongs to several (an instance from before one-organization-per-instance). */
export function OrganizationSwitcher({ user, onSessionChange, onSessionExpired }: { user: User; onSessionChange?: (user: User) => void; onSessionExpired: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const active = user.organization;
  const name = active?.name ?? 'No organization';
  const summary = <>
    {active?.logo ? <img className="workspace-monogram is-photo" src={active.logo} alt="" />
      : <span className="workspace-monogram" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>}
    <span className="organization-summary"><strong>{name}</strong><span>{userRoleLabel(user)}</span></span>
  </>;

  async function switchTo(organizationId: string) {
    if (organizationId === active?.id) return;
    setPending(true);
    setError('');
    try {
      const response = await request('/api/session/organization', { organizationId }, undefined, 'PUT');
      onSessionChange?.(acceptSession(await response.json() as { user?: User }));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setError(failureMessage(error, 'Unable to switch organization. Reload the page and try again.'));
    } finally {
      setPending(false);
    }
  }

  if (user.organizations.length < 2) return <div className="organization-switcher is-static">{summary}</div>;
  return <div className="organization-switcher-wrap">
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" className="organization-switcher" aria-label={`Switch organization, current ${name}`} disabled={pending}>
          {summary}<ChevronsUpDown className="organization-chevron" size={14} aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu-content organization-menu" align="start" sideOffset={4} collisionPadding={8}>
          <DropdownMenu.Label className="menu-label">Organizations</DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={active?.id} onValueChange={id => void switchTo(id)}>
            {user.organizations.map(organization => <DropdownMenu.RadioItem key={organization.id} value={organization.id} className="menu-item organization-option">
              <span className="organization-option-name">{organization.name}</span>
              <Badge tone={organization.role === 'admin' ? 'solid' : 'neutral'}>{roleLabels[organization.role]}</Badge>
              <span className="organization-check"><DropdownMenu.ItemIndicator><Check size={14} aria-hidden="true" /></DropdownMenu.ItemIndicator></span>
            </DropdownMenu.RadioItem>)}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
    {error && <Notice tone="error">{error}</Notice>}
  </div>;
}
