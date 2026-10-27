# Backend Operations and Failure Boundaries

| Concern | Behavior |
|---|---|
| Start | Root `pnpm start`; Node 24; loopback bind unless `ARZ_CONTAINER=true` |
| Persistent storage | `ARZ_DATA_DIR` defaults to `./var`; `app.sqlite`, WAL/SHM, `auth-secret`, `initial-password`; keep private and outside version control |
| Configuration | Active root: valid checkout of the central organization repository (`ARZ_ORG_REPOSITORY`, `ARZ_ORG_BRANCH`, under `${ARZ_DATA_DIR}/orgs/<orgKey>/central`), else `ARZ_CONFIG_ROOT` (image; defaults to current working directory). Canonical loader validates sources; SQLite stores the catalog snapshot, revision and source commit |
| Organization sync | Admin `POST /api/organization/sync`; `GET /api/organization` for status. Any valid repository revision applies and is recorded as `repository-sync`; invalid ones keep the last good snapshot and checkout. Serialized; no restart |
| Source mismatch | Repository checkout: applied. Image source: content-only edits and added skills reconcile automatically; other drift rejects startup unless a registered reconciliation applies. A synced snapshot is kept when the checkout is unusable |
| Bootstrap | Fresh installation only; cryptographic 43-character password; exclusive `0600` file; admin and snapshot commit in one SQLite transaction |
| Interrupted bootstrap | A crash after credential-file creation but before SQLite commit can leave an orphan file; startup refuses replacement; operator inspects installation state and resolves the orphan before retrying |
| Secret | `ARZ_AUTH_SECRET`, otherwise `ARZ_AUTH_SECRET_FILE` (default data-directory `auth-secret`); missing file generated only before the database exists; never printed; keep the same secret across restarts |
| Identity | `ARZ_BOOTSTRAP_EMAIL` defaults to `admin@arzov.local`; `ARZ_BOOTSTRAP_PASSWORD_FILE` defaults to data-directory `initial-password`; existing identity/password never recreated |
| Address | `ARZ_BASE_URL` defaults to `http://localhost:3000`; HTTP(S) origin only; `ARZ_PORT` defaults to `3000`; browser mutations require exact configured Origin; no trusted proxy or Host discovery |
| Password rotation | Better Auth verifies and changes the password and revokes previous sessions; only a successful response clears the database rotation flag; crash between these steps leaves the flag set, requiring another password change |
| Invitation | Only rotated admins issue; strict email/name input; SHA-256 token digest only; 24-hour expiry; reissue replaces digest; plaintext displayed once in no-store response |
| Acceptance | Validate/hash before transaction; `BEGIN IMMEDIATE` deletes a live matching token and inserts collaborator plus credential together; crash/failure rolls all database changes back; concurrent/replayed acceptance fails |
| Lost invitation response | If issue committed but delivery failed, admin reissues; old link invalidated. If acceptance committed but response lost, invite cannot replay; collaborator can log in with the chosen password |
| HTTP surface | Better Auth sign-in/get-session/sign-out only; signup and other auth paths forbidden; no raw session tokens in response JSON; server-owned role; forced rotation gates catalog and invitations |
| Static surface | Optional `apps/web/dist` only; no environment-selected static root; no repository/configuration/database directory serving |
| Logs | Request logging disabled; library logs disabled; generic API/startup failures; no headers, cookies, bodies, credentials, SQL errors, or stack traces logged |
| Task access | Single company; every authenticated collaborator with completed password rotation shares both projects; no per-project restricted membership |
| Task writes | Creation and patch use `BEGIN IMMEDIATE`; project counter, task and actor-linked audit commit together; version-qualified update rejects stale writes with409; tasks have no agent assignment |
| Task workflow | Domain adjacency checked before admin/confirmation gates; done requires `accept`, cancellation `cancel`, terminal reopening to todo `reopen`; collaborators edit nonterminal work only |
| Task query | Strict known filters, literal escaped search, limit1–100 and nonnegative offset; newest creation time then insertion order; events follow committed version order; DTO timestamps are ISO |
| First-slice limits | Local/private use only; no MFA, password recovery, email verification/delivery, account audit trail, multi-instance rate-limit store, or provider integration; no Internet-exposure guarantee |

## Validation

```sh
pnpm exec vitest run tests/acceptance/access.test.ts
pnpm exec vitest run tests/acceptance/tasks.test.ts tests/acceptance/task-domain.test.ts
pnpm exec vitest run tests/acceptance/persistence.test.ts
pnpm typecheck
```

| Boundary | Follow-up |
|---|---|
| SQLite migration | Unchanged `packages/persistence/migrations/0000_initial.sql` plus additive `0001_tasks.sql`, applied by Drizzle; migration history in `__drizzle_migrations`; no identity, credential, session or installation reset |
| Snapshot | Catalog remains immutable JSON in singleton `installation`; task project/agent foreign-key references are read-only projections of that stored snapshot; counters are operational state, not definition changes |
| Local filesystem | Operator owns private parent directories, symlink safety, backup/restore, disk reliability, and bootstrap credential removal after rotation |
| Password change | Better Auth SQLite adapter handles change/revocation; rotation-flag update follows library success, not one shared atomic transaction; failures remain fail-closed |
| Rate limit | In-memory per-process IP limits; reverse-proxy identity deliberately ignored; shared proxy clients may share limits |
| Browser policy | CSP permits only same-origin script/style/connect/image/font resources; no inline/external resources; HTTPS enables Secure cookies and HSTS |
