---
name: arz-operations
description: "Arzov operations context for central Issues, the portfolio Project, future GitFlow Actions, and project skills. Use ONLY when work targets Arzov/arz-workspace operations policy or projects/arzov agent artifacts."
---

# Arzov Operations

This active project skill specializes company policy for the `arz` project. Global policy always wins: this skill cannot broaden permissions or weaken security, delegation, human approval, TDD for executable behavior, clean coverage, or quality gates.

## Stable Context

- Repository: `Arzov/arz-workspace`; project code: `arz`.
- Initial leaders are `org-ceo`, `tch-cto`, and `grw-cgo`; leaves are `tch-developer` and `grw-social-acquisition`.
- Global agent/runtime policy lives under root `.opencode/`; this skill provides project context only.
- Credentials, environment values, signing material, release artifacts, `.git`, and submodule pointers remain protected.

## Central Work Policy

- The complete global workflow is [work management](../../../../../.opencode/skills/work-management/references/work-management.md). Apply it to Arzov operations; do not duplicate or weaken it here.
- Future operational work is tracked in central `Arzov/arz-workspace` Issues. Issues are canonical for body, lifecycle state, assignment and ownership, hierarchy, dependencies, acceptance criteria, approvals, blockers, and evidence.
- An initiative may have only one level of executable child Issues. State, ownership, and progress belong in those Issues rather than duplicated spec checklists.
- Visible work IDs use uppercase `ARZ-{central-issue-number}`; branch IDs use lowercase `arz-{central-issue-number}`.
- Executing-repository PRs reference the central child Issue. Only the final completing PR may use a closing keyword.
- Exactly one private organization Project is approved as non-canonical planning/portfolio metadata: owner `Arzov`, title `Arzov Work`, and items only from central Issues. Its native `Status` uses intended UI order `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, `Cancelled`; it also uses single-select `Project` (`ARZ`, `STG`), `Department` (`ORG`, `TCH`, `GRW`), and `Priority` (`P0`, `P1`, `P2`, `P3`), plus one DATE `Target Date`.
- `Arzov Work` has exactly one table view named `Portfolio`, with visible columns exactly `Title`, `Assignees`, `Status`, `Project`, `Department`, `Priority`, and `Target Date`, and no required saved grouping, sort, or filter. `Project` and `Department` may be grouped or filtered on demand, and `assignee:@me` may be used temporarily, only when the operator resets or discards the change without creating another saved view. The former `By Project`, `By Department`, and `My Work` saved views are superseded and are not active requirements.
- The Project never replaces Issues or duplicates Issue bodies, acceptance criteria, or lifecycle history. Conflicts resolve to the Issue.
- For Arzov work, `Target Date` is the intended acceptance-verification/Issue-closure date. Initial scheduling and every retarget require human approval and an Issue timeline comment before the Project value changes; no state/date automation is authorized.
- `state:todo` means captured work with planning incomplete; `state:ready` means the planning gate passed. `state:done` and `state:cancelled` are terminal. Non-code close requires human acceptance; code closes through the human-approved final merge/approved close reference or an authorized repair after merge verification; cancellation closes as not planned with rationale; human-approved reopen returns to Todo for full reassessment.
- Routine Growth plans use one artifact or table in the central Issue body, comments, or attachments and no branch; one calendar holds all post rows. When durability beyond the Issue is required, use one versioned Markdown or CSV file in an approved project repository. A repository is justified only for a durable, reusable, reviewable, or machine-validated artifact and normally uses `chore` from `dev` to `dev`; planning acceptance never authorizes publication, spend, outreach, or scaling.
- Issue taxonomy, forms, labels, and automation remain intended policy whose presence must not be inferred. Project configuration must be established through current receipts or clearly attributed human evidence rather than inferred from this contract. Exact authorized operations route to the CTO under the global `github-operations` skill, but this project skill grants no mutation authority.

## Future GitFlow Policy

Future repository Actions may implement the canonical Technology GitFlow contract; this skill does not claim those Actions or rulesets are installed. Permanent branches are `main` and `dev`; approved temporary prefixes are `feat`, `fix`, `chore`, `rel`, `hfx`, and `backport`. Start operations create branches only, reconciliation is idempotent and opens at most one backport PR, cleanup protects permanent branches, and release-process automation remains separate from deployment.

Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively for local execution and is never provisioned, deployed, or managed by CI/infrastructure. CI/infrastructure manages only DEV and PRD: development prereleases target DEV; release candidates and final releases target PRD.

## Project-Skill Lifecycle

- Active project skills use `projects/arzov/.opencode/skills/arz-{capability}/SKILL.md` and only the `arz-` prefix.
- Repeated-work proposals stay under `projects/arzov/.opencode/skill-candidates/arz-{capability}/`, contain no `SKILL.md`, and remain outside discovery.
- Promotion is manual and requires owner, scope, trigger/non-trigger, example, validation, permissions/security, PR, and CI review. It is never performed by candidate generation.

## Boundaries

- Use this skill for Arzov operational decisions and agent-layer artifacts; do not use it as authority for unrelated projects or product behavior.
- Treat central Issues, the portfolio Project, and GitFlow Actions/rulesets as policy-only future operations. Only the CTO may execute the narrow global `github-operations` procedure; the CEO and CGO route exact authorized operations, and both leaves remain evidence-only and denied from external mutation.
- Every Project mutation requires exact authorization, a command-specific preview, confirmation, and runtime `ask`. Generic API/GraphQL, GitHub MCP, deletion/destructive/project-wide commands, token exposure, bulk mutation, and unlisted GitHub commands remain forbidden.
- Never infer authorization to mutate Git/GitHub state, external systems, protected repositories, credentials, or generated/release artifacts.
