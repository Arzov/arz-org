import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { verifyPassword } from 'better-auth/crypto';
import { z } from 'zod';
import { type openPersistence } from '../../../packages/persistence/src/index.ts';

type Persistence = Awaited<ReturnType<typeof openPersistence>>;
type User = NonNullable<Awaited<ReturnType<Persistence['findUserById']>>>;

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const BACKUP_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const FAILURES_BEFORE_LOCK = 5;
const LOCK_MS = 5 * 60_000;
const ISSUER = 'Zorg';

function encode(bytes: Buffer): string {
  let bits = '';
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  return bits.match(/.{5}/g)!.map((chunk) => ALPHABET[parseInt(chunk, 2)]).join('');
}
function decode(secret: string): Buffer {
  let bits = '';
  for (const character of secret) bits += ALPHABET.indexOf(character).toString(2).padStart(5, '0');
  return Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
}
/** RFC 6238: six digits from HMAC-SHA1 over the 30-second step. */
function code(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac('sha1', decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1]! & 0xf;
  const value = ((hmac[offset]! & 0x7f) << 24) | (hmac[offset + 1]! << 16) | (hmac[offset + 2]! << 8) | hmac[offset + 3]!;
  return String(value % 1_000_000).padStart(6, '0');
}
const sameCode = (left: string, right: string) => left.length === right.length && timingSafeEqual(Buffer.from(left), Buffer.from(right));
const hashBackup = (value: string) => createHash('sha256').update(value.toLowerCase().replace(/[\s-]/g, '')).digest('hex');
const newBackupCode = () => {
  const raw = Array.from({ length: 10 }, () => BACKUP_ALPHABET[randomInt(BACKUP_ALPHABET.length)]).join('');
  return `${raw.slice(0, 5)}-${raw.slice(5)}`;
};

/** Secrets rest encrypted with a key derived from the server's authentication secret. */
function sealer(authSecret: string) {
  // A key-derivation label, not a name: changing it would make every stored two-step secret unreadable.
  const key = Buffer.from(hkdfSync('sha256', authSecret, '', 'arzov-org-mfa', 32));
  return {
    seal(plain: string): string {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      return [iv, cipher.getAuthTag(), body].map((part) => part.toString('base64url')).join('.');
    },
    open(sealed: string): string {
      const [iv, tag, body] = sealed.split('.').map((part) => Buffer.from(part, 'base64url')) as [Buffer, Buffer, Buffer];
      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
    },
  };
}

/** Two-step verification checks used by sign-in and by the account routes. */
export function createSecondFactor(options: { persistence: Persistence; authSecret: string; now: () => Date }) {
  const { persistence, now } = options;
  const { seal, open } = sealer(options.authSecret);
  const failures = new Map<string, { count: number; lockedUntil: number }>();
  const stepNow = () => Math.floor(now().getTime() / 1000 / STEP_SECONDS);
  /** The accepted step for a TOTP code within one step of clock drift, if any. */
  const matchStep = (secret: string, submitted: string) => [-1, 0, 1].map((drift) => stepNow() + drift).find((step) => sameCode(code(secret, step), submitted));

  return {
    seal, open,
    /** Whether a person has finished enrolling. */
    enabled: (userId: string) => persistence.security.mfa.enabled(userId),
    newSecret: () => encode(randomBytes(20)),
    /** The first code of an enrollment: accepted against the pending secret. */
    async firstStep(userId: string, submitted: string): Promise<{ step: number; secret: string } | undefined> {
      const entry = await persistence.security.mfa.get(userId);
      if (!entry || entry.enabled) return undefined;
      const step = matchStep(open(entry.secret), submitted.replace(/\s+/g, ''));
      return step === undefined ? undefined : { step, secret: entry.secret };
    },
    /** Whether wrong codes have locked this person out for a few minutes. */
    locked: (userId: string) => (failures.get(userId)?.lockedUntil ?? 0) > now().getTime(),
    /** A sign-in or confirmation code: a fresh TOTP step, or an unused backup code. Repeated failures lock the person briefly. */
    async verify(userId: string, submitted: string): Promise<boolean> {
      const state = failures.get(userId);
      if (state && state.lockedUntil > now().getTime()) return false;
      const entry = await persistence.security.mfa.get(userId);
      // Authenticator apps show "123 456"; spaces and case never matter.
      const value = submitted.replace(/\s+/g, '');
      let accepted = false;
      if (entry?.enabled) {
        if (/^\d{6}$/.test(value)) {
          const step = matchStep(open(entry.secret), value);
          accepted = step !== undefined && await persistence.security.mfa.useStep(userId, step);
        } else {
          accepted = await persistence.security.mfa.useBackupCode(userId, hashBackup(value));
        }
      }
      if (accepted) { failures.delete(userId); return true; }
      const count = (state?.count ?? 0) + 1;
      failures.set(userId, count >= FAILURES_BEFORE_LOCK ? { count: 0, lockedUntil: now().getTime() + LOCK_MS } : { count, lockedUntil: 0 });
      return false;
    },
    backupCodes(): { codes: string[]; hashes: string[] } {
      const codes = Array.from({ length: 8 }, newBackupCode);
      return { codes, hashes: codes.map(hashBackup) };
    },
    uri: (email: string, secret: string) => `otpauth://totp/${encodeURIComponent(ISSUER)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(ISSUER)}`,
  };
}
export type SecondFactor = ReturnType<typeof createSecondFactor>;

const passwordInput = z.strictObject({ password: z.string().min(1).max(128) });
const typedCode = z.string().max(32).transform((value) => value.replace(/\s+/g, '')).pipe(z.string().min(6).max(16));
const codeInput = z.strictObject({ code: typedCode });
const disableInput = z.strictObject({ password: z.string().min(1).max(128), code: typedCode });

export function registerMfaRoutes(server: FastifyInstance, options: {
  persistence: Persistence; secondFactor: SecondFactor; now: () => Date;
  authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<User | undefined>;
  lock: <T>(key: string, operation: () => Promise<T>) => Promise<T>;
}): void {
  const { persistence, secondFactor, now } = options;
  const fail = (reply: FastifyReply, status: number, error: string) => reply.code(status).send({ error });
  const passwordMatches = async (user: User, submitted: string) => {
    const hash = await persistence.security.passwordHash(user.id);
    return !!hash && await verifyPassword({ hash, password: submitted });
  };

  server.post('/api/account/mfa/start', async (request, reply) => {
    const user = await options.authenticate(request, reply);
    if (!user) return;
    const input = passwordInput.safeParse(request.body);
    if (!input.success) return fail(reply, 400, 'Invalid request');
    return options.lock(user.email, async () => {
      if (!await passwordMatches(user, input.data.password)) return fail(reply, 403, 'Password is incorrect');
      const secret = secondFactor.newSecret();
      if (!await persistence.security.mfa.begin(user.id, secondFactor.seal(secret))) return fail(reply, 409, 'Two-step verification is already on');
      return { secret, uri: secondFactor.uri(user.email, secret) };
    });
  });

  server.post('/api/account/mfa/confirm', async (request, reply) => {
    const user = await options.authenticate(request, reply);
    if (!user) return;
    const input = codeInput.safeParse(request.body);
    if (!input.success) return fail(reply, 400, 'Invalid request');
    return options.lock(user.email, async () => {
      const pending = await secondFactor.firstStep(user.id, input.data.code);
      if (!pending) return fail(reply, 400, 'That code is not right. Check the time on your phone and try again.');
      const { codes, hashes } = secondFactor.backupCodes();
      if (!await persistence.security.mfa.confirm(user.id, pending.step, hashes, now(), pending.secret)) return fail(reply, 400, 'Enrollment changed. Start again and verify the new code.');
      return { backupCodes: codes };
    });
  });

  server.delete('/api/account/mfa', async (request, reply) => {
    const user = await options.authenticate(request, reply);
    if (!user) return;
    const input = disableInput.safeParse(request.body);
    if (!input.success) return fail(reply, 400, 'Invalid request');
    return options.lock(user.email, async () => {
      if (!await passwordMatches(user, input.data.password) || !await secondFactor.verify(user.id, input.data.code)) return fail(reply, 403, 'Password or code is incorrect');
      await persistence.security.mfa.remove(user.id);
      return { success: true };
    });
  });
}
