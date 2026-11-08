import { and, eq } from 'drizzle-orm';
import type { Transactions } from './database.ts';
import { googleDriveClient, googleDriveConnection } from './schema.ts';

export type GoogleDriveClientRow = typeof googleDriveClient.$inferSelect;
export type GoogleDriveConnectionRow = typeof googleDriveConnection.$inferSelect;

export function createGoogleDriveStore(transactions: Transactions) {
  const db = () => transactions.use();
  const mine = (organizationId: string, userId: string) => and(eq(googleDriveConnection.organizationId, organizationId), eq(googleDriveConnection.userId, userId));
  return {
    async client(organizationId: string) {
      return (await db().select().from(googleDriveClient).where(eq(googleDriveClient.organizationId, organizationId)))[0];
    },
    async saveClient(row: GoogleDriveClientRow) {
      await db().insert(googleDriveClient).values(row).onConflictDoUpdate({ target: googleDriveClient.organizationId, set: { clientId: row.clientId, clientSecretSealed: row.clientSecretSealed, configuredBy: row.configuredBy, updatedAt: row.updatedAt } });
    },
    /** Removing the client also removes every connection made with it: their tokens cannot be used with another client. */
    removeClient(organizationId: string) {
      return transactions.transaction(async () => {
        await db().delete(googleDriveConnection).where(eq(googleDriveConnection.organizationId, organizationId));
        await db().delete(googleDriveClient).where(eq(googleDriveClient.organizationId, organizationId));
      });
    },
    async connection(organizationId: string, userId: string) {
      return (await db().select().from(googleDriveConnection).where(mine(organizationId, userId)))[0];
    },
    async saveConnection(row: GoogleDriveConnectionRow) {
      await db().insert(googleDriveConnection).values(row).onConflictDoUpdate({ target: [googleDriveConnection.organizationId, googleDriveConnection.userId], set: { refreshTokenSealed: row.refreshTokenSealed, scope: row.scope, accountEmail: row.accountEmail, needsReconnect: false, connectedAt: row.connectedAt } });
    },
    async markNeedsReconnect(organizationId: string, userId: string) {
      await db().update(googleDriveConnection).set({ needsReconnect: true }).where(mine(organizationId, userId));
    },
    async removeConnection(organizationId: string, userId: string) {
      await db().delete(googleDriveConnection).where(mine(organizationId, userId));
    },
  };
}
