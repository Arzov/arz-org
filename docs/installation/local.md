# Local First Access

## Docker — Fresh Installations Only

1. Verify the intended checkout. Manually copy `.env.example` to ignored `.env`; replace the synthetic placeholders with a private generated `ARZ_DB_PASSWORD` and `DATABASE_URL=postgresql://arzov:<percent-encoded-password>@db:5432/arzov`. Use the same password in both variables, percent-encoding it only in the URL; remove the angle brackets. Do not commit `.env`, share rendered Compose configuration or pass credentials through chat.
2. Run `docker compose up --build -d`. PostgreSQL (`postgres:17.11-bookworm`) stores records in `db-data`; the api waits for a healthy database. Only `127.0.0.1:3000` (the front) is published. The private internal database network includes api and db only; neither front nor workspace can join it. No database host port or public bootstrap.
3. Authorized operator only: read the one-time setup token on the server (`docker compose exec api cat /data/setup-token`; mode `0600`) and enter it in **Set up Arzov Org** with your account (12–128-character password) and the first organization's name and key. Never expose the token to an agent or general log stream; it is deleted once setup completes.
4. Sign in. You are the instance owner and the organization's admin. The organization starts with CEO and reserved `ORG` scope; definitions live in PostgreSQL. Invitations are private, single-use and expire after 24 hours; share only with the intended recipient.
5. Normal shutdown: `docker compose down` without `--volumes`. Preserve `db-data`, `app-data` (auth secret, setup token and private runtime files), `agent-home` (CLI logins) and the other existing volumes. Never reset them as upgrade repair.

`ARZ_DB_PASSWORD` initializes the PostgreSQL role on an empty `db-data` only. Editing `.env` does not rotate a password in an existing database; coordinate an authorized database credential change with the matching URL instead of deleting the volume.

## Native Development

Requirements: Node 24.11–24.x, pnpm 10.14.0 and an operator-provided PostgreSQL database. Privately export `DATABASE_URL` using a `postgres://` or `postgresql://` URL with the correct database, role, percent-encoded password and reachable native host. Compose's `db` name is not a host endpoint; Compose deliberately publishes no PostgreSQL port. The API does not automatically load Compose's `.env`.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm dev
```

The API requires `DATABASE_URL` and serves the fixed compiled web directory when present. `ARZ_DATA_DIR` defaults to ignored `var/` and still holds `auth-secret`, `setup-token` and private runtime files; CLI logins stay in private user homes. The backend binds loopback unless `ARZ_CONTAINER=true` is explicitly set.

For UI development run Vite separately with `pnpm dev:web` and start the API with `ARZ_BASE_URL=http://localhost:5173 pnpm dev`, retaining the private `DATABASE_URL` environment. Vite binds loopback and proxies `/api` to port 3000. Same-origin checks use the configured external origin, never the untrusted Host header. The dev server is not a public deployment.

## Explicit Definition Import and Upgrades

Startup does not import or reconcile Git definitions. Definition-folder import is an explicit operation on an existing organization, not a SQLite-to-PostgreSQL database transfer. The folder format includes `config/instance.yaml`, `organization/`, `agents/`, `skills/` and `projects/`; never supply secret-bearing folders. Repeated imports add versions and are not idempotent backups. Any operator import procedure must be verified against the PostgreSQL implementation before execution.

| Existing installation | Required boundary |
|---|---|
| Before upgrade or import | Operator-controlled backup of SQLite including WAL/SHM, matching auth secret and all private volumes; no automatic backup/recovery guarantee |
| Legacy `ARZ_DATA_DIR/app.sqlite` present | Startup fails closed; no automatic migration. Do not move/delete the file to bypass the guard, reset `app-data` or initialize an empty installation over existing state |
| SQLite transfer | `node --import tsx apps/api/src/database-cli.ts snapshot <source> <destination>`, `transfer <snapshot>` or `verify <snapshot>`; transfer/verify require private PostgreSQL configuration and exact operator authorization |
| Local cutover | Human-approved ORG-280 cutover executed; follow the [local cutover record](../architecture/postgres-cutover.md) for its private environment file, target-volume override, retained backups and recovery boundary |

## Recovery and Limits

| Condition | Action |
|---|---|
| Restart | PostgreSQL owns definitions; no Git reconciliation or password reset |
| Legacy snapshots/migrations | Historical SQLite evidence only, not PostgreSQL recovery guarantees |
| Lost auth secret with existing database | Restore the matching original secret; never improvise a replacement |
| Interrupted first initialization | Inspect authorized installation state before exact cleanup; never overwrite or reset blindly |
| Credentials forgotten | Recovery UI/CLI not implemented; do not delete data as a password reset |
| Additional backend replica | Unsupported: credential locks and rate limits remain process-local |
| Public access | Separate from local installation; no deployment or exposure authorization here |

Human browser acceptance and live-provider checks remain separate. Actual local backup, native database comparison and cutover evidence are in the [operator record](../architecture/postgres-cutover.md); full archive-restore rehearsal is not claimed.
