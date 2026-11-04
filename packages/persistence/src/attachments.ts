import { and, asc, eq, isNull, lt } from 'drizzle-orm';
import type { Transactions } from './database.ts';
import type { Owner } from './chat.ts';
import type { ChatAttachment } from '../../domain/src/chat.ts';
import { TaskError } from '../../domain/src/tasks.ts';
import * as schema from './schema.ts';

export const ATTACHMENT_TTL = 24 * 60 * 60 * 1000;
export type AttachmentRow = typeof schema.chatAttachment.$inferSelect;
export const attachmentDTO = (row: AttachmentRow): ChatAttachment => ({ id: row.id, name: row.name, size: row.size, mime: row.mime, previewKind: row.previewKind });
export function createAttachmentStore(transactions: Transactions) {
  const db = transactions.use;
  const scope = (owner: Owner) => and(eq(schema.chatAttachment.ownerId, owner.id), eq(schema.chatAttachment.organizationId, owner.organizationId));
  async function get(owner: Owner, id: string, now: Date) {
    const [row] = await db().select().from(schema.chatAttachment).where(and(scope(owner), eq(schema.chatAttachment.id, id)));
    if (!row || !row.sessionId && row.createdAt.getTime() + ATTACHMENT_TTL <= now.getTime()) throw new TaskError(404, 'Attachment not found');
    if (row.sessionId) await ownedSession(owner, row.sessionId);
    return row;
  }
  async function ownedSession(owner: Owner, id: string) {
    const [session] = await db().select({ id: schema.chatSession.id }).from(schema.chatSession).where(and(eq(schema.chatSession.id, id), eq(schema.chatSession.createdBy, owner.id), eq(schema.chatSession.organizationId, owner.organizationId)));
    if (!session) throw new TaskError(404, 'Chat session not found');
  }
  return {
    get,
    save(row: AttachmentRow, write: () => Promise<void>) {
      return transactions.transaction(async () => {
        const rows = await db().select({ size: schema.chatAttachment.size }).from(schema.chatAttachment).where(scope({ id: row.ownerId, organizationId: row.organizationId }));
        if (rows.length >= 200 || rows.reduce((total, entry) => total + entry.size, row.size) > 200 * 1024 * 1024) throw new TaskError(409, 'Attachment storage quota exceeded');
        await write();
        await db().insert(schema.chatAttachment).values(row);
        return row;
      });
    },
    remove(owner: Owner, id: string, now: Date) {
      return transactions.transaction(async () => {
        const row = await get(owner, id, now);
        if (row.sessionId) throw new TaskError(409, 'Bound attachments cannot be discarded');
        await db().delete(schema.chatAttachment).where(eq(schema.chatAttachment.id, row.id));
        return row;
      });
    },
    async forSession(owner: Owner, id: string) {
      await ownedSession(owner, id);
      return db().select().from(schema.chatAttachment).where(and(scope(owner), eq(schema.chatAttachment.sessionId, id))).orderBy(asc(schema.chatAttachment.createdAt), asc(schema.chatAttachment.id));
    },
    async associations(sessionId: string) {
      return db().select({ messageId: schema.chatMessage.id, attachmentId: schema.chatMessageAttachment.attachmentId }).from(schema.chatMessageAttachment)
        .innerJoin(schema.chatMessage, eq(schema.chatMessageAttachment.messageId, schema.chatMessage.id))
        .where(eq(schema.chatMessage.sessionId, sessionId)).orderBy(asc(schema.chatMessage.seq), asc(schema.chatMessageAttachment.order));
    },
    expire(now: Date) {
      return transactions.transaction(() => db().delete(schema.chatAttachment).where(and(isNull(schema.chatAttachment.sessionId), lt(schema.chatAttachment.createdAt, new Date(now.getTime() - ATTACHMENT_TTL)))).returning({ id: schema.chatAttachment.id }));
    },
    async ids() { return (await db().select({ id: schema.chatAttachment.id }).from(schema.chatAttachment)).map(row => row.id); },
  };
}
