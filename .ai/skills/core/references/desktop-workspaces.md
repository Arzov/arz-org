# Repository Workspace Preflight

Arzov does not provide installation, configuration, bootstrap prompts, or support for loading all Arzov skills or agents in Claude Desktop or Codex Desktop. Repository-local `.claude/` and `.agents/` adapters remain versioned runtime entrypoints; they do not imply desktop installation support.

## Owners

| Concern | Authority |
|---|---|
| Roles and configured workers | [AGENTS.md](../../../../AGENTS.md) |
| Claude entrypoint | [CLAUDE.md](../../../../CLAUDE.md) |
| Approved skills and addition gate | [SKILLS.md](../../../../SKILLS.md) |
| CEO operating instructions | [org-ceo-playbook](../../org-ceo-playbook/SKILL.md) |
| Permissions and Google Cloud authentication | [Standards](standards.md#runtime-and-tool-authority) |
| Durable work and route lifecycle | [Work management](../../work-management/references/work-management.md) |
| External tools and artifacts | [Official tools](official-tools.md) |
| Corporate Drive scaffolding and secret-storage guidance | [Google Drive](google-drive.md) |

## Common Preflight

1. Select the assigned `arz-org` checkout/worktree; record path, branch, HEAD, and dirty state. No duplicate route for runtime access.
2. Verify root `CLAUDE.md`, `AGENTS.md`, `SKILLS.md`, `.ai/skills/`, and required `.ai/projects/` context. Select the route root, not its parent or a sibling clone.
3. Verify expected remote/local Git identity and actual runtime, operating-system, and provider permissions before repository reads or mutations.
4. Missing access or conflicting instructions → report the exact gap; do not infer discovery, permissions, or readiness.

| Repository resolution | CEO action |
|---|---|
| Project context | Read `.ai/projects/registry.yaml` and `.ai/projects/{project}/README.md`; skills under `skills/`, specs under `specs/`, knowledge under `knowledge/` |
| Local code | Default independent clones: siblings of primary `arz-org`; verify repository root, remote, branch, HEAD and dirty state before use; clone on demand only within task authorization |
| Task routes | Each repository owns `.ai/.worktrees/{SCOPE}-{issue}-{slug}/`; central knowledge stays in `arz-org`, not clones |
| External access | Native runtime/OS permissions authoritative; no blanket external grants or automatic additional-directory registration; unavailable access → report boundary |
| Skill discovery | Root stubs → canonical `.ai/skills/` or `.ai/projects/{project}/skills/`; never recursively register project/spec roots |

## Verification

| Trigger | Check / response |
|---|---|
| Wrong root or revision | Compare runtime root and Git HEAD with the intended route; reopen the exact root; no mutations until reconciled |
| Missing skill | Check expected name in `SKILLS.md`, repository stub, canonical target, and folder accessibility; a canonical file does not prove runtime discovery |
| Unexpected instructions | Inspect the effective instruction chain; report conflicts; do not edit external/global settings automatically |
| Missing `org-worker` | Direct CEO; record no configured worker; provider internal helpers are not Arzov delegation destinations |
| Changed entrypoint, skill, or runtime files | Reload the applicable runtime; verify again; record observed behavior rather than assume hot reload |
| Inaccessible folder or link target | Report exact inaccessible path and permission boundary; do not widen access silently |
| Detached exports stale | Compare manifest against current authorized source; user refreshes approved context after changes; no automatic folder synchronization |

## Runtime Continuity

| Transition | Required continuity |
|---|---|
| Local task execution | One mutating runtime session per task worktree; bounded path-disjoint workers only through CEO-owned envelopes; no independent competing writers |
| Resume in another runtime | Stop the previous mutating session; reopen the same authorized route; reverify root, revision, dirty state, skills, and permissions |
| Handoff | Tracked: durable Issue/PR/spec links, exact route/HEAD and pending decisions/evidence/blockers. Untracked: explicit opt-out, authorized objective/deliverable, detached path/HEAD if applicable, evidence/blockers; Issue/PR fields `not applicable`; preserve authorized context rather than assume shared chat memory |
| External artifact | Preserve provider link and metadata through [Official tools](official-tools.md#artifact-continuity); no implied upload, sharing, or synchronization |
