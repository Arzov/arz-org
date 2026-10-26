/**
 * Case-insensitive per-identity FIFO fencing, independent across identities.
 * Single backend process/application instance only: this in-memory lock cannot
 * coordinate replicas, cluster workers, or another application on the same DB.
 * Keep asynchronous credential work here, never inside a SQLite transaction.
 */
export function createCredentialLock() {
  const tails = new Map<string, Promise<void>>();

  return {
    async run<T>(identity: string, operation: () => Promise<T>): Promise<T> {
      const key = identity.toLowerCase();
      const previous = tails.get(key) ?? Promise.resolve();
      let release!: () => void;
      const current = new Promise<void>((resolve) => { release = resolve; });
      tails.set(key, current);
      await previous;
      try {
        return await operation();
      } finally {
        // Queue promises only resolve: a failed operation cannot poison its successors.
        release();
        if (tails.get(key) === current) tails.delete(key);
      }
    },
  };
}
