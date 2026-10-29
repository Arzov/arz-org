# Local First Access

## Docker

1. Verify the intended checkout and optional `.env` configuration; `.env.example` contains no secrets. 
2. Run `docker compose up --build -d`. Only `127.0.0.1:3000` (the front service) is published; the api is reachable only through it. No public bootstrap.
3. Authorized operator only: read the one-time setup token on the server (`docker compose exec api cat /data/setup-token`; mode `0600`) and enter it in **Set up Arzov Org** with your account (12–128-character password) and the first organization's name and key. Never expose the token to an agent or general log stream; it is deleted once setup completes.
4. Sign in. You are the instance owner and the organization's admin.
5. The organization starts with CEO and reserved `ORG` scope; definitions live in its database. Admin invitations use a private URL fragment: share only with the intended person. The app removes it before network requests; it is single-use, expires after 24 hours and does not prove email ownership.
6. Normal shutdown: `docker compose down`. Preserve the volume, authentication secret and database together.

## Native Development

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm dev
```

The API serves the fixed compiled web directory when present. Local data defaults to ignored `var/`; the setup token file is `var/setup-token`. The backend binds loopback unless `ARZ_CONTAINER=true` is explicitly set.

For UI development run Vite separately with `pnpm dev:web` and start the API with `ARZ_BASE_URL=http://localhost:5173 pnpm dev`; Vite binds loopback and proxies `/api` to port 3000. Same-origin checks use the configured external origin, never the untrusted Host header. The dev server is not a public deployment.

## Explicit Definition Import and Upgrades

Startup no longer imports or reconciles Git definitions. To transfer a reviewed legacy definitions folder (`config/instance.yaml`, `organization/`, `agents/`, `skills/`, `projects/`) into an existing organization:

1. Before upgrade or import, stop the app and arrange an operator-controlled backup of the database/WAL, matching auth secret and private runtime volumes. No backup/recovery automation or data-preservation guarantee is provided; never delete/reset a volume to repair an upgrade.
2. Verify the destination data directory, organization key and existing admin email. The CLI opens `<ARZ_DATA_DIR>/app.sqlite` and may apply pending migrations; migration `0013_definitions.sql` is already deployed and must not be rewritten. Use forward migrations for schema changes.
3. From the checkout with installed dependencies, replace these non-secret placeholders with the verified paths and identity, then explicitly run:

```sh
ARZ_DATA_DIR='/absolute/path/to/existing-data' pnpm exec tsx apps/api/src/import-cli.ts '/absolute/path/to/reviewed-definitions' 'organization-key' 'admin@example.invalid'
```

The argument order is `<definitions-root> <organization-key> <admin-email>`. The email must identify an existing admin of that organization; it is not a credential or login command. Import validates definitions and records one closed `ORG` task. Repeats add agent/skill versions: this is neither idempotent nor a backup, automatic legacy-snapshot conversion, or recovery tool. Never supply secret-bearing folders. For Docker, the path must address the installation's actual data in the execution environment; a default host `var/` is not the container volume. No volume-copy or secret-extraction command is authorized here.

## Recovery and Limits

| Condition | Action |
|---|---|
| Restart | Database owns definitions; no Git reconciliation or password reset |
| Legacy snapshot/reconciliation records | Historical evidence only; back up and explicitly import reviewed definitions for upgrades, never infer automatic recovery |
| Publication pending before migration `0014` | Submitted content remains reviewable; approval returns `409` because the original target version is unknown. Cancel, then resubmit; no automatic target inference |
| Lost auth secret with existing database | Restore the corresponding original secret; startup does not generate a replacement |
| Interrupted first initialization | May leave an orphan setup file; inspect authorized installation state before any exact cleanup; never overwrite or reset blindly |
| Credentials misplaced or forgotten | Recovery UI/CLI not implemented; do not delete production data as an improvised password reset |
| Additional backend replica | Unsupported: SQLite is local and credential operations use a single-process identity lock |
| Public access | Blocked by release scope: requires MFA, TLS, proxy, recovery, audit and deployment hardening work |

Test credentials are synthetic; this documentation update does not verify browser flows or live providers. Deployment, public exposure and credential migration are not authorized.
