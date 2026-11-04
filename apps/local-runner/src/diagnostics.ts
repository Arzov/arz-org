/** Bounded cause codes for a failed inspection: enough for the person and the agent, never raw provider output. */
export function classifyInspectionFailure(error: unknown): string {
  const input = (typeof error === 'object' && error !== null ? error : {}) as { status?: unknown; code?: unknown; stderr?: unknown; timedOut?: unknown };
  const status = typeof input.status === 'number' ? input.status : undefined;
  if (status === 409) return 'analysis-rejected';
  if (status === 400) return 'analysis-invalid';
  if (input.code === 'ENOENT') return 'github-cli-missing';
  if (input.timedOut === true) return 'timeout';
  const text = typeof input.stderr === 'string' ? input.stderr.toLowerCase() : '';
  if (/gh auth login|authentication required|bad credentials|not logged in/.test(text)) return 'github-unauthenticated';
  if (/http 401|http 403|http 404|forbidden|not found/.test(text)) return 'github-denied';
  if (/dial tcp|no such host|network is unreachable|etimedout|enotfound|econnrefused|proxy/.test(text)) return 'network-unreachable';
  return 'inspection-unavailable';
}
