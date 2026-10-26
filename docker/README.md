# Local Container Foundation

`compose.yaml` builds a non-root application with a read-only root filesystem and a dedicated `/data` volume. Only loopback port 3000 is published. No Docker socket, provider credentials, host home, or repository worktree is mounted.

| Operation | Command / boundary |
|---|---|
| Build and start | `docker compose up --build -d` |
| Health | `docker compose ps`; `curl --fail http://localhost:3000/api/health` |
| Initial access | Authorized operator reads `/data/initial-password` locally; never paste it into chat, logs, screenshots, or Git |
| Operator-only password display | `docker compose exec app cat /data/initial-password`; enter it directly into the local login form, then rotate |
| Default identity | `admin@arzov.local`; change default email before first initialization using `ARZ_BOOTSTRAP_EMAIL` |
| Normal shutdown | `docker compose down`; volume preserved |
| Destructive reset | Not part of ordinary startup; deleting `app-data` destroys identities and operational data and requires exact confirmation |

The authentication secret is generated once in `/data/auth-secret`, with private file permissions. Preserve it with its database; do not regenerate it on restart. Initial-password files never reset an existing admin. Changed definitions require a supported exact revision-pinned reconciliation; the registered Worker consolidation preserves the previous snapshot, identities and historical assignments. Unregistered drift still fails closed, with no automatic overwrite.

This slice has no runner service, AI subscriptions, chat execution, board, connector authentication, public TLS endpoint, MFA, or release updater. Do not expose it publicly. Source builds may use native dependency compilers; no project Python tooling is installed in the final image.
