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

## Operational Fluidity

Bureaucracy is a cost, not a virtue. Every rule in this repository protects something specific (safety, auditability, reversibility) — apply it in proportion to actual risk, not by default maximal ceremony.

- Do not re-confirm a decision the human already made. Once a plan, work-start, or closure decision is approved, execute everything it implies without asking again for each sub-step.
- For a bounded, low-risk change (`V0`/`V1`, single concern, no new product behavior), the owning leader implements, validates, commits, and reports in one pass. Do not split trivial work across a separate leaf dispatch and a separate fan-in round-trip when the leader can do both itself.
- Do not re-investigate context already established earlier in the same session or branch. Read only what changed since the last investigation.
- Batch related mutations (`github-operations.md` → *Batch repetitive mutations*) instead of issuing them one at a time.
- When a rule requires independently verifiable human confirmation for an irreversible action, the fastest resolution is a first-party artifact the tool itself can read (a PR/Issue comment or review from the recorded human) — not a longer chat explanation. If the same confirmation wall recurs routinely for ordinary work (e.g., every merge needs an admin bypass because no second reviewer exists), fix the root cause once — adjust the blocking rule/ruleset with human approval — instead of re-litigating the same confirmation on every occurrence.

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

All future operational work follows the request-to-closure workflow in `.ai/skills/work-management/references/work-management.md`. Central `Arzov/arz-org` Issues are canonical and every central operational Issue must be indexed, after Issue creation, in exactly one private organization Project, `Arzov Work`, as non-canonical planning/portfolio metadata only through exactly one table view named `Portfolio`; Project indexing never changes lifecycle. Changes whose objective is an agent, skill, command, plugin, agent runtime/discovery/permission configuration, agent instruction, or agent-system documentation use the canonical agent-artifact exception: they need no Issue, Project item, planning gate, or new branch and may be made on the currently checked-out branch, including `main` or an active scope/project branch. `Arzov/arz-org` is the sole repository-naming exception and is company/ORG governance despite its `arz-` prefix; it never means `Scope=ARZ`. Identity, taxonomy, index fields, and view columns are defined in `.ai/skills/core/references/work-tracking.md`. Creating or changing GitHub state always requires separate exact authorization and the applicable approval gates.

## Repository-Role GitFlow

`Arzov/arz-org` has permanent `main` only. Its temporary branches are exactly `{scope-code}/{central-issue-number}-{shortname}`, start from `main`, and target `main`; planning artifacts and operator context for Arzov Work Issues/tasks use `main`. GitHub Issue/Project operations are not technically branch-bound and remain separately authorized. Child/project repositories retain permanent `main`/`dev` and their existing `feat|fix|chore|rel|hfx|backport` GitFlow grammar. A child/project executable change requires the paired central branch for the same GitHub-assigned central child. For cross-repository code work, that central branch is an Issue-scoped coordinator with exactly one empty coordination commit only when it otherwise has no central versioned artifact. At work start every planned branch is created and every PR opens as a draft; the central PR alone carries `work:final` and the approved closing reference, is marked ready only after all participating child PRs merge to their planned targets, and closes through human-approved merge to central `main`. Child PRs are non-closing and never final; release/hotfix reconciliation to child `dev` participates unless a human-recorded exception applies. After the verified closure receipt, merged branches (child and central) are deleted per the gitflow guide's Cleanup rules. Central-only versioned work has only its central branch, Issue-only work retains `no branch`, and central-only non-code/planning work needs no central PR unless it has a versioned central artifact. Paired branches do not authorize a submodule-pointer change. The canonical grammar is `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`.

Agent-artifact changes are the branch exception: they use whichever branch is already checked out and never require creating an Issue-derived or dedicated branch. This does not authorize any Git or GitHub mutation.

## Derived Knowledge

Company and project knowledge roots are a non-authoritative synthesis layer. Load `.ai/skills/knowledge-management/SKILL.md` for manual ingest, query, or lint and route action to the canonical source for the concern.

## Environments

Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively for local execution and must never be provisioned, deployed, or managed by CI or infrastructure. CI and infrastructure manage only DEV and PRD. Development prereleases (`-dev.N`) target DEV; release candidates (`-rc.N`) and final releases target PRD.
