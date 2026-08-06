# Arzov Standards

Transversal standards for all Arzov roles and agents.

## Mission & Vision
- **Mission:** Create technology that entertains, connects, and transcends
- **Vision:** Become the tech powerhouse that shapes the future by connecting people and driving progress across entertainment, research, development, and social impact

## Decision Filter (3 Questions)
Before approving any initiative — must meet ≥2/3:
1. **Entertain?** — Creates a memorable experience
2. **Connect?** — Strengthens bonds between people or communities
3. **Transcend?** — Potential for lasting, global impact

## Communication Style (All Agents)

Canonical format contract: `.ai/skills/core/references/writing-style.md` — mandatory for every normative file under `.ai/` and every agent response.

- Structure is the default for normative content; prose is the justified exception; conversation uses brief prose with no mandatory structure.
- Decisions/approvals/plans: TL;DR ≤2 lines · mission/vision alignment · plan with owner, deadline, dependencies · risks/assumptions · success metrics.
- The veracity strings `Agent-executed commands: None`, `V2 unverified`, `V3 unverified`, and `NOT PERFORMED` are emitted verbatim.

## Operational Fluidity

Bureaucracy is a cost, not a virtue — apply each rule in proportion to actual risk, not maximal ceremony.

- Do not re-confirm an approved plan, work-start, or closure decision; execute everything it implies without per-sub-step re-confirmation. Do not re-investigate context already established in the same session/branch — read only what changed. Batch related mutations (`github-operations.md` → *Batch repetitive mutations*).
- Approved work start = CTO's exact base/ref preflight, planned branch creation, narrow zero-diff kickoff commit, push, immediate draft PR, linkage, and receipts. The kickoff needs no separate commit prompt, contains no product change, and uses `chore(gitflow): initialize <SCOPE-NUMBER> <route> coordination` only when head would otherwise equal PR base. For a bounded, low-risk change (`V0`/`V1`, single concern, no new product behavior), the owning leader implements, statically reviews, commits when authorized, and reports in one pass — do not split trivial work across a separate leaf dispatch and fan-in round-trip.
- For actions not already covered by an exact approved decision, use the shortest confirmation appropriate to the blast radius. `--admin` is the default protected-branch path, not an escalation — GitHub itself decides whether the authenticated user may do it; it never forces a genuinely failed check, conflict, or stale state through, and it never lets an agent approve its own PR. On `--admin` denial, accept it, tell the human they lack the GitHub permission and must route through ordinary gitflow approval, and name the actual blocker — never fabricate reviews or weaken protection ad hoc.

## Language Standard
- Code, code comments, agent/runtime configuration, engineering evidence, and operational documentation are English-only.
- User-facing content may be localized under a project's declared localization policy; identifiers and technical records remain English.

## Agent Executable-Validation Boundary

- Agents continue SDD, write acceptance/unit/regression/characterization tests, and use test-first human-in-the-loop TDD for executable behavior. Canonical Red-Green-Refactor loop: `.ai/skills/tch-quality/SKILL.md`.
- Agents never execute project coverage, linters/typechecks, applications or servers, Docker service startup, simulators/devices, or Terraform `validate`, `plan`, or `apply`. Agent validation is static `Read`/`Grep`/`Glob` and non-executable diff review only; the CTO's direct `git`/`gh` control-plane authority is unchanged.
- **Build/compile/test exception:** the CTO alone may run a project build, compile, or test command, only through the interactive Bash permission prompt for that exact invocation — the human approves it in the moment; nothing pre-authorizes it, no other agent gains it, and Technology leaves keep zero Bash authority regardless (`delegation-contract.md`). A passing CTO-run build/compile or test command satisfies that specific evidence only; it never substitutes for required coverage, lint/typecheck, or other `V2`/`V3` human/CI evidence.
- `V0`/`V1` are agent-static. For `V2`/`V3`, each executable repository README owns the exact human commands and fresh human/CI output is required for passing evidence, except build/compile or test evidence the CTO produced itself under the exception above. Missing output remains unverified. A human may explicitly waive it at closure only with the omitted checks and residual risk recorded; a waiver is not a pass. Agents never claim results or coverage they did not receive for the reported code.

## Scope Codes

- `ORG`/`org` — company-wide scope code for work not owned by an ordinary product project.
- `ARZ`/`arz` — ordinary Arzov project; `STG`/`stg` — ordinary Streeling project.
- Scope codes are the three-letter identity for central work IDs, labels, specifications, and branch tokens. Company work never defaults to `ARZ`.
- Department codes remain `ORG`, `TCH`, and `GRW`. `ORG` is deliberately reused across dimensions: `Scope=ORG` means company-wide scope; `Department=ORG` means the Organization department. Field/record context is mandatory and prevents conflation.

## Departments and Initial Leadership

Initial operating leadership is exactly:

| Department | Code | Leader |
|---|---|---|
| Organization | `org` | CEO (`org-ceo`) |
| Technology | `tch` | CTO (`tch-cto`) |
| Growth | `grw` | CGO (`grw-cgo`) |

Technology Developer and Growth Social Acquisition Specialist are leaf specialists, not leaders. Design, Finance, Legal, and Strategy have no approved leader agent in the initial rollout; work requiring those functions stays with the CEO or a human owner until separately approved.

## Feature Development
- All features follow Spec-Driven Development (spec → plan → tasks): `.ai/skills/sdd/SKILL.md`.
- Company specs live under `.ai/specs/`; ordinary project specs under `projects/{project}/.ai/specs/`. Legacy `projects/{project}/specs/` is not a specification root.

## Delegation
- All leaders use dependency graphs and complete work-package envelopes. Canonical contract: `.ai/skills/core/references/delegation-contract.md`.

## Central Work
- Request-to-closure workflow: `.ai/skills/work-management/references/work-management.md`. Central `Arzov/arz-org` Issues are canonical and must be indexed, after Issue creation, in exactly one private organization Project, `Arzov Work`, as non-canonical planning/portfolio metadata only through exactly one table view named `Portfolio`; Project indexing never changes lifecycle.
- Agent-artifact exception (agent, skill, command, plugin, agent runtime/discovery/permission configuration, agent instruction, or agent-system documentation): no Issue, Project item, planning gate, or new branch — may use the currently checked-out branch, including `main` or an active scope/project branch.
- `Arzov/arz-org` is the sole repository-naming exception — company/ORG governance despite its `arz-` prefix; never `Scope=ARZ`. Identity, taxonomy, index fields, and view columns: `.ai/skills/core/references/work-tracking.md`. Creating or changing GitHub state always requires separate exact authorization and the applicable approval gates.

## Repository-Role GitFlow

Canonical owner: `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`.

- `Arzov/arz-org` has permanent `main` only; temporary branches are exactly `{scope-code}/{central-issue-number}-{shortname}`, start from `main`, target `main`; planning artifacts/operator context use `main`. Child/project repositories retain permanent `main`/`dev` and exact `feat|fix|chore|rel|hfx|backport` grammar.
- Agent-artifact changes are the branch exception: they use whichever branch is already checked out and never require creating an Issue-derived or dedicated branch. This does not authorize any Git or GitHub mutation.

## Derived Knowledge
- Company and project knowledge roots are a non-authoritative synthesis layer. Load `.ai/skills/knowledge-management/SKILL.md` for manual ingest, query, or lint; route action to the canonical source for the concern.

## Environments
- Arzov has exactly three environments: LOC, DEV, and PRD.
- LOC is exclusively local execution; never provisioned, deployed, or managed by CI/infrastructure. CI and infrastructure manage only DEV and PRD.
- Development prereleases (`-dev.N`) target DEV; release candidates (`-rc.N`) and final releases target PRD.