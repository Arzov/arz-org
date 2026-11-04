import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { ApiError, acceptSession, failureMessage, request, roleLabels, type Organization, type User } from './api';
import { expired, organizationKey, send, THREE_LETTERS, threeLetters, writeFailure } from './Definitions';
import { Modal } from './Modal';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Notice } from './ui/Notice';

/** Creates an organization, then switches the session to it. */
function CreateOrganization({ onClose, onSessionChange, onSessionExpired }: { onClose: () => void; onSessionChange?: (user: User) => void; onSessionExpired: () => void }) {
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [keyEdited, setKeyEdited] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError('');
    let created: Organization | undefined;
    try {
      created = (await send<{ organization: Organization }>('/api/organizations', { name: name.trim(), key })).organization;
      const session = acceptSession(await send<{ user?: User }>('/api/session/organization', { organizationId: created.id }, 'PUT'));
      onSessionChange?.(session);
    } catch (caught) {
      if (expired(caught)) onSessionExpired();
      else setError(created ? `${created.name} was created, but switching to it failed. Reload the page to open it.` : writeFailure(caught, 'Unable to create the organization.'));
    } finally {
      setPending(false);
    }
  }

  return <Modal title="Create organization" onClose={onClose} busy={pending}>
    <p className="muted">You become its admin. It starts with a CEO agent; switch between organizations from this menu.</p>
    <form onSubmit={submit} aria-busy={pending}><fieldset disabled={pending}>
      <Field id="new-organization-name" label="Organization name"><input id="new-organization-name" maxLength={80} required value={name}
        onChange={event => { const value = event.target.value; setName(value); if (!keyEdited) setKey(organizationKey(value)); }} /></Field>
      <Field id="new-organization-key" label="Organization key" hint="Three uppercase letters, like ACM.">
        <input id="new-organization-key" className="mono" required minLength={3} maxLength={3} pattern="[A-Z]{3}" aria-describedby="new-organization-key-hint" value={key}
          onChange={event => { setKeyEdited(true); setKey(threeLetters(event.target.value)); }} /></Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="form-actions"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" disabled={!name.trim() || !THREE_LETTERS.test(key)}>{pending ? 'Creating…' : 'Create organization'}</Button></div>
    </fieldset></form>
  </Modal>;
}

/** Sidebar brand: the active organization and the user's role there; a menu to switch or, for admins, create organizations. */
export function OrganizationSwitcher({ user, onSessionChange, onSessionExpired }: { user: User; onSessionChange?: (user: User) => void; onSessionExpired: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const active = user.organization;
  const name = active?.name ?? 'No organization';
  const canCreate = user.instanceOwner || user.organizations.some(organization => organization.role === 'admin');
  const summary = <>
    {active?.logo ? <img className="workspace-monogram is-photo" src={active.logo} alt="" />
      : <span className="workspace-monogram" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>}
    <span className="organization-summary"><strong>{name}</strong><span>{roleLabels[user.role]}</span></span>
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

  if (user.organizations.length < 2 && !canCreate) return <div className="organization-switcher is-static">{summary}</div>;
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
          {canCreate && <>
            <DropdownMenu.Separator className="menu-separator" />
            <DropdownMenu.Item className="menu-item" onSelect={() => setCreating(true)}><Plus size={14} aria-hidden="true" />Create organization</DropdownMenu.Item>
          </>}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
    {error && <Notice tone="error">{error}</Notice>}
    {/* The dialog leaves the sidebar so the mobile drawer cannot clip or trap it. */}
    {creating && createPortal(<CreateOrganization onSessionChange={onSessionChange} onSessionExpired={onSessionExpired} onClose={() => setCreating(false)} />, document.body)}
  </div>;
}
