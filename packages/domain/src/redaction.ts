/** Best effort only: local output and failure messages are untrusted and unknown secret formats may remain. */
export function redactOutput(text: string): string {
  return text
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED]')
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{12,}|sk-[A-Za-z0-9_-]{12,})\b/g, '[REDACTED]')
    .replace(/\bBearer\s+[^\s"']+/gi, 'Bearer [REDACTED]')
    .replace(/\b(password|token|api[_-]?key|secret)\s*[:=]\s*["']?[^\s"']+/gi, '$1=[REDACTED]');
}
