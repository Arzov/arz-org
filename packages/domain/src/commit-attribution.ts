export interface CommitAttributionInput {
  actor: { id: string; displayName: string };
  service: { name: string; email: string; verified: boolean };
  taskRef: string;
  agentKey: string;
  runRef: string;
}

export interface CommitAttribution {
  env: {
    GIT_AUTHOR_NAME: string;
    GIT_AUTHOR_EMAIL: string;
    GIT_COMMITTER_NAME: string;
    GIT_COMMITTER_EMAIL: string;
  };
  trailers: [string, string, string, string];
}

function validateString(value: string, field: string, maxLength: number): void {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength
    || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value)) {
    throw new Error(`Invalid ${field}`);
  }
}

function validateName(value: string, field: string): void {
  validateString(value, field, 200);
  if (/[<>]/u.test(value)) throw new Error(`Invalid ${field}`);
}

function validateReference(value: string, field: string): void {
  validateString(value, field, 128);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(value)) throw new Error(`Invalid ${field}`);
}

/** Attribution data, not credentials, actor authorization, or executable Git commands. */
export function buildCommitAttribution(input: CommitAttributionInput): CommitAttribution {
  const { actor, service, taskRef, agentKey, runRef } = input;
  const { id, displayName } = actor;
  const { name, email, verified } = service;
  validateReference(id, 'actor ID');
  validateReference(taskRef, 'task reference');
  validateReference(agentKey, 'agent key');
  validateReference(runRef, 'run reference');
  validateName(displayName, 'actor display name');
  validateName(name, 'service name');
  validateString(email, 'service email', 254);

  const corporateEmail = /^[A-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Z0-9!#$%&'*+/=?^_`{|}~-]+)*@arzov\.com$/i;
  if (verified !== true || !corporateEmail.test(email) || email.indexOf('@') > 64) {
    throw new Error('Verified corporate service email required');
  }

  return {
    env: {
      GIT_AUTHOR_NAME: `${displayName} via Arzov Control`,
      GIT_AUTHOR_EMAIL: email,
      GIT_COMMITTER_NAME: name,
      GIT_COMMITTER_EMAIL: email,
    },
    trailers: [
      `Arzov-Actor: ${id}`,
      `Arzov-Task: ${taskRef}`,
      `Arzov-Agent: ${agentKey}`,
      `Arzov-Run: ${runRef}`,
    ],
  };
}
