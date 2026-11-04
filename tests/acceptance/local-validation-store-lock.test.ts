import { expect, it, vi } from 'vitest';
import { createLocalValidationStore } from '../../packages/persistence/src/local-validation.ts';

it('reads every bounded history page under the same application write lock', async () => {
  let insideTransaction = false;
  let selects = 0;
  const database = {
    select() {
      expect(insideTransaction).toBe(true);
      const rows = selects++ === 0 ? [{ id: 'task' }] : [];
      return { from: () => ({ where: () => ({
        then: (resolve: (value: unknown[]) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(rows).then(resolve, reject),
        orderBy: () => ({ limit: async () => rows }),
      }) }) };
    },
  };
  const transaction = vi.fn(async (work: () => Promise<unknown>) => {
    insideTransaction = true;
    try { return await work(); } finally { insideTransaction = false; }
  });
  const store = createLocalValidationStore({ use: () => database, transaction } as never);

  await expect(store.in('org').history('task')).resolves.toMatchObject({ revisions: [], restricted: false });
  expect(transaction).toHaveBeenCalledOnce();
  expect(selects).toBe(2);
});
