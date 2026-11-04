import { z } from 'zod';

const version = z.string().regex(/^\d+\.\d+\.\d+$/);
const sha = z.string().regex(/^[a-f0-9]{40}$/i);

const tool = z.strictObject({ available: z.boolean(), version: z.string().max(80).nullable() });
export const localRunnerCapabilitiesSchema = z.strictObject({
  platform: z.string().min(1).max(32),
  arch: z.string().min(1).max(32),
  git: tool,
  githubCli: tool.extend({ authenticated: z.boolean().optional() }),
  docker: tool.extend({ usable: z.boolean().optional() }),
  elevated: z.boolean().optional(),
  /** The folder this runner owns for clones and worktrees. */
  worktreesRoot: z.string().max(500).optional(),
  deviceProviders: z.array(z.object({ id: z.string().min(1).max(32), available: z.boolean() })).max(8).optional(),
});
export type LocalRunnerCapabilities = z.infer<typeof localRunnerCapabilitiesSchema>;

export const localReviewPlanSchema = z.strictObject({
  profile: z.literal('node-pnpm-vite'),
  sourceSha: sha,
  nodeVersion: version,
  packageManagerVersion: version,
  installArgs: z.array(z.string().max(100)).max(10),
  startArgs: z.array(z.string().max(100)).max(12),
  port: z.literal(5173),
});
export type LocalReviewPlan = z.infer<typeof localReviewPlanSchema>;

export function validateLocalReviewPlan(input: unknown, expectedSha: string): LocalReviewPlan {
  const plan = localReviewPlanSchema.parse(input);
  if (!/^24\.\d+\.\d+$/.test(plan.nodeVersion)) throw new Error('Unsupported Node version');
  if (!sha.safeParse(expectedSha).success) throw new Error('Invalid source revision');
  if (plan.sourceSha.toLowerCase() !== expectedSha.toLowerCase()) throw new Error('Review plan revision does not match the task revision');
  const packageManager = `pnpm@${plan.packageManagerVersion}`;
  const install = ['corepack', packageManager, 'install', '--frozen-lockfile', '--ignore-scripts'];
  const start = ['corepack', packageManager, 'exec', 'vite', '--host', '0.0.0.0', '--port', '5173', '--strictPort'];
  if (JSON.stringify(plan.installArgs) !== JSON.stringify(install) || JSON.stringify(plan.startArgs) !== JSON.stringify(start)) {
    throw new Error('Local review plan contains unsupported commands');
  }
  return plan;
}

export const localReviewFailureSchema = z.enum(['github-unavailable', 'github-cli-missing', 'github-unauthenticated', 'github-denied', 'network-unreachable', 'analysis-rejected', 'analysis-invalid', 'source-mismatch', 'unsupported-stack', 'inspection-unavailable', 'docker-unavailable', 'install-failed', 'preview-failed', 'timeout']);
export type LocalReviewFailure = z.infer<typeof localReviewFailureSchema>;

export function isLoopbackPreviewUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    const port = Number(url.port);
    return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '::1'].includes(host)
      && !url.username && !url.password && Number.isInteger(port) && port >= 1024 && port <= 65535 && (url.pathname === '/' || url.pathname === '') && !url.search && !url.hash;
  } catch {
    return false;
  }
}
