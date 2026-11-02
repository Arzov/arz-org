# Specification — Organization Overview and Personal GitHub Access

Central work: Arzov/arz-org#280 · `feat/org-280-port-paperclip`

| Section | Owner | Status |
|---|---|---|
| Intent | CEO | approved |
| Delivery Plan | CEO | approved |
| Evidence | CEO | approved |
| Work Packages | CEO | approved |

## 1. Intent — WHAT/WHY

### Problem

Overview displays an organization description but admins cannot configure it, and its summary tiles do not navigate. Connectors also has an organization-wide GitHub link that filters repository discovery and implies company membership grants access. GitHub permissions are per user and must remain GitHub-authoritative.

### Decision Filter

Entertain: no · Connect: yes, by clarifying shared organization context and per-person collaboration · Transcend: yes, through accurate, reusable access controls. Assumption-based; no usage data was supplied.

### Requirements

- R1: Admins can edit and save an organization description; collaborators can read it. The existing persisted `organization.description` field is reused; no duplicate data model or destructive migration.
- R2: Overview summary tiles are keyboard-accessible links to their corresponding navigation destinations: Members, Projects, Agents, Skills, and Tasks (open/done tasks both go to Tasks).
- R3: Remove the organization GitHub connector, link/unlink UI and membership gate. Each person uses only their own GitHub connection and permissions.
- R4: Project repository references remain organization-visible configuration, not access grants. Repository discovery, access checks, cloning and agent work use the current person's own GitHub authorization.
- R5: If the current person lacks access to a referenced repository, display a clear repository-specific notice and preserve GitHub's denial reason; never imply that adding a reference grants access.
- R6: Keep legacy stored `github_organization` data inert and unexposed for compatibility; do not destroy it in this task.

### Done When

- [ ] AC1: An admin updates the description and sees the saved text on Overview after reload; collaborators cannot submit changes.
- [ ] AC2: Every Overview summary tile is an accessible link to the correct menu route.
- [ ] AC3: Connectors has no organization GitHub tab/card or membership status request; the user's GitHub connector remains available to all members.
- [ ] AC4: Repository listing ignores any legacy organization link and returns only repositories visible to the requesting person's GitHub account.
- [ ] AC5: Access denial for a project repository is shown with the repository identity and a clear instruction to obtain access on GitHub; organization registration never bypasses it.
- [ ] AC6: Existing legacy organization GitHub data is preserved but is not exposed in API, UI, MCP or repository filtering.

### Not Included

- Dropping the legacy `github_organization` database column/data.
- Granting GitHub access, changing repository membership/permissions, or substituting another GitHub identity.
- Public deployment, release, merge, commit or push.

## 2. Delivery Plan — HOW

### Approach

1. Reuse the persisted description field and add an admin-only update route with bounded validation and a corresponding Overview editor.
2. Render summary cards as route links.
3. Remove active organization GitHub UI/routes/tooling and repository-list filters; keep inert legacy storage for compatibility.
4. Verify per-person repository access surfaces both preflight access state and actionable denial when work is attempted.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Behavior tests | `tests/acceptance/overview-page.test.tsx`, `tests/acceptance/github-organization.test.tsx`, `tests/acceptance/runtime-connections.test.ts`, `tests/acceptance/github-organization.test.ts`, `tests/acceptance/management-tools.test.ts` | CEO-authored before production edits |
| API/domain/UI implementation | Existing ORG-280 worktree only | User confirmed branch `feat/org-280-port-paperclip` |
| Local deployment | Existing `localhost:3000` app and API | Explicitly authorized by requester on 2026-11-02 |
| Merge/push | None | Not authorized |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Existing description column already exists | Reuse it; verify authorization/validation, no duplicate migration |
| Old GitHub organization value may exist | Keep stored column untouched; remove every active read/use and public API surface |
| Private repository denial may be indistinguishable from not-found in GitHub | Report access as GitHub reports it without exposing repository data or claiming a permission change |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1–AC2 | API and UI tests for update permissions, persistence, rendering and route targets | Overview and organization acceptance tests | V2 targeted |
| E2 | AC3–AC4, AC6 | API, repository-list, MCP/tool and UI regressions; source scan of active references | GitHub organization and connection tests | V2 targeted |
| E3 | AC5 | Per-person denied-access message and project UI test | GitHub/repository access acceptance tests | V2 targeted |
| E4 | Overall | `pnpm typecheck`, `pnpm build`, focused acceptance tests, `git diff --check` | ORG-280 worktree | V2 targeted |

### Technology Tests

Executable applicability: yes.

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | Acceptance/UI | `tests/acceptance/overview-page.test.tsx` | Admin description editing and tile navigation absent | Mock API, user events |
| TT2 | Acceptance/UI | `tests/acceptance/github-organization.test.tsx` | Organization connector still present | Mock API, fake connector status |
| TT3 | Acceptance/API | `tests/acceptance/github-organization.test.ts` | Link endpoints/member gate still present | Synthetic persistence, fake GitHub |
| TT4 | Regression/API | `tests/acceptance/runtime-connections.test.ts` | Repository list may still filter by legacy organization | Fake GitHub and per-user connections |
| TT5 | Regression/tool | `tests/acceptance/management-tools.test.ts` | Organization-link management tool still exists | Synthetic actor, fake tool dependencies |

## 4. Work Packages — STEPS

| ID | Executor | Dependencies | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO | none | Author/fail the frozen Overview, Connector, repository API and tool tests | Tests above only |
| W2 | CEO | W1 Red | Organization description update API and persistence reuse; remove active org GitHub settings/routes/permissions filter | API/persistence paths in ORG-280 route |
| W3 | CEO | W1 Red | Overview description editor and navigable stats; personal-only connector/access messaging | Web paths in ORG-280 route |
| W4 | CEO | W2–W3 | Run focused suite, typecheck/build/diff checks; record unverified browser evidence | No deploy/commit/push/merge |

## Evidence and Handoff

- Existing `organization.description` column and `Organization.description` field were already persisted; the new admin-only `PATCH /api/organization` edits that field, so no duplicate schema field or migration was needed.
- Overview cards now link to `#members`, `#projects`, `#agents`, `#skills`, and `#tasks`; both task summaries link to Tasks.
- Organization GitHub UI, API routes, MCP/management tools, membership checker and repo-list filter are removed. `GET /api/repositories` and MCP repository listing now use the requesting person's own GitHub login. The legacy `github_organization` column remains unmapped from the active Organization type and is not read or exposed, preserving stored values without product behavior.
- Project access UI shows the repository-specific `No access` state with a permission remediation message; Chat project choices say how many referenced repositories are accessible to that person. Existing clone failure behavior reports `You don't have access to {owner/name} on GitHub.`
- CEO Red/Green `pnpm exec vitest run tests/acceptance/overview-page.test.tsx tests/acceptance/github-organization.test.tsx tests/acceptance/github-organization.test.ts tests/acceptance/runtime-connections.test.ts tests/acceptance/management-tools.test.ts tests/acceptance/projects-page.test.tsx tests/acceptance/mcp-tasks.test.ts tests/acceptance/chat-screen.test.tsx tests/acceptance/runtime-picker.test.tsx --maxWorkers=1` → 9 files, 79 tests passed.
- `pnpm typecheck` passed. `pnpm build` passed; Vite retained its >500 kB chunk warning. `git diff --check` passed.
- Full `pnpm test:coverage` → 127 files, 826 tests passed; configured gate failed: statements 94.98% and branches 91.55% (<95%), functions 95.53%, lines 97.93%. No coverage waiver or passing claim.
- Local deployment authorized by requester: built `arzov-org-app:overview-github-20261102` (`sha256:27371cc34b4d517c837a22bf14b8341897501b76bea6a8ba41fe8d5a081ea70e`) and `arzov-org-api:overview-github-20261102` (`sha256:6e3d41a0ccf8ca146cbe8c2c6081c4bfdf3ab81fa03a80361f8cca7e9b758ca7`). Before restart, private ignored backups: PostgreSQL custom dump 1,313,898 bytes, app-data archive 19,618,335 bytes, agent-home archive 106,919,835 bytes, all mode 0600; `pg_restore --list` and `gzip -t` passed. No restore rehearsal.
- Local service update: `docker compose ... -f overview-github-20261102.override.yaml up -d --no-build --no-deps --wait --wait-timeout 180 api app` using the live Compose chain recorded by Docker labels. API/front recreated; database and workspace were not. Both app/API health checks are healthy; DB healthy, workspace remained running; root `200`, `/api/health` `{"status":"ok"}`, removed `/api/organization/github` route `404`, unauthenticated `/api/repositories` `401`. Database counts before/after unchanged: active runs 0, users 2, organizations 2, tasks 14, chat runs 100. API restart invalidated any in-memory local pairing/job state; the runner needs to pair again.
- Real browser review: NOT PERFORMED. `pnpm test:coverage` ran 127 files / 826 tests but missed configured thresholds (statements 94.98%, branches 91.55% vs 95%); therefore `V3 unverified` for graphical and live GitHub permission behavior. No commit, push or merge.
