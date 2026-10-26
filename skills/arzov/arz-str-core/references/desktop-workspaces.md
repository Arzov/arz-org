# Repository Workspace Preflight

Arzov Control orchestrates Arzov work. Repository-local Codex, Claude, and OpenCode adapters redirect to canonical bundles and skills; they do not replace Arzov Control tracking or create another management hierarchy.

## Owners

| Concern | Authority |
|---|---|
| Roles and configured workers | [AGENTS.md](../../../../AGENTS.md) |
| Arzov Control installation | [Local installation](../../../../docs/installation/local.md) |
| Approved skills and addition gate | [SKILLS.md](../../../../SKILLS.md) |
| Agent instruction bundles | [`agents/`](../../../../agents) |
| Permissions and Google Cloud authentication | [Standards](standards.md#runtime-and-tool-authority) |
| Durable work and route lifecycle | [Task policy](../../arz-str-work-management/references/task-policy.md) |
| External tools and artifacts | [Official tools](official-tools.md) |
| Corporate Drive scaffolding and secret-storage guidance | [Google Drive](google-drive.md) |

## Common Preflight

1. Read the verified `arz-org` configuration checkout without a worktree when it is not edited; record path, branch, HEAD, and dirty state. Allocate worktrees only in repositories actually edited; no duplicate route for runtime access.
2. Verify root `AGENTS.md`, `SKILLS.md`, `agents/`, `skills/arzov/`, and required `projects/` context. Select the route root, not its parent or a sibling clone.
3. Verify expected remote/local Git identity and actual runtime, operating-system, and provider permissions before repository reads or mutations.
4. Missing access or conflicting instructions → report the exact gap; do not infer discovery, permissions, or readiness.

| Repository resolution | CEO action |
|---|---|
| Project context | Read `projects/registry.yaml` and `projects/{project}/README.md`; project-scoped skills under root `skills/arzov/`, historical specs under `specs/`, knowledge under `knowledge/` |
| Local code | Default independent clones: siblings of primary `arz-org`; verify repository root, remote, branch, HEAD and dirty state before use; clone on demand only within task authorization |
| Task routes | Edited repositories own `.ai/.worktrees/{SCOPE}-{task-reference}-{slug}/`; no mandatory central or child route prerequisite |
| External access | Native runtime/OS permissions authoritative; no blanket external grants or automatic additional-directory registration; unavailable access → report boundary |
| Skill discovery | Arzov Control loads the sources declared in `config/instance.yaml`; canonical `skills/arzov/{name}/SKILL.md`, `key: arzov/{name}`; project skills explicitly scope to one project; no package import or recursive specification registration |

## Verification

| Trigger | Check / response |
|---|---|
| Wrong root or revision | Compare runtime root and Git HEAD with the intended route; reopen the exact root; no mutations until reconciled |
| Missing skill | Check expected name in `SKILLS.md`, canonical folder, configured checkout, and folder accessibility; canonical existence does not prove runtime loading; no automatic creation or sync |
| Unexpected instructions | Inspect the effective instruction chain; report conflicts; do not edit external/global settings automatically |
| Missing `worker` | Direct CEO; record no configured worker; provider internal helpers are not Arzov delegation destinations |
| Changed entrypoint, skill, or runtime files | Reload the applicable runtime; verify again; record observed behavior rather than assume hot reload |
| Inaccessible folder or link target | Report exact inaccessible path and permission boundary; do not widen access silently |
| Detached exports stale | Compare manifest against current authorized source; user refreshes approved context after changes; no automatic folder synchronization |

## Runtime Continuity

| Transition | Required continuity |
|---|---|
| Local task execution | One mutating runtime session per task worktree; bounded path-disjoint workers only through CEO-owned envelopes; no independent competing writers |
| Resume in another runtime | Stop the previous mutating session; reopen the same authorized route; reverify root, revision, dirty state, skills, and permissions |
| Handoff | Arzov Control Task/plan and PR links, exact route/HEAD, pending decisions/evidence/blockers; preserve authorized context rather than assume shared chat memory |
| External artifact | Preserve provider link and metadata through [Official tools](official-tools.md#artifact-continuity); no implied upload, sharing, or synchronization |
