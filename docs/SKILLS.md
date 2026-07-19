# Arzov Skills

Skills are instruction entrypoints discovered by OpenCode. Active skills and quarantined proposals have different locations and lifecycle gates; a candidate is never an active skill.

## Active Discovery Boundaries

| Class | Location | Discovery |
|---|---|---|
| Global company skills | `.opencode/skills/{name}/SKILL.md` | OpenCode default project discovery |
| Active project skills | `projects/{project}/.opencode/skills/{project-code}-{capability}/SKILL.md` | Only approved stable paths explicitly listed in root `opencode.json` |
| Quarantined candidates | `projects/{project}/.opencode/skill-candidates/{project-code}-{capability}/` | Never registered or discovered; `SKILL.md` is forbidden |

The root configuration explicitly registers the active Arzov path `projects/arzov/.opencode/skills`. It does not scan all projects, submodules, or candidate directories. Stable project skill folders and frontmatter names use exactly one project-code prefix: Arzov uses `arz-{capability}`, not a company/department double prefix.

An active entrypoint is named exactly `SKILL.md` and has valid YAML frontmatter whose lowercase hyphenated `name` matches its folder and whose `description` states what the skill does and when it triggers. A project skill may specialize global policy but cannot broaden runtime permissions or weaken company policy, security, human approvals, TDD, or quality gates.

## Global Skills

| Skill | Purpose / trigger |
|---|---|
| `core` | Shared mission, terminology, leadership, language, and delegation references. |
| `sdd` | Spec → plan → tasks lifecycle for features. |
| `work-management` | Canonical request, planning, scheduling, review, closure, cancellation, and reopen workflow for code and non-code work. |
| `org-ceo-playbook` | CEO strategy, central Issues, department routing, ready-node orchestration, fan-in. |
| `tch-cto-playbook` | Architecture, investigation, GitFlow, engineering plans, adversarial review, Technology fan-out/fan-in. |
| `tch-developer-playbook` | Technology leaf implementation for Ktor and KMP/Compose. |
| `grw-cgo-playbook` | Growth strategy, audiences, channels, experiments, metrics, and approval gates. |
| `grw-social-acquisition-playbook` | Listening, research, content pillars, daily calendars, drafts, funnels, UTM and evidence outputs. |
| `tch-quality` | TDD, clean ≥95% coverage, lint/warnings, duplication, dead code, and truthful V2/V3 evidence. |
| `commit` | The single commit skill; use only for commit-message questions or an explicit commit request. |
| `github-operations` | Narrow GitHub CLI inspection and exact user-authorized private-repository, central-Issue, or Project operations through the CTO. |

`work-management` triggers when a request plans, creates, schedules/retargets, reviews, blocks/resumes, closes, cancels, or reopens operational work. Its canonical reference is [`.opencode/skills/work-management/references/work-management.md`](../.opencode/skills/work-management/references/work-management.md); role and project skills link to it rather than copying the full workflow.

The commit and GitHub operations skills never grant authorization. `github-operations` is non-triggering for general Git/GitHub work. Its triggers are an explicit supported read-only inspection or exact current user authorization for one narrow repository, central-Issue comment/lifecycle/close/reopen, or Project/Target Date command. Authenticated inspection and mutation remain behind CTO `ask`; every mutation also requires a reviewed command-specific preview, user confirmation, one-command execution, and a postcondition receipt. Generic API/GraphQL, GitHub MCP, destructive/project-wide commands, token exposure, bulk mutation, and unlisted commands remain denied, as do all GitHub commands for both leaves.

## Agent Mapping

- `org-ceo` loads `org-ceo-playbook` and applicable approved project skills.
- `tch-cto` loads `tch-cto-playbook` and applicable approved project skills.
- `tch-developer` loads `tch-developer-playbook`, `tch-quality` for executable work, and applicable project skills.
- `grw-cgo` loads `grw-cgo-playbook` and applicable approved project skills.
- `grw-social-acquisition` loads `grw-social-acquisition-playbook` and applicable approved project skills.

Agents load skills on demand; an agent prompt remains thin. Project skills may specialize but cannot weaken global policy, permissions, security, TDD, or quality gates.

All roles load `work-management` when its operational triggers apply. Leaders own planning, approvals, routing, and fan-in within their role; leaves use the workflow only to return evidence and never to mutate external state or approve/perform closure.

For an explicit GitHub CLI inspection or exact repository/central-Issue/Project operation, the CTO additionally loads `github-operations`. The CEO and CGO route exact authorized operations to the CTO rather than loading an execution surface; leaves never execute it. Commands run one at a time only after exact authorization, preview, confirmation, and runtime `ask`, with a postcondition receipt after mutation. Target Date requires the approved Issue comment before the separate Project DATE edit; no date or state changes automatically.

## Candidate Classification and Generation

`.opencode/scripts/skill-candidate.mjs` accepts structured, secret-free evidence for the same normalized pattern from at least three independent work items and corresponding sources. It classifies repetition before writing:

| Classification | Disposition |
|---|---|
| policy | Update canonical company policy. |
| playbook | Update the owning role playbook. |
| reference | Update canonical reference material. |
| script/CI | Implement tested automation. |
| temporary instruction | Keep it bounded to the work item. |
| contextual skill | May generate a quarantined proposal. |

Only contextual skill evidence is eligible. The canonical candidate folder is `projects/{project}/.opencode/skill-candidates/{project-code}-{capability}/`; generation writes only `candidate.json` and `PROPOSAL.md`, records pending owner/scope/trigger/example/validation/permissions/security/PR/CI review metadata, and rejects secret-bearing input. Dry runs write nothing. Path escape, symlink traversal, forged active paths, and existing active entrypoints fail closed.

Example dry run:

```sh
node .opencode/scripts/skill-candidate.mjs --input /temporary/path/evidence.json --workspace /temporary/workspace --dry-run
```

## Manual Promotion Lifecycle

1. Keep the generated proposal quarantined and non-discoverable.
2. Review owner, bounded scope, triggers, non-triggers, examples, validation, requested/forbidden permissions, and secret/security boundaries.
3. Confirm the proposal is contextual project knowledge, does not duplicate another durable destination, and cannot weaken global policy or permissions.
4. Author a valid active entrypoint under `projects/{project}/.opencode/skills/{project-code}-{capability}/SKILL.md`.
5. Obtain a reviewed PR and passing required CI.
6. Only after merge/restart does the explicitly registered stable path make the skill discoverable.

Promotion is never automatic and candidate generation performs none of these steps. See `projects/arzov/.opencode/skill-candidates/README.md` for the Arzov quarantine contract.

## Discovery Validation

After changing active skill/frontmatter or registered paths, restart OpenCode and run `opencode debug skill` from the workspace root. Verify expected global/project names and folder alignment, and verify no path under `.opencode/skill-candidates/` appears. Discovery proves loading only; it does not approve or promote a skill.
