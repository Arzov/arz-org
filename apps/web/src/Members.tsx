import { Copy, MailX, UserMinus } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, failureMessage, OWNER_LABEL, request, roleLabels, type Role, type User } from './api';
import { Modal } from './Modal';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Menu } from './ui/Menu';
import { Notice } from './ui/Notice';
import { PageHeader } from './ui/PageHeader';
import { Select } from './ui/Select';

interface Member { userId: string; name: string; email: string; role: Role; joinedAt: string; you: boolean; instanceOwner?: boolean }
interface PendingInvitation { email: string; name: string; role: Role; expiresAt: string; expired: boolean; invitationToken: string | null }
const day = (value: string) => new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const roleOptions = (Object.keys(roleLabels) as Role[]).map(value => ({ value, label: roleLabels[value] }));

/** The server's own explanation (for example "An organization needs at least one admin."), else the fallback. */
function reason(error: unknown, fallback: string) {
  return failureMessage(error, error instanceof ApiError && error.detail ? error.detail : fallback);
}
const unauthorized = (error: unknown) => error instanceof ApiError && error.status === 401;

export function InviteMember({ onSessionExpired, onInvited }: { onSessionExpired: () => void; onInvited?: () => void }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('collaborator');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [invitation, setInvitation] = useState<{ link: string; expiresAt: string; published: boolean } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError('');
    setInvitation(null);
    try {
      const response = await request('/api/invitations', { email: email.trim(), name: name.trim(), role });
      const data = await response.json() as { invitationToken: string; expiresAt: string; origin?: string | null };
      if (!data.invitationToken || !data.expiresAt) throw new Error('Invalid invitation response');
      // A published app links to its public address; otherwise the link keeps this browser's own origin.
      const url = new URL(window.location.pathname, data.origin || window.location.origin);
      url.hash = new URLSearchParams({ invite: data.invitationToken }).toString();
      setInvitation({ link: url.href, expiresAt: data.expiresAt, published: Boolean(data.origin) });
      setEmail('');
      setName('');
      onInvited?.();
    } catch (error) {
      if (unauthorized(error)) onSessionExpired();
      else setError(reason(error, 'Unable to create an invitation. Check the details and your administrator access.'));
    } finally {
      setPending(false);
    }
  }

  return <section className="invite-panel" aria-labelledby="invite-title">
    <div><h2 id="invite-title">Invite a member</h2><p className="muted">Create a single-use link and choose the role the person joins with; you can change it later. Share it privately; it expires and works once.</p></div>
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending}>
        <label htmlFor="invite-name">Member name</label>
        <input id="invite-name" autoComplete="off" required value={name} onChange={event => setName(event.target.value)} />
        <label htmlFor="invite-email">Member email</label>
        <input id="invite-email" type="email" autoComplete="off" required value={email} onChange={event => setEmail(event.target.value)} />
        <label htmlFor="invite-role">Role</label>
        <Select id="invite-role" ariaLabel="Role for the new member" value={role} options={roleOptions} onChange={value => setRole(value as Role)} />
        <button type="submit" className="primary">{pending ? 'Creating invitation…' : 'Create invitation'}</button>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
    {invitation && <div className="invitation-result" role="status">
      <h3>Single-use invitation ready</h3>
      <p>Copy this link and share it privately. It is shown only here and disappears when you leave or dismiss it.</p>
      <label htmlFor="invitation-link">Private invitation link</label>
      <input id="invitation-link" readOnly value={invitation.link} onFocus={event => event.target.select()} />
      {!invitation.published && <p className="form-note">The app is not published, so this link uses this browser's address and may only open on this network.</p>}
      <p className="form-note">Expires: <time dateTime={invitation.expiresAt}>{invitation.expiresAt}</time></p>
      <button type="button" onClick={() => setInvitation(null)}>Dismiss private link</button>
    </div>}
  </section>;
}

/** Everyone in the active organization; admins also manage roles, removals and invitations. */
export function MembersPage({ user, onSessionExpired, onRoleChange }: { user: User; onSessionExpired: () => void; onRoleChange: (role: Role) => void }) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [removing, setRemoving] = useState<Member | null>(null);
  const [removeError, setRemoveError] = useState('');
  const [pending, setPending] = useState(false);
  const [invitations, setInvitations] = useState<PendingInvitation[]>([]);
  const [invitationOrigin, setInvitationOrigin] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<PendingInvitation | null>(null);
  const admin = user.role === 'admin';

  const loadInvitations = useCallback(() => {
    if (!admin) return;
    void request('/api/organization/invitations').then(async response => {
      const data = await response.json() as { invitations?: PendingInvitation[]; origin?: string | null };
      setInvitations(Array.isArray(data.invitations) ? data.invitations : []);
      setInvitationOrigin(data.origin ?? null);
    }).catch(error => { if (unauthorized(error)) onSessionExpired(); });
  }, [admin, onSessionExpired]);
  useEffect(loadInvitations, [loadInvitations]);

  /** The same link the invitee was given: a published app links to its public address, else this browser's own. */
  async function copyLink(invitation: PendingInvitation) {
    setError('');
    setNotice('');
    if (!invitation.invitationToken) { setError('This invitation was made before its link could be copied. Cancel it and invite again.'); return; }
    const url = new URL(window.location.pathname, invitationOrigin || window.location.origin);
    url.hash = new URLSearchParams({ invite: invitation.invitationToken }).toString();
    try { await navigator.clipboard.writeText(url.href); setNotice(`Invitation link for ${invitation.name} copied.`); }
    catch { setError('Unable to copy the link. Allow clipboard access and try again.'); }
  }

  async function cancelInvitation(invitation: PendingInvitation) {
    setPending(true);
    setRemoveError('');
    try {
      await request(`/api/organization/invitations/${encodeURIComponent(invitation.email)}`, undefined, undefined, 'DELETE');
      setInvitations(list => list.filter(item => item.email !== invitation.email));
      setCancelling(null);
      setNotice(`The invitation for ${invitation.name} was cancelled; its link no longer works.`);
    } catch (error) {
      if (unauthorized(error)) onSessionExpired();
      else setRemoveError(reason(error, 'Unable to cancel this invitation. Reload the page and try again.'));
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    setLoadError('');
    void request('/api/organization/members').then(async response => {
      const data = await response.json() as { members?: Member[] };
      if (!Array.isArray(data.members)) throw new Error('Invalid members response');
      setMembers(data.members);
    }).catch(error => {
      if (unauthorized(error)) onSessionExpired();
      else setLoadError(failureMessage(error, 'Unable to load members. Check your connection and try again.'));
    });
  }, [attempt, onSessionExpired]);

  async function changeRole(member: Member, role: Role) {
    setError('');
    setNotice('');
    try {
      const response = await request(`/api/organization/members/${encodeURIComponent(member.userId)}`, { role }, undefined, 'PATCH');
      const { member: updated } = await response.json() as { member: Member };
      setMembers(list => list!.map(item => item.userId === member.userId ? { ...item, role: updated.role } : item));
      setNotice(`${member.name} now has the ${roleLabels[updated.role]} role.`);
      if (member.you) onRoleChange(updated.role);
    } catch (error) {
      if (unauthorized(error)) onSessionExpired();
      else setError(reason(error, 'Unable to change the role. Reload the page and try again.'));
    }
  }

  async function remove(member: Member) {
    setPending(true);
    setRemoveError('');
    try {
      await request(`/api/organization/members/${encodeURIComponent(member.userId)}`, undefined, undefined, 'DELETE');
      setMembers(list => list!.filter(item => item.userId !== member.userId));
      setRemoving(null);
      setNotice(`${member.name} was removed from the organization.`);
    } catch (error) {
      if (unauthorized(error)) onSessionExpired();
      else setRemoveError(reason(error, 'Unable to remove this member. Reload the page and try again.'));
    } finally {
      setPending(false);
    }
  }

  return <div className="catalog">
    <PageHeader title="Members" description={admin ? 'People in this organization and their roles. Invite new members by private link.' : 'People in this organization and their roles.'} />
    {loadError && <div className="members-error"><Notice tone="error">{loadError}</Notice><Button onClick={() => setAttempt(value => value + 1)}>Retry members</Button></div>}
    {notice && <Notice tone="success">{notice}</Notice>}
    {error && <Notice tone="error">{error}</Notice>}
    {!members ? !loadError && <p role="status" className="loading">Loading members…</p>
      : <ul className="member-list" aria-label="Members">{members.map(member => <li className="member-row" key={member.userId}>
        <span className="avatar" aria-hidden="true">{member.name.slice(0, 1).toUpperCase()}</span>
        <div className="member-identity">
          <span className="member-name"><strong>{member.name}</strong>{member.you && <Badge tone="brand">You</Badge>}</span>
          <span className="member-email">{member.email}</span>
        </div>
        <span className="member-joined">Joined <time dateTime={member.joinedAt}>{new Date(member.joinedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</time></span>
        {member.instanceOwner
          ? <Badge tone="solid">{OWNER_LABEL}</Badge>
          : admin
          ? <Select id={`member-role-${member.userId}`} compact ariaLabel={`Role for ${member.name}`} value={member.role} options={roleOptions} onChange={value => void changeRole(member, value as Role)} />
          : <Badge tone={member.role === 'admin' ? 'solid' : 'neutral'}>{roleLabels[member.role]}</Badge>}
        {admin && !member.you && !member.instanceOwner ? <Menu label={`Actions for ${member.name}`} actions={[{ label: 'Remove from organization', icon: UserMinus, danger: true, onSelect: () => { setRemoveError(''); setRemoving(member); } }]} /> : <span />}
      </li>)}
        {admin && invitations.map(invitation => <li className="member-row is-pending" key={`invitation-${invitation.email}`}>
          <span className="avatar" aria-hidden="true">{invitation.name.slice(0, 1).toUpperCase()}</span>
          <div className="member-identity">
            <span className="member-name"><strong>{invitation.name}</strong><Badge tone={invitation.expired ? 'neutral' : 'brand'}>{invitation.expired ? 'Expired' : 'Pending'}</Badge></span>
            <span className="member-email">{invitation.email}</span>
          </div>
          <span className="member-joined">{invitation.expired ? 'Expired' : 'Expires'} <time dateTime={invitation.expiresAt}>{day(invitation.expiresAt)}</time></span>
          <Badge tone={invitation.role === 'admin' ? 'solid' : 'neutral'}>{roleLabels[invitation.role] ?? roleLabels.collaborator}</Badge>
          <Menu label={`Actions for the invitation to ${invitation.name}`} actions={[
            ...invitation.expired ? [] : [{ label: 'Copy invitation link', icon: Copy, onSelect: () => void copyLink(invitation) }],
            { label: 'Cancel invitation', icon: MailX, danger: true, onSelect: () => { setRemoveError(''); setCancelling(invitation); } },
          ]} />
        </li>)}</ul>}
    {admin && <InviteMember onSessionExpired={onSessionExpired} onInvited={loadInvitations} />}
    {cancelling && <Modal title={`Cancel the invitation for ${cancelling.name}?`} busy={pending} onClose={() => setCancelling(null)}>
      <p>The link sent to {cancelling.email} stops working. You can invite them again later.</p>
      {removeError && <Notice tone="error">{removeError}</Notice>}
      <div className="form-actions">
        <Button onClick={() => setCancelling(null)} disabled={pending}>Keep invitation</Button>
        <Button variant="danger" className="solid" onClick={() => void cancelInvitation(cancelling)} disabled={pending}>{pending ? 'Cancelling…' : 'Cancel invitation'}</Button>
      </div>
    </Modal>}
    {removing && <Modal title={`Remove ${removing.name}?`} busy={pending} onClose={() => setRemoving(null)}>
      <p>{removing.name} ({removing.email}) loses access to this organization immediately. Their account and other organizations are not affected.</p>
      {removeError && <Notice tone="error">{removeError}</Notice>}
      <div className="form-actions">
        <Button onClick={() => setRemoving(null)} disabled={pending}>Cancel</Button>
        <Button variant="danger" className="solid" onClick={() => void remove(removing)} disabled={pending}>{pending ? 'Removing…' : 'Remove member'}</Button>
      </div>
    </Modal>}
  </div>;
}
