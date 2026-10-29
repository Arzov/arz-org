# Local Container Foundation

`compose.yaml` builds three non-root application services with read-only root filesystems: **app** (nginx serving the built web app and proxying `/api` to the api; `/api/mcp` is refused there), **api** and **workspace**. A fourth service, **db**, uses the official `postgres:17.11-bookworm` image and private `db-data` volume. PostgreSQL has no host port and joins only the internal `database` network with api; front stays on the default Compose network, workspace stays on its separate `network_mode: bridge`. The api waits for database health before starting.

The api retains `app-data` at `/data` for auth-secret, setup tokens and private runtime files, and `agent-home` at `/home/node` (per-user CLI homes under `/home/node/users/<userId>` with each person's Claude, Codex, OpenCode and GitHub logins). PostgreSQL stores operational records, not application files, auth secrets or CLI logins. Only loopback port 3000 is published, by the front (container port 8080); api is not published and trusts the front's `X-Forwarded-For`. No Docker socket, host home or repository checkout is mounted.

Before fresh startup, manually copy `.env.example` to ignored `.env` and replace both synthetic placeholders: generate a private `ARZ_DB_PASSWORD`; set `DATABASE_URL=postgresql://arzov:<percent-encoded-password>@db:5432/arzov` with the same password (without angle brackets). Both are required by Compose interpolation. Never commit `.env` or share rendered Compose output. PostgreSQL initialization variables apply only to an empty `db-data`; editing `.env` is not password rotation for an existing database.

| Operation | Command / boundary |
|---|---|
| Build and start, fresh installation only | After manual `.env` preparation: `docker compose up --build -d` |
| Health | `docker compose ps`; `curl --fail http://localhost:3000/api/health` |
| First-run setup | While the server has no accounts it writes a one-time token to `/data/setup-token` (mode 0600) and logs only where to find it. Operator: `docker compose exec api cat /data/setup-token`, then complete **Set up Arzov Org** in the browser (owner account and first organization). The token file is deleted afterwards. Never paste it into chat, logs, screenshots, or Git |
| Claude Code login (per person) | **Connectors** → Connect Claude: open the sign-in link, paste the `code#state` Claude shows; the CLI stores the login in that person's home. The code is never stored or logged. |
| Codex / GitHub login (per person) | **Connectors** → Connect: open the link and type the one-time code; the CLI finishes the login itself |
| OpenCode Go (per person) | **Connectors** → paste the API key from opencode.ai/auth (stored only in OpenCode's `auth.json`); free OpenCode Zen models work without it |
| CLI versions | Pinned `@anthropic-ai/claude-code@2.1.296`, `@openai/codex@0.162.1`, `opencode-ai@1.19.0`, GitHub CLI `2.102.0` (release tarball verified against its checksums); auto-updates disabled |
| Normal shutdown | `docker compose down` without `--volumes`; all named volumes preserved |
| Existing SQLite installation | Back up SQLite including WAL/SHM, matching auth secret and all private volumes. Startup fails closed if `/data/app.sqlite` exists. No automatic migration; do not move/delete the file to bypass the guard or reset `app-data` |
| Database transfer/cutover | Tested `apps/api/src/database-cli.ts` supports snapshot/transfer/full-content verification. Human-approved local cutover completed; use the [operator record](../docs/architecture/postgres-cutover.md) for the current private environment and migrated-volume override, not an unqualified startup command |
| Destructive reset | Not ordinary startup or upgrade repair; preserve `db-data`, `app-data`, `agent-home`, `workspaces`, `workspace-tools` and `workspace-socket` |

The authentication secret is generated once in `/data/auth-secret`, with private file permissions. Preserve it with its PostgreSQL database; do not regenerate it on restart. Organization definitions are database-owned, not reconciled from Git/image files. Legacy SQLite migrations and dependency remain only for explicit offline transfer, not current runtime storage. See [first access and native development](../docs/installation/local.md).

Agent runtimes use each person's own connector login and an allowlisted environment, without application database credentials. Workspace commands remain isolated from the application database. Publishing remains separately authorized; actual local deployment, backup and cutover receipts are in the [operator record](../docs/architecture/postgres-cutover.md), not a claim of live-provider or full restore verification. Source builds may use native dependency compilers; no project Python tooling is installed in the final image.
