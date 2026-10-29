# Backend Operations and Failure Boundaries

| Concern | Behavior |
|---|---|
| Start | Root `pnpm start`; Node 24; privately provide required `DATABASE_URL` (`postgres://` or `postgresql://`); loopback bind unless `ARZ_CONTAINER=true` |
| Database | Asynchronous persistence `Connection`; PostgreSQL owns operational records and organization definitions; no SQLite runtime fallback |
| Persistent files | `ARZ_DATA_DIR` defaults to `./var`; retains `auth-secret`, one-time `setup-token` and private runtime files. Per-user CLI logins remain in their private homes, not PostgreSQL |
| Legacy guard | Startup fails closed if `<ARZ_DATA_DIR>/app.sqlite` exists. No automatic migration; never move/delete it or reset data to bypass the guard |
| Setup | Fresh installation requires the private one-time setup token and creates the owner and first organization; no default account or password |
| Definitions | PostgreSQL is authoritative; startup does not reconcile Git or require `ARZ_CONFIG_ROOT`; definition import remains explicit and is not database migration |
| Secret | Preserve the matching authentication secret across restarts and backup/restore; never print or regenerate it to repair an existing installation |
| Address | `ARZ_BASE_URL` defaults to `http://localhost:3000`; `ARZ_PORT` defaults to `3000`; configured origin controls browser mutations; Compose trusts the front proxy |
| Invitation | Digest-only, expiring, single-use invitations; plaintext is shown only to its intended recipient, never logged |
| Writes | PostgreSQL transactions and optimistic versions preserve atomic operations; stale updates return `409` |
| Static surface | Optional fixed `apps/web/dist` only; never serve configuration, database or private data directories |
| Logs | Generic failures; no credentials, headers, cookies, SQL errors or stack traces in operational logs |
| Task access | Organization membership controls access; per-project restricted membership is deferred |
| Task workflow | Accept/cancel/reopen require explicit confirmation; task state never substitutes for skill-publication review |
| Replicas | Additional API replicas remain unsupported; PostgreSQL does not replace single-process credential locks or in-memory rate limits |

## Validation

```sh
pnpm exec vitest run tests/acceptance/access.test.ts
pnpm exec vitest run tests/acceptance/tasks.test.ts tests/acceptance/task-domain.test.ts
pnpm exec vitest run tests/acceptance/persistence.test.ts
pnpm typecheck
```

## Existing Installations

1. Arrange an operator-controlled backup of SQLite including WAL/SHM, the matching auth secret and all private volumes before changing the installation.
2. Preserve `app-data`, `agent-home` and other existing volumes. A definition import is not a database transfer or recovery tool.
3. Follow the [PostgreSQL migration contract](../../docs/architecture/postgres-migration.md). The tested `apps/api/src/database-cli.ts` and retained `legacy-sqlite-migrations`/SQLite dependency support explicitly authorized snapshot, offline transfer and full-content verification. Actual local cutover commands, private configuration and recovery boundaries are in the [operator record](../../docs/architecture/postgres-cutover.md).

No browser, live-provider, deployed-data transfer or backup/restore evidence is supplied by this documentation.
