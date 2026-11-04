/** Human-reported local evidence, never an automatic task transition or server-executed validation claim. */
export type LocalValidationOutcome = 'passed' | 'changes_requested' | 'blocked';
export interface LocalValidationAuthor { id: string; name: string }
export interface LocalValidationReport {
  id: string; revisionId: string; outcome: LocalValidationOutcome; feedback: string; environment: string;
  createdBy: LocalValidationAuthor; createdAt: string;
}
export interface LocalValidationRevision {
  id: string; taskId: string; repository: string; branch: string; commitSha: string; instructions: string;
  createdBy: LocalValidationAuthor; createdAt: string;
  reports: LocalValidationReport[]; reportsTruncated: boolean;
}
export interface LocalValidationLastResult { outcome: LocalValidationOutcome; commitSha: string; authorName: string; createdAt: string }
export interface LocalValidationHistory {
  revisions: LocalValidationRevision[]; truncated: boolean; restricted: boolean;
  lastResult?: LocalValidationLastResult; resultHistoryIncomplete?: boolean;
}
export interface LocalValidationRevisionInput { requestId: string; repository: string; branch: string; instructions: string }
export interface LocalValidationReportInput { requestId: string; outcome: LocalValidationOutcome; feedback: string; environment: string }

export class LocalValidationError extends Error {
  constructor(public readonly statusCode: 400 | 403 | 404 | 409 | 503, message: string, public readonly reason?: string) { super(message); }
}

export function validValidationBranch(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 255
    && !/[\p{Cc}\p{Cf}\s~^:?*\[\\]/u.test(value) && !value.includes('..') && !value.includes('@{')
    && value !== '@' && !value.startsWith('-') && !value.startsWith('refs/')
    && value.split('/').every(part => !!part && !part.startsWith('.') && !part.endsWith('.') && !part.endsWith('.lock'));
}
export function validValidationRepository(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\/[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(value);
}
function inputObject(value: unknown, fields: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== fields.length
    || Object.keys(value).some(key => !fields.includes(key))) throw new LocalValidationError(400, 'Invalid request');
  const input = value as Record<string, unknown>;
  if (typeof input.requestId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.requestId)) throw new LocalValidationError(400, 'Invalid request ID');
  return input;
}
const nonempty = (value: unknown, max: number): value is string => typeof value === 'string' && !!value.trim() && value.length <= max && !value.includes('\0');
export function validateRevisionInput(value: unknown): LocalValidationRevisionInput {
  const input = inputObject(value, ['requestId', 'repository', 'branch', 'instructions']);
  if (!validValidationRepository(input.repository) || !validValidationBranch(input.branch) || !nonempty(input.instructions, 8000)) throw new LocalValidationError(400, 'Invalid revision');
  return input as unknown as LocalValidationRevisionInput;
}
export function validateReportInput(value: unknown): LocalValidationReportInput {
  const input = inputObject(value, ['requestId', 'outcome', 'feedback', 'environment']);
  if (!['passed', 'changes_requested', 'blocked'].includes(input.outcome as string) || !nonempty(input.feedback, 8000) || !nonempty(input.environment, 2000)) throw new LocalValidationError(400, 'Invalid report');
  return input as unknown as LocalValidationReportInput;
}
