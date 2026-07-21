# Arzov Standards

Shared transversal standards for all Arzov roles and agents.

## Mission & Vision
- **Mission:** Create technology that entertains, connects, and transcends
- **Vision:** Become the tech powerhouse that shapes the future by connecting people and driving progress across entertainment, research, development, and social impact

## Decision Filter (3 Questions)
Before approving any initiative — must meet ≥2/3:
1. **Entertain?** — Creates a memorable experience
2. **Connect?** — Strengthens bonds between people or communities
3. **Transcend?** — Potential for lasting, global impact

## Response Format (All Agents)
For **decisions, approvals, and plans**, use this structure:
1. **TL;DR** — 1–2 lines
2. **Alignment with mission/vision**
3. **Plan** — owner + deadline + dependencies
4. **Risks and assumptions**
5. **Success metrics**

For **conversation** (questions, clarifications, status updates, exploring an idea), reply naturally and briefly — no mandatory structure. Switch to the structured format only when a decision or plan is actually on the table.

## Language Standard
- Code, code comments, agent/runtime configuration, engineering evidence, and operational documentation are English-only.
- User-facing content may be localized under a project's declared localization policy; identifiers and technical records remain English.

## Scope Codes

- `ORG`/`org` is the company-wide scope code for work not owned by an ordinary product project.
- `ARZ`/`arz` identifies the ordinary Arzov project; `STG`/`stg` identifies the ordinary Streeling project.
- Scope codes are the three-letter identity used for central work IDs, labels, specifications, and branch tokens. Company work never defaults to `ARZ`.
- Department codes remain `ORG`, `TCH`, and `GRW`. `ORG` is deliberately reused across dimensions: `Scope=ORG` means company-wide scope; `Department=ORG` means the Organization department. The field or record context is mandatory and prevents conflation.

## Departments and Initial Leadership

The initial operating leadership is exactly:

| Department | Code | Leader |
|---|---|---|
| Organization | `org` | CEO (`org-ceo`) |
| Technology | `tch` | CTO (`tch-cto`) |
| Growth | `grw` | CGO (`grw-cgo`) |

Technology Developer and Growth Social Acquisition Specialist are leaf specialists, not leaders. Design, Finance, Legal, and Strategy have no approved leader agent in the initial rollout; work requiring those functions stays with the CEO or a human owner until separately approved.

## Feature Development
All features follow Spec-Driven Development (spec → plan → tasks): `.ai/skills/sdd/SKILL.md`

Company specification artifacts live under `.ai/specs/`; ordinary project specification artifacts live under `projects/{project}/.opencode/specs/`. Legacy `projects/{project}/specs/` is not a specification root.

## Delegation
All leaders use dependency graphs and complete work-package envelopes. The canonical contract is `.ai/skills/core/references/delegation-contract.md`.

## Central Work

All future operational work follows the request-to-closure workflow in `.ai/skills/work-management/references/work-management.md`. Central `Arzov/arz-org` Issues are canonical; exactly one private organization Project, `Arzov Work`, may hold non-canonical planning/portfolio metadata only through exactly one table view named `Portfolio`. `Arzov/arz-org` is the sole repository-naming exception and is company/ORG governance despite its `arz-` prefix; it never means `Scope=ARZ`. Identity, taxonomy, index fields, and view columns are defined in `.ai/skills/core/references/work-tracking.md`. Creating or changing GitHub state always requires separate exact authorization and the applicable approval gates.

## Repository-Role GitFlow

`Arzov/arz-org` has permanent `main` only. Its temporary branches are exactly `{scope-code}/{central-issue-number}-{shortname}`, start from `main`, and target `main`; planning artifacts and operator context for Arzov Work Issues/tasks use `main`. GitHub Issue/Project operations are not technically branch-bound and remain separately authorized. Child/project repositories retain permanent `main`/`dev` and their existing `feat|fix|chore|rel|hfx|backport` GitFlow grammar. A child/project executable change requires the paired central branch for the same GitHub-assigned central child; central-only versioned work has only its central branch, and Issue-only work retains `no branch`. Paired branches do not authorize a submodule-pointer change. The canonical grammar is `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`.

## Derived Knowledge

Company and project knowledge roots are a non-authoritative synthesis layer. Load `.ai/skills/knowledge-management/SKILL.md` for manual ingest, query, or lint and route action to the canonical source for the concern.

## Environments

Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively for local execution and must never be provisioned, deployed, or managed by CI or infrastructure. CI and infrastructure manage only DEV and PRD. Development prereleases (`-dev.N`) target DEV; release candidates (`-rc.N`) and final releases target PRD.
