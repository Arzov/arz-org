# Arzov Skills

Skills are instruction entrypoints discovered by OpenCode. Active skills and quarantined proposals have different locations and lifecycle gates; a candidate is never an active skill.

## Active Discovery Boundaries

| Class | Location | Discovery |
|---|---|---|
| Global company skills | `.opencode/skills/{name}/SKILL.md` | OpenCode default project discovery |
| Approved project skills | `projects/{project}/.opencode/skills/{scope-code}-{capability}/SKILL.md` | Exact stable skill folder registered only after explicit review and approval |
| Quarantined candidates | `projects/{project}/.opencode/skill-candidates/{scope-code}-{capability}/` | Never registered or discovered; `SKILL.md` is forbidden |

Root runtime discovery does not privilege ARZ, STG, or any other project-skill path. When an approved stable project skill exists, its exact `projects/{project}/.opencode/skills/{scope-code}-{capability}/` folder must be registered explicitly in root `opencode.json`; omitting `skills.paths` while none exists does not prohibit future project skills. Runtime discovery must never register or recursively scan a parent project skill root, project root, submodule, candidate directory, company-spec history, or ordinary `projects/{project}/.opencode/specs/` directory. Specification placement and skill discovery are independent. Stable project skill folders and frontmatter names use exactly one scope-code prefix, such as `arz-{capability}` or `stg-{capability}`, never a company or department prefix.

An active entrypoint is named exactly `SKILL.md` and has valid YAML frontmatter whose lowercase hyphenated `name` matches its folder and whose `description` states what the skill does and when it triggers. A project skill may apply global policy only to genuine project context; it may not restate or own company policy, broaden runtime permissions, or weaken security, human approvals, TDD, or quality gates.

## Global Skills

| Skill | Purpose / trigger |
|---|---|
| `core` | Shared mission, terminology, leadership, language, and delegation references. |
| `sdd` | Spec → plan → tasks lifecycle for features. |
| `work-management` | Canonical request, planning, scheduling, review, closure, cancellation, and reopen workflow for code and non-code work. |
| `knowledge-management` | Manual source-manifest ingest, concern-routed wiki query, and provenance/frontmatter/link/scope/sensitivity lint for derived knowledge roots. |
| `org-ceo-playbook` | CEO strategy, central Issues, department routing, ready-node orchestration, fan-in. |
| `tch-cto-playbook` | Architecture, investigation, GitFlow, engineering plans, adversarial review, Technology fan-out/fan-in. |
| `tch-developer-playbook` | Technology leaf implementation for Ktor and KMP/Compose. |
| `grw-cgo-playbook` | Growth strategy, audiences, channels, experiments, metrics, and approval gates. |
| `grw-social-acquisition-playbook` | Listening, research, content pillars, daily calendars, drafts, funnels, UTM and evidence outputs. |
| `tch-quality` | TDD, clean ≥95% coverage, lint/warnings, duplication, dead code, and truthful V2/V3 evidence. |
| `commit` | The single commit skill; use only for commit-message questions or an explicit commit request. |
| `github-operations` | Narrow GitHub CLI inspection and exact user-authorized private-repository, central-Issue, Project, or canonical-label bootstrap operations through the CTO. |

`work-management` triggers when a request plans, creates, schedules/retargets, reviews, blocks/resumes, closes, cancels, or reopens operational work. Its canonical reference is [`.opencode/skills/work-management/references/work-management.md`](../.opencode/skills/work-management/references/work-management.md); role and project skills link to it rather than copying the full workflow.

The commit and GitHub operations skills never grant authorization. `github-operations` is non-triggering for general Git/GitHub work. Its triggers are an explicit supported read-only inspection or exact current user authorization for one narrow repository, central-Issue comment/lifecycle/close/reopen, Project/Target Date command, or one canonical-label bootstrap command. The bootstrap trigger is CTO-only and is limited to one of the exactly 25 tuples in `.github/issue-taxonomy.json` after a complete OpenCode restart, resolved-runtime validation, and accepted external repository-identity migration evidence. User/admin GitHub privileges are necessary but never sufficient. Authenticated inspection and mutation remain behind CTO `ask`; every mutation also requires a reviewed command-specific preview, unchanged user confirmation, one-command execution, and a postcondition receipt. Existing exact label tuples are no-ops, and mismatches block rather than authorize repair. Generic API/GraphQL, GitHub MCP, destructive/project-wide commands, token exposure, aliases/wrappers, scripts/loops/pipelines/chaining, bulk mutation, and unlisted or changed commands remain denied, as do all GitHub commands for both leaves. See the [controlled operator boundary](operations/github-cli.md#controlled-label-bootstrap).

## Agent Mapping

- `org-ceo` loads `org-ceo-playbook` and applicable approved project skills.
- `tch-cto` loads `tch-cto-playbook` and applicable approved project skills.
- `tch-developer` loads `tch-developer-playbook`, `tch-quality` for executable work, and applicable project skills.
- `grw-cgo` loads `grw-cgo-playbook` and applicable approved project skills.
- `grw-social-acquisition` loads `grw-social-acquisition-playbook` and applicable approved project skills.

Agents load skills on demand; an agent prompt remains thin. Project skills may specialize but cannot weaken global policy, permissions, security, TDD, or quality gates.

All roles load `knowledge-management` when a request explicitly concerns manual knowledge ingest, scoped wiki query, or knowledge lint. Leaves use it only inside a delegated envelope; loading it never makes the wiki authoritative or broadens permissions.

All roles load `work-management` when its operational triggers apply. Leaders own planning, approvals, routing, and fan-in within their role; leaves use the workflow only to return evidence and never to mutate external state or approve/perform closure.

For an explicit GitHub CLI inspection or exact repository/central-Issue/Project operation, or for the explicit canonical-label bootstrap trigger, the CTO additionally loads `github-operations`. The CEO and CGO route exact authorized operations to the CTO rather than loading an execution surface; leaves never execute it. Commands run one at a time only after exact authorization, preview, unchanged confirmation, and runtime `ask`, with a postcondition receipt after mutation. Target Date requires the approved Issue comment before the separate Project DATE edit; no date or state changes automatically. Loading or changing the skill creates no labels or other external state, and label execution remains blocked until the restart, resolved-runtime, and accepted identity-migration prerequisites pass.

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

Only contextual skill evidence is eligible. The canonical candidate folder is `projects/{project}/.opencode/skill-candidates/{scope-code}-{capability}/`; generation writes only `candidate.json` and `PROPOSAL.md`, records pending owner/scope/trigger/example/validation/permissions/security/PR/CI/runtime-discovery review metadata, and rejects secret-bearing input. Dry runs write nothing. Path escape, symlink traversal, forged active paths, and existing active entrypoints fail closed.

Example dry run:

```sh
node .opencode/scripts/skill-candidate.mjs --input /temporary/path/evidence.json --workspace /temporary/workspace --dry-run
```

## Manual Promotion Lifecycle

1. Keep the generated proposal quarantined and non-discoverable.
2. Review owner, bounded scope, triggers, non-triggers, examples, validation, requested/forbidden permissions, and secret/security boundaries.
3. Confirm the proposal is contextual project knowledge, does not duplicate another durable destination, and cannot weaken global policy or permissions.
4. Author a valid active entrypoint under `projects/{project}/.opencode/skills/{scope-code}-{capability}/SKILL.md`.
5. Review and explicitly approve registration of that exact stable skill folder in root `opencode.json`; no parent project skill root or project path is pre-approved or privileged.
6. Obtain a reviewed PR and passing required CI for the skill and discovery change.
7. Only after the approved merge and OpenCode restart may the explicitly registered stable skill folder make the skill discoverable.

Promotion is never automatic and candidate generation performs none of these steps. See [`projects/arzov/.opencode/skill-candidates/README.md`](../projects/arzov/.opencode/skill-candidates/README.md) for the ordinary ARZ project's quarantine contract.

## Discovery Validation

After changing active skill/frontmatter or registered paths, restart OpenCode and run `opencode debug skill` from the workspace root. Verify expected global/project names and folder alignment, and verify no path under `.opencode/skill-candidates/` appears. Discovery proves loading only; it does not approve or promote a skill.
