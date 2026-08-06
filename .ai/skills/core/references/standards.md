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

## Communication Style (All Agents)

The canonical format contract is `.ai/skills/core/references/writing-style.md`. It is mandatory for every normative file under `.ai/` and for every agent response.

- Decisions, approvals, and plans use: TL;DR ≤2 lines, alignment with mission/vision, plan with owner and deadline and dependencies, risks and assumptions, success metrics.
- Conversation (questions, clarifications, status updates, exploring an idea) uses brief prose with no mandatory structure.
- Structure is the default for normative content; prose is the exception that must be justified.
- The veracity strings `Agent-executed commands: None`, `V2 unverified`, `V3 unverified`, and `NOT PERFORMED` are emitted verbatim.

## Operational Fluidity

Bureaucracy is a cost, not a virtue. Every rule in this repository protects something specific (safety, auditability, reversibility) — apply it in proportion to actual risk, not by default maximal ceremony.

- Do not re-confirm a decision the human already made. Once a plan, work-start, or closure decision is approved, execute everything it implies without asking again for each sub-step.
- Approved work start includes the CTO's exact base/ref preflight, planned branch creation, narrow zero-diff kickoff commit, push, immediate draft PR, linkage, and receipts. The kickoff needs no separate commit prompt, contains no product change, and uses `chore(gitflow): initialize <SCOPE-NUMBER> <route> coordination` only when head would otherwise equal PR base.
- For a bounded, low-risk change (`V0`/`V1`, single concern, no new product behavior), the owning leader implements, statically reviews, commits when authorized, and reports in one pass. Do not split trivial work across a separate leaf dispatch and a separate fan-in round-trip when the leader can do both itself.
- Do not re-investigate context already established earlier in the same session or branch. Read only what changed since the last investigation.
- Batch related mutations (`github-operations.md` → *Batch repetitive mutations*) instead of issuing them one at a time.
- For irreversible actions that are not already covered by an exact approved decision, use the shortest explicit confirmation appropriate to the blast radius. Completed-code closure is already exact: the human's explicit request to close authorizes every corresponding dependency-ordered `gh pr merge --admin` attempt without a second comment, review, or confirmation. `--admin` is the default protected-branch path, not an escalation, because GitHub itself decides whether the authenticated user may do it. This authorization does not let an agent approve its own PR, and it never forces a genuinely failed check, conflict, or stale state through. If an admin attempt is denied, accept it, tell the human they lack the GitHub permission and must route the work through ordinary gitflow approval, and name the actual blocker instead of fabricating reviews or weakening protection ad hoc.

## Language Standard
- Code, code comments, agent/runtime configuration, engineering evidence, and operational documentation are English-only.
- User-facing content may be localized under a project's declared localization policy; identifiers and technical records remain English.

## Agent Executable-Validation Boundary

Agents continue SDD, write acceptance/unit/regression/characterization tests, and use test-first human-in-the-loop TDD for executable behavior. Agents never execute project coverage, linters/typechecks, applications or servers, Docker service startup, simulators/devices, or Terraform `validate`, `plan`, or `apply`. Agent validation is static `Read`/`Grep`/`Glob` and available non-executable diff review only; the CTO's direct `git`/`gh` control-plane authority is unchanged.

**Build/compile/test exception:** the CTO alone may run a project build, compile, or test command directly, and only through the interactive Bash permission prompt for that exact invocation — the human approves it in the moment; nothing pre-authorizes it, no other agent gains it, and Technology leaves keep zero Bash authority regardless (`delegation-contract.md`). A passing CTO-run build/compile or test command satisfies that specific build/compile or test evidence only; it never substitutes for required coverage, lint/typecheck, or other `V2`/`V3` human/CI evidence.

`V0`/`V1` are agent-static. For `V2`/`V3`, each executable repository README owns the exact human commands and fresh human/CI output is required for passing evidence, except build/compile or test evidence the CTO produced itself under the exception above. Missing output remains unverified. A human may explicitly waive it at closure only with the omitted checks and residual risk recorded; a waiver is not a pass. Agents never claim results or coverage they did not receive for the reported code.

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

Company specification artifacts live under `.ai/specs/`; ordinary project specification artifacts live under `projects/{project}/.ai/specs/`. Legacy `projects/{project}/specs/` is not a specification root.

## Delegation
All leaders use dependency graphs and complete work-package envelopes. The canonical contract is `.ai/skills/core/references/delegation-contract.md`.

## Central Work

All future operational work follows the request-to-closure workflow in `.ai/skills/work-management/references/work-management.md`. Central `Arzov/arz-org` Issues are canonical and every central operational Issue must be indexed, after Issue creation, in exactly one private organization Project, `Arzov Work`, as non-canonical planning/portfolio metadata only through exactly one table view named `Portfolio`; Project indexing never changes lifecycle. Changes whose objective is an agent, skill, command, plugin, agent runtime/discovery/permission configuration, agent instruction, or agent-system documentation use the canonical agent-artifact exception: they need no Issue, Project item, planning gate, or new branch and may be made on the currently checked-out branch, including `main` or an active scope/project branch. `Arzov/arz-org` is the sole repository-naming exception and is company/ORG governance despite its `arz-` prefix; it never means `Scope=ARZ`. Identity, taxonomy, index fields, and view columns are defined in `.ai/skills/core/references/work-tracking.md`. Creating or changing GitHub state always requires separate exact authorization and the applicable approval gates.

## Repository-Role GitFlow

`Arzov/arz-org` has permanent `main` only. Its temporary branches are exactly `{scope-code}/{central-issue-number}-{shortname}`, start from `main`, and target `main`; planning artifacts and operator context for Arzov Work Issues/tasks use `main`. Child/project repositories retain permanent `main`/`dev` and exact `feat|fix|chore|rel|hfx|backport` grammar. A child/project executable change requires the paired central branch for the same GitHub-assigned child. At approved work start the CTO verifies exact local/remote/GitHub bases and existing refs, creates each route from its verified SHA, adds the narrow kickoff only for zero-diff head/base, pushes, and opens immediate draft PRs with receipts. Child PRs are non-closing; the central PR alone carries `work:final` and the approved close reference. Release/hotfix reconciliation is a CTO-created deterministic draft from the resulting merged-`main` SHA to `dev`, ready/merged before central final unless a human-recorded exception applies. Completed-code closure merges with `--admin` by default, keeps central last, and retains all merged temporary branches until the verified final Issue/Project closure receipt; only then does cleanup delete them. Cancellation merges nothing and preserves/deletes each unmerged temporary branch exactly as the human recorded. Central-only versioned work has only its central branch, Issue-only work retains `no branch`, and paired branches do not authorize a submodule-pointer change. The canonical runbook is `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`.

Only the CTO operates the Git/GitHub control plane. The CEO orchestrates, and leaves implement and submit evidence. `Arzov/arz-org` runs no release-process automation; the canonical runbook is the whole control plane.

The Arzov organization `default_repository_branch` is `main` for repositories created in the future; every repository creation still verifies its own initialized `defaultBranchRef`. Organization-level rulesets and this default are inspected or changed only by the CTO through the capability-checked, receipt-verified `gh api` procedures in `github-operations`; ruleset replacement must never create an unprotected window.

Agent-artifact changes are the branch exception: they use whichever branch is already checked out and never require creating an Issue-derived or dedicated branch. This does not authorize any Git or GitHub mutation.

## Derived Knowledge

Company and project knowledge roots are a non-authoritative synthesis layer. Load `.ai/skills/knowledge-management/SKILL.md` for manual ingest, query, or lint and route action to the canonical source for the concern.

## Environments

Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively for local execution and must never be provisioned, deployed, or managed by CI or infrastructure. CI and infrastructure manage only DEV and PRD. Development prereleases (`-dev.N`) target DEV; release candidates (`-rc.N`) and final releases target PRD.
