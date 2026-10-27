# Local Container Foundation

`compose.yaml` builds a non-root application with a read-only root filesystem, a `/data` volume, an `agent-home` volume (`/home/node`; per-user CLI homes under `/home/node/users/<userId>` with each person's Claude, Codex, OpenCode and GitHub logins) and a `claude-home` volume (former shared Claude login, moved to the bootstrap administrator on first start; then empty). Only loopback port 3000 is published. No Docker socket, provider credentials, host home, or repository worktree is mounted.

| Operation | Command / boundary |
|---|---|
| Build and start | `docker compose up --build -d` |
| Health | `docker compose ps`; `curl --fail http://localhost:3000/api/health` |
| Initial access | Authorized operator reads `/data/initial-password` locally; never paste it into chat, logs, screenshots, or Git |
| Operator-only password display | `docker compose exec app cat /data/initial-password`; enter it directly into the local login form, then rotate |
| Default identity | `admin@arzov.local`; change default email before first initialization using `ARZ_BOOTSTRAP_EMAIL` |
| Claude Code login (per person) | **My connections** → Connect Claude: open the sign-in link, paste the `code#state` Claude shows; the CLI stores the login in that person's home. The code is never stored or logged. |
| Codex / GitHub login (per person) | **My connections** → Connect: open the link and type the one-time code; the CLI finishes the login itself |
| OpenCode Go (per person) | **My connections** → paste the API key from opencode.ai/auth (stored only in OpenCode's `auth.json`); free OpenCode Zen models work without it |
| CLI versions | Pinned `@anthropic-ai/claude-code@2.1.296`, `@openai/codex@0.162.1`, `opencode-ai@1.19.0`, GitHub CLI `2.102.0` (release tarball verified against its checksums); auto-updates disabled |
| Normal shutdown | `docker compose down`; volume preserved |
| Destructive reset | Not part of ordinary startup; deleting `app-data` destroys identities and operational data and requires exact confirmation |

The authentication secret is generated once in `/data/auth-secret`, with private file permissions. Preserve it with its database; do not regenerate it on restart. Initial-password files never reset an existing admin. Organization configuration is read from the central repository checkout in `/data/orgs/<orgKey>/central` (`ARZ_ORG_REPOSITORY`, `ARZ_ORG_BRANCH`; the image includes `git`). An administrator syncs it from Projects; the fetch uses that administrator's GitHub login. Until the first sync, or when the checkout is unusable, the configuration copied into the image applies; image-sourced drift beyond content-only edits and added skills still requires a registered reconciliation.

The CEO chat spawns the read-only Claude Code CLI inside the container with an allowlisted environment (no application secrets). There are no connectors, file edits, command execution, public TLS endpoint, MFA, or release updater. Do not expose it publicly. Source builds may use native dependency compilers; no project Python tooling is installed in the final image.
