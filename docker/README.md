# Local Container Foundation

`compose.yaml` builds three non-root services with read-only root filesystems: **app** (nginx serving the built web app and proxying `/api` to the api; `/api/mcp` is refused there), **api** and **workspace**. The api has a `/data` volume, an `agent-home` volume (`/home/node`; per-user CLI homes under `/home/node/users/<userId>` with each person's Claude, Codex, OpenCode and GitHub logins). Only loopback port 3000 is published, by the front (container port 8080); the api is not published and trusts the front's `X-Forwarded-For` for each visitor's address. No Docker socket, provider credentials, host home, or repository worktree is mounted.

| Operation | Command / boundary |
|---|---|
| Build and start | `docker compose up --build -d` |
| Health | `docker compose ps`; `curl --fail http://localhost:3000/api/health` |
| First-run setup | While the server has no accounts it writes a one-time token to `/data/setup-token` (mode 0600) and logs only where to find it. Operator: `docker compose exec api cat /data/setup-token`, then complete **Set up Arzov Org** in the browser (owner account and first organization). The token file is deleted afterwards. Never paste it into chat, logs, screenshots, or Git |
| Claude Code login (per person) | **Connectors** → Connect Claude: open the sign-in link, paste the `code#state` Claude shows; the CLI stores the login in that person's home. The code is never stored or logged. |
| Codex / GitHub login (per person) | **Connectors** → Connect: open the link and type the one-time code; the CLI finishes the login itself |
| OpenCode Go (per person) | **Connectors** → paste the API key from opencode.ai/auth (stored only in OpenCode's `auth.json`); free OpenCode Zen models work without it |
| CLI versions | Pinned `@anthropic-ai/claude-code@2.1.296`, `@openai/codex@0.162.1`, `opencode-ai@1.19.0`, GitHub CLI `2.102.0` (release tarball verified against its checksums); auto-updates disabled |
| Normal shutdown | `docker compose down`; volume preserved |
| Destructive reset | Not part of ordinary startup; deleting `app-data` destroys identities and operational data and requires exact confirmation |

The authentication secret is generated once in `/data/auth-secret`, with private file permissions. Preserve it with its database; do not regenerate it on restart. Organization configuration comes from the files copied into the image (until it moves to the database); drift beyond content-only edits and added skills requires a registered reconciliation. The image includes `git` for upcoming task worktrees.

The CEO chat spawns the read-only Claude Code CLI inside the container with an allowlisted environment (no application secrets). There are no connectors, file edits, command execution, public TLS endpoint, MFA, or release updater. Do not expose it publicly. Source builds may use native dependency compilers; no project Python tooling is installed in the final image.
