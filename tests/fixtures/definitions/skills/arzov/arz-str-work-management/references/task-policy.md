# Arzov Org Task Policy

Arzov Org Tasks: sole plans/evidence/status/closure record, never agent-assigned; GitHub: repository/PR authority, not Task lifecycle.

## Task Record
| Field | Rule |
|---|---|
| Title | Concise outcome; no scope/department prefix |
| Description | Markdown `## Objective` + current `## Tasks` checklist |
| Type | Exactly one `type:*` label: `feature`, `task`, `bug`, `chore`, `campaign`, `decision`, `skill-candidate` |
| Project / scope | Prefix drives new identifiers only (`ARZ-n` Arzov, `STG-n` Streeling). Reserved `ORG`: organization/app definitions, connectors, publishing; admin direct changes record closed `ORG` tasks |
| Tags | Optional department (`str`, `tch`, `grw`, `dsn`, `lgl`, `fin`), priority, target date |
| Labels | Optional `labels`: ≤20 raw entries; NFKC, trim, collapse spaces, lowercase; 1–40 JavaScript characters after normalization; reject control/format characters; deduplicate in first order. Exact normalized `label` filter; no type/status/permission changes |
| Repositories | Touched, registered full `owner/name`; legacy short names only if unambiguous in eligible registry, never rebind owners. Ordinary scopes: own repositories; `ORG`: active organization's registry union. Admins may register directly under `ORG`; prefix/project identity immutable |
| Pull requests | Automatic identifier matching: branch, title or body. Manual `pullRequests: { repository, number }[]`: ≤20, positive safe-integer numbers; repository registered AND attached; case-insensitive identity deduplication. Offline save is unverified. Detach only with dependent refs removed in the same versioned patch; preserve historical stranded refs and unrelated edits |
| Resolution | Accept (`done`)/cancel requires comment: outcome, validation, references, omissions, residual risk |
| Archive / delete | Any collaborator: archive hides/read-only until restored, history retained. Prefer archive; deletion permanent, admin-only, typed `delete`. Agents: neither |

Chat: selected primary, no Task-owned chat. Agents: Arzov Org MCP read/update through `in_review`; collaborators stop there. Human admins alone accept/cancel; may accept own work from any open status with resolution.

Database: definitions/history. Admins manage agents/projects/repositories/organization skills; collaborator publication creates `in_review` `ORG` task. Admin reviews immutable submitted snapshot in Task details before accept (`done`, publishes)/cancel (rejects); personal edits cannot change it. Current `version` required; stale `409` → reload.

## Lifecycle

1. Ask-mode: conversation, no automatic worktree. Started Task: intent, scope, acceptance, evidence, dependencies, human gates.
2. CEO: delivery plan/independent packages; production awaits approved scope/acceptance.
3. Worktrees: only at `in_progress`, only edited repositories. Read agents/skills from verified `arz-org` without central route; explicit `arz-org` edits use its own worktree.
4. Approved package only; record actual results/skips. Commit/push/open PR only if requested/explicitly authorized.
5. CEO: reconcile Task/plan evidence, link PRs, request human acceptance. Close/cancel/reopen only by applicable human decision in Arzov Org; never infer from GitHub PR/Issue state.

## Roles and Repository Scope

| Concern | Rule |
|---|---|
| CEO | `ceo`; Claude/Codex/OpenCode; sole decisions/planning/delegation/fan-in/human routing |
| Direct subagents | Optional, nondelegating; inherit harness/model/account; no deeper graphs. New organizations: CEO + `ORG`, Worker optional; imported Worker: `skills/arzov/arz-str-worker/SKILL.md` |
| Worker | Complete independent package; no delegation/lifecycle/acceptance or inferred merge/deploy/publication/spend/outreach/cleanup |
| Repository instructions | Assigned role overrides default CEO; never promotes Worker |
| Routes | Repository-local worktree/branch with Task reference; no mandatory numeric GitHub Issue/central/child routes |
| GitHub | Owns repositories/branches/commits/labels/PRs; links support evidence, not Task resolution. Viewer connection/cache only; read-only, no writes/account pooling. Automatic: 100 recent PRs/repository, identifier matches; explicit lookup beyond window, merged/deduplicated by repository+number. Show loading/error/retry/limited/inaccessible/unavailable states, never false “None found”; missing PR ≠ repository denial. Refresh on task-version changes; no persisted private metadata or credential-bearing errors |
| Skill/agent edits | Manual user edit/explicit human request/Task only; no incidental `arz-org` changes |

## Skills
- Database: active skills; `skills/arzov/{project}-{department}-{capability}/SKILL.md`/[catalog](../../../../SKILLS.md): import/library. Immutable `org-*`: always included.
- No candidate registry/automatic creation/promotion/sync/mandatory post-project repository update; observations stay in Task.
- Explicit maintenance: source → `arz-org` worktree/review; database → definition controls; no automatic runtime-to-source overwrite. Personal skills owner-private; forks never shadow organization runtime skills.
- Explicit scope: `arz-*` organizational Arzov; `stg-*` Streeling only.

## Safety
- Secrets: approved runtime store, never repository/Task comments/prompts/PRs.
- Least permissions/connector access/budgets; actual provider capability; availability ≠ authorization.
- Exact approvals: irreversible/broad/credential-exposing/production/deployment/publication/outreach/spend.
