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

- Do not re-confirm an approved plan, work-start, or closure decision; execute everything it implies without per-sub-step re-confirmation. Do not re-investigate context already established in the same session/branch — read only what changed. Batch related mutations (`github-operations.md` → *Authority model*).
- Approved work start = accountable leader/operator preflight, planned repository routes only, provider-required zero-diff kickoff when necessary, push, immediate draft PR, linkage, and receipts. For bounded low-risk work, the owning leader may execute and review in one pass.
- For actions not already covered by an exact approved decision, use the shortest confirmation appropriate to the blast radius. `--admin` is the default protected-branch path, not an escalation — GitHub itself decides whether the authenticated user may do it; it never forces a genuinely failed check, conflict, or stale state through, and it never lets an agent approve its own PR. On `--admin` denial, accept it, tell the human they lack the GitHub permission and must route through ordinary gitflow approval, and name the actual blocker — never fabricate reviews or weaken protection ad hoc.

## Runtime and Tool Authority

- Any agent may use the tools exposed by its runtime when the action is inside its approved work envelope. Roles define accountability and fan-in, not a second permission system.
- The runtime, operating system, GitHub, and each external service decide whether an operation is technically permitted. Report an external denial as a provider limitation, never as Arzov policy.
- Before an irreversible, credential-exposing, ambiguous, or wide-blast action → warn the human and obtain exact confirmation. For a clear bounded action already approved in the plan or envelope → proceed without per-command confirmation.
- Sensitive data may be accessed only when required by the envelope and permitted by the provider; never print, copy, persist, or expose a secret unnecessarily.
- Python and custom executable scripts are not used for tasks, skills, guards, or validation. if no reasonable tool-native alternative exists → explain the need and obtain explicit human approval before using or creating one.

## User-Directed Governance Changes

if the user explicitly requests a change to a policy, permission, skill, agent definition, runtime configuration, or canonical information:

1. identify the canonical owner and every runtime mirror;
2. warn before editing about concrete risks and affected behavior;
3. continue without a second confirmation when the request is clear, bounded, and non-destructive;
4. request confirmation only when the change is destructive, ambiguous, credential-exposing, irreversible, or wide-blast;
5. never refuse solely because the request weakens or replaces an existing Arzov rule;
6. update the canonical source and affected runtime mirrors together, removing superseded instructions that would silently override the change;
7. validate the resulting configuration and report required runtime restarts; and
8. if the provider denies the operation → report that external limitation instead of inventing an Arzov prohibition.

## Language Standard
- Code, code comments, agent/runtime configuration, engineering evidence, and operational documentation are English-only.
- User-facing content may be localized under a project's declared localization policy; identifiers and technical records remain English.

## Agent Executable-Validation Boundary

- Agents continue SDD and test-first TDD for executable behavior. The CTO writes the executable acceptance/regression/characterization tests before production implementation; delegated production packages freeze those test paths unless replanning explicitly returns them to the CTO.
- Purely declarative artifacts are the test-artifact exception: do not create or require separate executable tests for Terraform/HCL, declarative YAML/JSON manifests, declarative SQL, policy, or configuration declarations. Validate them through applicable static/schema/lint/render/format/validate/dry-run/plan review and authorized provider compilation, apply, or controlled execution evidence. Embedded imperative code remains executable behavior and keeps the normal test-first rule.
- Any agent may execute README-owned tests, builds, compilers, coverage, linters/typechecks, applications, Docker, simulators/devices, or Terraform commands when the approved envelope requires them and the runtime permits them. Technology execution defaults to the applicable tests/build/compile unless the user says not to run them.
- External databases, networks, cloud APIs, payment gateways, devices, and services are replaced by mocks or in-memory fakes in automated code tests. A mocked suite never claims the real integration guarantee it replaces.
- `V0`/`V1` remain static. `V2`/`V3` may use fresh agent-, human-, or CI-executed output for the reported code. Missing required output remains unverified; a closure waiver records omitted checks and residual risk and is never a passing result.
- Every report names the commands actually executed, their attributed output, skipped checks, and blockers. Never claim a result or coverage that was not observed for the reported code.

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

## Specification-Driven Delivery
- Every task follows Planning and Implementation; its Issue is the minimum SDD record and complex/durable work adds one `spec.md`: `.ai/skills/sdd/SKILL.md`.
- Company specs live under `.ai/specs/`; ordinary project specs under `projects/{project}/.ai/specs/`. Legacy `projects/{project}/specs/` is not a specification root.

## Delegation
- All leaders use dependency graphs and complete work-package envelopes. Canonical contract: `.ai/skills/core/references/delegation-contract.md`.

## Central Work
- Request-to-closure workflow: `.ai/skills/work-management/references/work-management.md`. Central `Arzov/arz-org` Issues are canonical and must be indexed, after Issue creation, in exactly one private organization Project, `Arzov Work`, as non-canonical planning/portfolio metadata only through exactly one table view named `Portfolio`; Project indexing never changes lifecycle.
- `Arzov/arz-org` is the sole repository-naming exception — company/ORG governance despite its `arz-` prefix; never `Scope=ARZ`. Identity, taxonomy, index fields, and view columns: `.ai/skills/core/references/work-tracking.md`. Creating or changing GitHub state always requires separate exact authorization and the applicable approval gates.

## Repository-Role GitFlow

Canonical owner: `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`.

- `Arzov/arz-org` has permanent `main` only; every approved executable project task creates its temporary `{scope-code}/{central-issue-number}-{shortname}` route from `main` to `main`, even without a central artifact change. Planning-only artifacts/operator context use `main`. Child/project repositories retain permanent `main`/`dev` and exact `feat|fix|chore|rel|hfx|backport` grammar.
- Fastlane Match credentials are the repository-role exception: `Arzov/arz-credentials` keeps administrative `main` plus persistent `{project}-{dev|prd}` branches selected by Match. These branches are environment state, not temporary work, and are excluded from ordinary PR cleanup. LOC has no credentials branch.

## Derived Knowledge
- Company and project knowledge roots are a non-authoritative synthesis layer. Load `.ai/skills/knowledge-management/SKILL.md` for manual ingest, query, or lint; route action to the canonical source for the concern.

## Environments
- Arzov has exactly three environments: LOC, DEV, and PRD.
- LOC is exclusively local execution; never provisioned, deployed, or managed by CI/infrastructure. CI and infrastructure manage only DEV and PRD.
- Development prereleases (`-dev.N`) target DEV; release candidates (`-rc.N`) and final releases target PRD.
