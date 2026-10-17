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

- First resolve `.ai/skills/work-management/references/work-management.md` → *Tracking Mode — Before Kickoff*. Automatic Issue/Project/numbered-route requirements here and in linked policies apply to tracked tasks; explicit user opt-out takes precedence. Safety, permissions, and evidence remain applicable.
- Do not re-confirm task start, plan, or closure; execute implied bounded steps and read only changed context. Batch mutations (`.ai/skills/github-operations/SKILL.md` → *Authority model*).
- Task-start intent = explicit start/create/execute directive · parallelism assessment · minimal Issue/Project record · isolated central route plus known child routes · kickoff · push · open PR · linkage · receipts; clarification follows inside the routes.
- `planificar`, `plan`, or `planificación` without an explicit start/create/execute directive = conversation only · no Issue, Project item, branch, PR, or worktree.
- Completed-code closure request = ready legacy drafts · dependency-ordered `gh pr merge --admin --match-head-commit` attempts · verified repair-close · cleanup. Attempt every provider-bypassable review/check rule; conflict, stale/wrong SHA/route, or denial blocks. Never preemptively require review, fabricate approval, or weaken protection.

## Runtime and Tool Authority

- Official framework tools, user-controlled connections, candidate discovery, and external artifacts: `.ai/skills/core/references/official-tools.md`; repository preflight: `.ai/skills/core/references/desktop-workspaces.md#common-preflight`.
- Corporate Drive identity, `arzov-dev`/`arzov-prd`, scaffolding authorization, layout, and user-manual secret placement: `.ai/skills/core/references/google-drive.md`. Drive permission never authorizes credential activation or replaces Google Cloud authentication rules.
- The CEO and bounded workers may use runtime-exposed tools inside the approved envelope. The CEO retains accountability and fan-in.
- The runtime, operating system, GitHub, and each external service decide whether an operation is technically permitted. Report an external denial as a provider limitation, never as Arzov policy.
- Before an irreversible, credential-exposing, ambiguous, or wide-blast action → warn the human and obtain exact confirmation. For a clear bounded action already approved in the plan or envelope → proceed without per-command confirmation. Warning and authorization scope protect the user; they do not add an Arzov prohibition when the active user is authorized and the provider permits the requested bounded action.
- Sensitive data may be accessed only when required by the envelope and permitted by the provider; never print, copy, persist, or expose a secret unnecessarily.
- Python and custom executable scripts are not used for tasks, skills, guards, or validation. if no reasonable tool-native alternative exists → explain the need and obtain explicit human approval before using or creating one.

### Google Cloud Operator Authentication

- For Google Cloud investigation, use the active working user's native `gcloud` authentication and the permissions granted to that user. Do not silently switch authentication identities.
- A service account is used only when the user explicitly identifies a bounded test that uses that service account. Never activate, request, print, copy, or persist service-account credentials outside that explicit test.
- If the active user's Google Cloud authentication or requested permission is unavailable, report the provider limitation and the denied operation. Do not ask for credentials or attempt an unapproved identity change.
- DEV is the normal Google Cloud working environment. Read and bounded DEV mutations that the approved envelope permits proceed without an additional environment-specific confirmation, subject to the general safety rules above.
- PRD investigation may use the active user's authorized read permissions. Before any PRD mutation, notify the human of the exact action and obtain exact explicit authorization. Once that authorization is given, execute the bounded action when the provider permits it; do not impose an additional policy block.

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

- Agents continue SDD and test-first TDD for executable behavior. The CEO writes executable acceptance/regression/characterization tests before production implementation; delegated production packages freeze those test paths unless replanning explicitly returns them to the CEO.
- Purely declarative artifacts are the test-artifact exception: do not create or require separate executable tests for Terraform/HCL, declarative YAML/JSON manifests, declarative SQL, policy, or configuration declarations. Validate them through applicable static/schema/lint/render/format/validate/dry-run/plan review and authorized provider compilation, apply, or controlled execution evidence. Embedded imperative code remains executable behavior and keeps the normal test-first rule.
- Any agent may execute README-owned tests, builds, compilers, coverage, linters/typechecks, applications, Docker, simulators/devices, or Terraform commands when the approved envelope requires them and the runtime permits them. Technology execution defaults to the applicable tests/build/compile unless the user says not to run them.
- External databases, networks, cloud APIs, payment gateways, devices, and services are replaced by mocks or in-memory fakes in automated code tests. A mocked suite never claims the real integration guarantee it replaces.
- `V0`/`V1` remain static. `V2`/`V3` may use fresh agent-, human-, or CI-executed output for the reported code. Missing required output remains unverified; a closure waiver records omitted checks and residual risk and is never a passing result.
- Every report names the commands actually executed, their attributed output, skipped checks, and blockers. Never claim a result or coverage that was not observed for the reported code.

## Scope Codes
- `ORG`/`org` — Internal corporate organization/workflow/governance, agents and skills.
- `ARZ`/`arz` — Outward-facing Arzov development; context `.ai/projects/arzov/`.
- `STG`/`stg` — Streeling; context `.ai/projects/streeling/`.
- Scope identifies work IDs, Project metadata, specs, branch tokens, not repository prefixes; never `org-` repositories. Internal organization work uses `ORG`, never defaults to `ARZ`.
- Pre-reinstatement Issues retain assigned scope; new work uses this rule. Department catalog below.

## Departments and Accountability

The CEO is accountable across all departments:

| Department | Project code | Folder segment | Accountable agent |
|---|---|---|---|
| Technology | `TCH` | `tch` | CEO (`org-ceo`) |
| Growth | `GRW` | `grw` | CEO (`org-ceo`) |
| Design | `DSN` | `dsn` | CEO (`org-ceo`) |
| Legal | `LGL` | `lgl` | CEO (`org-ceo`) |
| Finance | `FIN` | `fin` | CEO (`org-ceo`) |
| Strategy | `STR` | `str` | CEO (`org-ceo`) |

`org-worker` may execute bounded packages in any department but owns no department, decision, or fan-in. Functions requiring human expertise remain with the CEO or a named human owner.
## Specification-Driven Delivery
- Every task follows Kickoff → Planning → Implementation; its Issue is minimum SDD and complex/durable work adds one `spec.md`: `.ai/skills/sdd/SKILL.md`.
- In `arz-org`: organization specs `.ai/specs/`; project specs `.ai/projects/{project}/specs/`; project skills `.ai/projects/{project}/skills/`. Old `projects/` spec roots are inactive.

## Delegation
- The CEO uses dependency graphs and complete work-package envelopes for `org-worker`. Canonical contract: `.ai/skills/core/references/delegation-contract.md`.

## Central Work
- Request-to-closure workflow: `.ai/skills/work-management/references/work-management.md`; Issues own work/history and `Arzov Work` owns portfolio metadata.
- `Arzov/arz-org` is the central workspace. Identity/taxonomy/fields: `.ai/skills/core/references/work-tracking.md`. Task-start intent is exact kickoff-mutation authorization; other GitHub changes require their applicable gate.

## Repository-Role GitFlow

Canonical owner: `.ai/skills/technology/references/gitflow-guide.md`.

- Code repositories, including `arz-org`: `main`/`dev`, unified GitFlow, own ignored `.ai/.worktrees/{SCOPE}-{issue}-{slug}/`; no bundles/gitlinks. ORG-261 bootstrap/reconciliation exception: canonical guide.
- Product code normally uses independent sibling clones. The Arzov collaboration workbench is the explicit `arz-org` exception; its application source, Docker topology, and prototypes are versioned in this repository under its approved delivery plan.
- Fastlane Match credentials are the repository-role exception: `Arzov/arz-credentials` keeps administrative `main` plus persistent `{project}-{dev|prd}` branches selected by Match. These branches are environment state, not temporary work, and are excluded from ordinary PR cleanup. LOC has no credentials branch.

## Environments
- Arzov has exactly three environments: LOC, DEV, and PRD.
- LOC is exclusively local execution; never provisioned, deployed, or managed by CI/infrastructure. CI and infrastructure manage only DEV and PRD.
- Development prereleases (`-dev.N`) target DEV; release candidates (`-rc.N`) and final releases target PRD.
