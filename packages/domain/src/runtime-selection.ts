export interface RuntimeSelection {
  harness: 'codex' | 'claude' | 'opencode';
  model: string;
  accountRef: string;
  conversationId: string;
}

/** Copies provenance only; does not authenticate an account or start a runtime. */
export function inheritRuntimeSelection(
  selection: RuntimeSelection,
  supported: readonly string[],
): Readonly<RuntimeSelection & { origin: 'inherited' }> {
  const { harness, model, accountRef, conversationId } = selection;
  if (harness !== 'codex' && harness !== 'claude' && harness !== 'opencode') {
    throw new Error('Invalid runtime harness');
  }
  if (!supported.includes(harness)) throw new Error('Runtime harness is not supported');

  for (const [field, value] of Object.entries({ model, accountRef, conversationId })) {
    if (typeof value !== 'string' || !value.trim() || value.length > 512
      || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value)) {
      throw new Error(`Invalid runtime ${field}`);
    }
  }

  return Object.freeze({ harness, model, accountRef, conversationId, origin: 'inherited' });
}
