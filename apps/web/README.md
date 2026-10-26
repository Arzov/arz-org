# Arzov Control Web

Local React workspace with persisted tasks and approved configuration metadata. Contracts: [authentication/catalog](../../docs/architecture/first-slice.md) and [tasks](../../docs/architecture/tasks-slice.md).

## Run from the repository root

| Command | Result |
|---|---|
| `pnpm dev:web` | Vite on `127.0.0.1`; `/api` proxied to `http://127.0.0.1:3000` |
| `pnpm exec vitest run tests/acceptance/web.test.tsx` | Frozen web acceptance tests with mocked HTTP |
| `pnpm exec vitest run tests/acceptance/workspace.test.tsx tests/acceptance/web.test.tsx tests/acceptance/web-interactions.test.tsx` | Workspace and authentication/catalog frontend regressions with mocked HTTP |
| `pnpm typecheck` | Repository TypeScript checks, including web |
| `pnpm build` | Static assets in `apps/web/dist` |

Start the API separately using the repository’s API instructions. Use the exact browser origin authorized by the API’s public base URL; the proxy preserves the browser’s Origin header. Do not expose this slice to the Internet. Vite preview is not an API server and has no configured API proxy.

## Access and scope

| Flow | Behavior |
|---|---|
| Sign in | Native email/password endpoint; browser-managed same-origin session cookies |
| First access | Password rotation before catalog access; re-authentication if rotation invalidates the session |
| Catalog | Approved organization, project, agent, skill metadata and snapshot revision |
| Workspace | Persistent single-organization navigation; `#tasks` by default, dedicated `#projects`, `#agents`, `#skills`, `#overview`, and admin-only `#collaborators` |
| Tasks | Board/List share the server collection; project/assignee/status filters, search, 100-task pages and explicit Load more; lane counts describe loaded tasks only |
| Task editing | Create in Backlog; details edit title, description, agent definition, priority and allowed status; versioned PATCH, audit activity and explicit stale-conflict reload |
| Terminal actions | Admin-only accept/cancel/reopen require typing the exact confirmation before saving; assignment never starts execution |
| Theme | Light/dark preference under harmless `arz-theme` localStorage key; no authentication data in storage |
| Invitation | Rotated administrator creates a private single-use link; token carried in `#invite=…`, never a query parameter |
| Acceptance | Fragment captured in memory and removed from browser history before API requests; collaborator chooses a password |
| Sign out | Native sign-out endpoint; clears the displayed workspace after success |
| Deferred | Chat, agent execution, connectors, account listing/management; no simulated actions |

Passwords and invitation links are not logged or placed in browser storage. Invitation creators must copy the displayed link and share it privately; dismissing it or leaving the page discards the displayed secret. UI role checks are presentational only: the backend remains the authorization authority.

The frontend suites use mocked HTTP and do not establish real cookie, database transaction, invitation-consumption, browser layout, or accessibility guarantees. All active collaborators currently share both projects; restricted project membership is not implemented. Native drag supports permitted nonterminal transitions; the keyboard-accessible status selector remains available. Terminal dragging never submits approval: use Task details and exact administrator confirmation. Exhausted pagination requests an explicit reload when reported totals and unique loaded counts diverge.
