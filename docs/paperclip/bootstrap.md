# Paperclip Clone-and-Configure Bootstrap

Install from a verified clone of `Arzov/arz-org`; do not import a company package. The existing Paperclip agent carries out this procedure within the operator's authorization. Repository instructions alone do not authorize external changes.

## Sources and Exclusions

| Source | Use |
|---|---|
| `agents/ceo/` | Canonical CEO instructions; supporting posture, checklist, and tool policy |
| `agents/worker/AGENTS.md` | One Worker identity referencing the shared Worker procedure |
| `skills/arzov/{project}-{department}-{capability}/` | Canonical skills and complete reference files; explicit `arzov/{name}` keys |
| `projects/` | `registry.yaml` repository inventory; `{project}/README.md` context, `{project}/project.yaml` definition |
| `docs/paperclip/`, skill references | Installation (`docs/paperclip/`); Task, connector, project policies in their owning skills |
| Excluded client adapters | Ignore `.agents/`, `.claude/`, `.codex/`, `.opencode/`, root `AGENTS.md`, root `CLAUDE.md`, and `opencode.json` when configuring Paperclip agents and skills; these serve direct client sessions only |

Do not recursively discover every `AGENTS.md` or `SKILL.md` in the clone. Select the canonical trees above; no company import, export restore, adapter-stub registration, or package collision strategy is part of installation.

## Desired Agent State

| Name | Paperclip role | Runtime policy | Reports to |
|---|---|---|---|
| `CEO` | `ceo` | `selected`: Claude, Codex, or OpenCode | Human/board |
| `Worker` | `general` | `inherit_parent`: selected harness, model, and account | Existing CEO |

## Authorized Installation Sequence

1. Verify the existing `Arzov` company, installing agent's authority, existing CEO identity, and installed Paperclip capabilities. If unavailable, report the blocker; do not create a replacement company or CEO.
2. Select an approved host path. Verify its parent and existing contents; clone the exact repository only into an unused target, or verify remote, revision, and dirty state of an existing clone. Never overwrite unrelated work or switch credentials. Record the source revision.
3. Read this policy, `SKILLS.md`, Task policy, and connector policy from the clone. Reading configuration does not require a worktree in `arz-org`; use one only for explicitly requested repository edits.
4. Inspect existing agent IDs, names, roles, reporting lines, adapter configuration, instructions, permissions, and active runs. Prepare a bounded create/update diff using the installed UI/API. Preserve the existing company and CEO identities; do not delete, duplicate, or blindly replace agents. Do not interrupt running agents without exact authorization.
5. Reconcile only CEO and Worker through supported configuration/hire operations. Honor Paperclip's approval queue; a pending hire is not installed. Keep Worker paused during setup, timers disabled, and its creation/delegation authority disabled. Read back supported grants; role `general` alone does not enforce nondelegation. Retire legacy provider-specific definitions only with exact authorization; preserve historical runs and data.
6. Configure each agent's instructions from its canonical bundle. Prefer supported repository-backed sources; if the adapter requires managed copies, record their source revision and refresh only during explicitly requested maintenance. Do not grant runtime writes to canonical repository instructions outside an authorized repository-change Task. Keep agent-owned writable directories separate.
7. Register canonical skills through the supported Paperclip skill-library mechanism, preserving complete procedures and references. Attach `arz-str-worker` to Worker and the CEO's declared startup skills to CEO; make applicable Arzov skills available on demand. Register Streeling skills as project-specific and attach only when required for STG work. Never attach client discovery stubs or treat availability as authorization.
8. Reconcile only explicitly requested project configuration from the registry. Arzov is the organizational project (`arz`), not the repository name; do not create a Project named `arz-org`. Do not clone code/signing repositories simply to install instructions. Code workspaces and worktrees belong only to repositories changed by a Task.
9. Configure [connectors](../../skills/arzov/arz-str-core/references/connectors.md), models, host paths, and budgets under separate gates. Both roles support Claude, Codex, and OpenCode; Worker inherits CEO's selected harness, model, and account without separate credentials. Connections and credential placement remain user-controlled; never expose secrets. For OpenCode, select a valid model, not a template default.
10. Run separately authorized bounded adapter/instruction/skill checks. Verify two identities, roles, reporting line, inherited runtime, grants, complete skill loading, source revisions, paused states, and disabled timers. Record commands, receipts, failures, and skipped checks in the Task. Activate only explicitly approved agents; Worker receives complete independent packages from CEO.

## Maintenance and Recovery

| Trigger | Action |
|---|---|
| Missing capability or permission | Report provider limitation and exact denied operation; no account switch, plugin installation, scope expansion, or invented configuration |
| Existing conflicting configuration | Show bounded effects and obtain applicable approval; preserve unrelated settings and identity |
| Skill/agent addition or change | Manual user edit or explicit human request/Task only; worktree in `arz-org` only because that repository is being edited |
| New observation during project work | Keep evidence in the owning Paperclip Task; no candidate skill, automatic promotion, or incidental `arz-org` edit |
| Recovery or reinstall | Verify clone/revision and existing runtime state, then repeat bounded reconciliation; no company import or destructive reset |
