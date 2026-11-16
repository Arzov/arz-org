# Zorg — First Implementation Slice

## Intent and Boundary

Approved route: existing `feat/org-280-port-paperclip` worktree; no new worktree, branch, commit, push, or provider mutation. Build a runnable foundation, not a claim that the full planned orchestrator is complete. Collaboration and durable reusable procedures support Arzov's Connect and Transcend goals.

| Included | Deferred |
|---|---|
| Node 24/TypeScript monorepo, Fastify, React, SQLite/Drizzle | Kanban/chat execution, native runtime sessions, MCP and service connectors |
| Single seeded Arzov company, two projects, four agents, 17 skills | Agent-driven repository changes, PR/release automation, archived-task deletion |
| Maintained Better Auth authentication; random initial admin password, mandatory rotation | MFA and hardened Internet exposure; do not publish this slice publicly |
| Admin-issued one-use collaborator invitation | Public signup, multiple companies, shared subscription accounts |
| Immutable source snapshot projected into SQLite; restart preserves operational data | Automatic activation of changed definitions; conflicts require explicit future reconciliation |
| Local Docker Compose and documented persistent storage | Production deployment or real account authentication |

## Frozen Acceptance

CEO-authored contracts: `tests/acceptance/configuration.test.ts`, `access.test.ts`, `web.test.tsx`. Workers may not edit these tests. Defective contracts return to CEO. API contract: `createApp(options)` returns a Fastify instance; options name database path, config root, public base URL, auth secret, bootstrap email and private bootstrap-password file. Tests use only synthetic identities and isolated local storage, never real credentials or services.

| Endpoint | Contract |
|---|---|
| `GET /api/health` | Non-sensitive liveness |
| `GET /api/session` | Authenticated public user role and forced-rotation flag |
| `POST /api/auth/sign-in/email` | Better Auth session cookie; same-origin mutation |
| `POST /api/auth/sign-up/email` | Forbidden public signup |
| `POST /api/account/password` | Current-password verification, stronger new password, clear forced rotation only after success |
| `GET /api/catalog` | Authenticated, rotated user; approved active snapshot only |
| `POST /api/invitations` | Rotated admin only; strict email/name payload; single-display secret, no-store |
| `POST /api/invitations/accept` | Same-origin, expiring hashed token, one-use atomic consumption, collaborator only |
| `POST /api/organizations` | Not available: an instance is one organization (404) |

## DAG and Validation

1. CEO freezes contracts and observes Red.
2. Independent packages: configuration loader/definitions; backend/auth/persistence; web UI. Writes are path-disjoint; no external services or Git mutations.
3. CEO integrates Compose, startup docs and security checks; fresh worker reviews.
4. Execute `pnpm test`, `pnpm typecheck`, `pnpm build`, coverage and applicable Docker build/smoke checks. Report actual evidence, skipped tests and limitations; no invented coverage or installation result.
