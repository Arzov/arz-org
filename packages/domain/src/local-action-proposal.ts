import { createHash } from 'node:crypto';
import { z } from 'zod';

// A proposal is data only: parsing or hashing it never authorizes or starts a process.
const bounded = z.string().min(1).max(512).refine(value => !/[\u0000-\u001f\u007f]/.test(value));
const argument = z.string().max(512).refine(value => !/[\u0000-\u001f\u007f]/.test(value));
const actionProposal = z.strictObject({
  actionId: bounded,
  taskId: bounded.optional(),
  worktreeId: bounded.optional(),
  sourceKind: z.enum(['published-commit', 'worktree-snapshot']).optional(),
  sourceDigest: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  deviceId: bounded,
  actorId: bounded,
  organizationId: bounded,
  expiresAt: z.iso.datetime({ offset: true }),
  repository: bounded,
  revision: z.string().regex(/^[a-f0-9]{40}$/i),
  executable: bounded,
  args: z.array(argument).max(100),
  cwd: bounded.refine(value => !value.startsWith('/') && !/^[A-Za-z]:[\\/]/.test(value) && !value.split(/[\\/]/).some(part => part === '..' || part === '.git'), { message: 'Working directory must stay inside the disposable checkout' }),
  shell: z.literal(false),
  target: z.enum(['host', 'container', 'device']),
  network: z.enum(['none', 'required', 'unknown']),
  privilege: z.enum(['user', 'elevated', 'unknown']),
  effects: z.array(bounded).min(1).max(50),
  installation: z.boolean().optional(),
  source: bounded.optional(),
  version: bounded.optional(),
  mode: z.enum(['command', 'service', 'device']).optional(),
  port: z.number().int().min(1024).max(65535).optional(),
}).refine(value => !value.installation || (!!value.source && !!value.version), { message: 'Installation requires source and version' })
  .refine(value => value.mode !== 'service' || (value.port !== undefined && value.network === 'required'), { message: 'A service must declare its local port and network access' })
  .refine(value => value.mode !== 'device' || (value.target === 'device' && value.port === undefined), { message: 'A device session requires the device target and no port' })
  .refine(value => Boolean(value.taskId) !== Boolean(value.worktreeId) && (!value.worktreeId || value.sourceKind === 'published-commit' || value.sourceKind === 'worktree-snapshot') &&
    (value.sourceKind !== 'worktree-snapshot' || !!value.sourceDigest), { message: 'Exactly one Task or pinned worktree source is required' });

export function parseActionProposal(input: unknown) {
  return actionProposal.parse(input);
}

/** Digest of the normalized proposal; actual approval and expiration enforcement belong to the protocol. */
export function actionDigest(input: unknown): string {
  return createHash('sha256').update(JSON.stringify(parseActionProposal(input))).digest('hex');
}
