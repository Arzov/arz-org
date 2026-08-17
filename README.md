# Arzov Workspace

Arzov's workspace coordinates company strategy, Technology execution, and Growth acquisition through [OpenCode](https://opencode.ai) and Specification-Driven Delivery (SDD). Root `opencode.json`, `.opencode/**`, `.github/**`, this README, and `docs/**` own company runtime and governance; project directories own only their ordinary project context.

## Runtime

Root [`opencode.json`](opencode.json) is the reproducible runtime entrypoint. It selects `org-ceo`, permits two delegation levels, disables session sharing, and protects credentials, signing material, release artifacts, `.git`, and the credentials repository. No ordinary project or project-skill path is privileged by company identity. The published schema requires an OpenCode release that supports `subagent_depth`; use OpenCode 1.18.3 or newer.

Quit and restart OpenCode and Claude after changing runtime, agent, or skill files; configuration is loaded at startup.

### Operator Dependencies

- OpenCode 1.18.3 or newer.
- GitHub CLI (`gh`) 2.x for authorized repository, central-Issue, and Project operations. Any agent may operate inside its approved envelope; GitHub is the permission authority. Never request or print a token.

GitHub mutations are not implied by installation or authentication. Any agent may execute exact operations authorized by the approved plan/envelope, following `github-operations`; the accountable leader owns fan-in and receipts.

For GitHub, `gh` authenticates as the current user and GitHub enforces actual permissions. Clear bounded operations covered by an approved decision proceed without per-command confirmation and receive read-only receipts. Irreversible, credential-exposing, ambiguous, or wide-blast actions require warning and exact confirmation. See the [GitHub CLI notes](docs/operations/github-cli.md).

### Runtime Git/GitHub boundary

- Permissions are declarative only — no guard code, hooks, or custom scripts. Normal operations are allowed; destructive, Python, and sensitive operations use runtime `ask`.
- Roles define accountability, not exclusive tools. OpenCode and Claude agents may use Bash, Git/GitHub, validation, and external tools inside approved envelopes.
- Agents run applicable Technology tests/builds/compiles by default unless the user says to skip them. Evidence names actual executor and output.
- The canonical description, including residual limits, is [`docs/AGENTS.md` → *Runtime enforcement*](docs/AGENTS.md#runtime-enforcement).

## Initial Agent Graph

There are exactly three leaders:

| Leader | Department | Ownership | Direct report |
|---|---|---|---|
| `org-ceo` | Organization | Strategy, approved specs, cross-department fan-in | `tch-cto`, `grw-cgo` |
| `tch-cto` | Technology | Architecture, engineering plans/tasks, technical fan-in | `tch-developer` |
| `grw-cgo` | Growth | Audiences, channels, experiments, metrics, Growth fan-in | `grw-social-acquisition` |

The two specialists are non-delegating leaves. They may use runtime-exposed tools only for exact actions in their envelopes; leaders retain fan-in.

Leaders use dependency graphs, dispatch independent ready nodes concurrently, and provide complete work-package envelopes. See [`docs/AGENTS.md`](docs/AGENTS.md).

## Durable Work

- All future operational Issues live in `Arzov/arz-org` and remain canonical. Exactly one private organization Project, `Arzov Work`, may index only those Issues through exactly one table view named `Portfolio`; the visible columns are exactly Title, Assignees, Status, Scope, Department, Priority, and Target Date, and Scope options are exactly ORG, ARZ, and STG.
- An initiative is an optional aggregate parent with direct work items only; work items may be standalone. Exactly one `work:final` PR may close code work.
- Issues own bodies, lifecycle, ownership, hierarchy, dependencies, acceptance, approvals, blockers, and evidence. The Project must not duplicate those records, and conflicts resolve to the Issue.
- The Project has one optional DATE `Target Date` for intended acceptance verification/Issue closure. When set or changed, it is human-approved and recorded; it never changes state automatically.
- Done/cancelled, closure, cancellation, and reopen remain exact human gates. Routine Growth planning defaults to one central Issue artifact, table, or attachment with no branch. Durable artifacts use one versioned Markdown or CSV file in an approved project repository, with a branch only when that file changes. Neither path independently authorizes publication, spend, outreach, or scaling.
- Every task follows Planning → Implementation. Its Issue is the minimum Specification-Driven Delivery record; complex/durable work uses one `spec.md` with Intent, Delivery Plan, Evidence, and Work Packages under the applicable `.ai/specs/` root. Legacy separate `plan.md`/`tasks.md` records remain historical contracts.
- A project skill may live at `projects/{project}/.opencode/skills/{scope-code}-{capability}/` only for genuine project context — this path intentionally keeps the `.opencode/` name even though project `specs/`/`knowledge/` moved to `.ai/`, because OpenCode discovers literal runtime skill directories. Each approved stable skill folder is registered explicitly; canonical project content may live under that project's `.ai/skills/` root and runtime stubs point to it. Nothing is auto-generated or auto-promoted.

## Company and Project Boundary

- `ORG`/`org` identifies company-wide work that is not owned by an ordinary product project.
- `ARZ`/`arz` identifies only the ordinary [Arzov project](projects/arzov/README.md).
- `STG`/`stg` identifies the ordinary [Streeling project](projects/streeling/README.md).
- `ORG`, `TCH`, and `GRW` remain department codes. `ORG` is intentionally valid in both dimensions: `Scope=ORG` means company-wide ownership, while `Department=ORG` means the Organization department. Field/context distinguishes the two uses.
- `projects/arzov` and `projects/streeling` are peer ordinary projects. Neither owns root company governance.
- `Arzov/arz-org` is the sole repository-naming exception: despite its `arz-` prefix, it owns company/ORG governance and never means `Scope=ARZ`. The local folder may remain `arz-workspace`.

## Derived Knowledge

- [Company knowledge](.ai/knowledge/index.md), [ARZ knowledge](projects/arzov/.ai/knowledge/index.md), and [STG knowledge](projects/streeling/.ai/knowledge/index.md) provide small, scoped, non-authoritative synthesis layers.
- [`knowledge-management`](.ai/skills/knowledge-management/SKILL.md) defines manual ingest, query, and lint; canonical Issues, skills, approved specs/ADRs, code, and tests remain authoritative by concern.

## Canonical Terminology

- Permanent product branches: `main`, `dev`.
- Arzov organization `default_repository_branch`: `main` for future repositories; every created repository still verifies its own `defaultBranchRef`.
- Temporary prefixes: `feat`, `fix`, `chore`, `rel`, `hfx`, `backport`.
- Environments: exactly LOC, DEV, and PRD. LOC is exclusively local execution and is never provisioned, deployed, or managed by CI/infrastructure. CI/infrastructure manages only DEV and PRD: development prereleases → DEV; release candidates and final releases → PRD.
- Validation: `V0`/`V1` are static; `V2` is targeted README command output; `V3` is full README test/build/lint/coverage output. Evidence may be agent-, human-, or CI-executed.
- Executable changes use CTO-authored tests before production implementation, mocked external boundaries, default agent execution of applicable tests/builds/compiles, and no dead code. Clean ≥95% configured coverage metrics require fresh agent/human/CI evidence.
- Purely declarative Terraform/HCL, YAML/JSON manifests, declarative SQL, policy, and configuration receive no separate executable tests; Arzov uses applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence. Embedded imperative code remains test-first.
- Code, comments, runtime configuration, and engineering evidence are English-only.

## Documentation

- [`docs/AGENTS.md`](docs/AGENTS.md) — exact graph, permissions, envelopes, and fan-in.
- [`docs/SKILLS.md`](docs/SKILLS.md) — global and project skill discovery, and sensing/adding skills.
- [Arzov way of working](docs/operations/way-of-working.md) — operator request-to-closure flow, planning checklist, human gates, and code/Growth examples.
- [Canonical work management](.ai/skills/work-management/references/work-management.md) — complete planning, lifecycle, Target Date, evidence, branch, closure, cancellation, and reopen contract.
- [GitHub CLI operations](docs/operations/github-cli.md) — dependency, authority model, and common operations.
- [Central work tracking](.ai/skills/core/references/work-tracking.md) — taxonomy, hierarchy, ownership, and PR linkage.
- [`Arzov Work` Project setup](docs/operations/github-project-preview.md) — target configuration and GitHub UI setup for the portfolio Project.
- [GitFlow control plane](.ai/skills/tch-cto-playbook/references/gitflow-guide.md) — canonical branch/operator runbook and policy.
- [Hexagonal architecture](.ai/skills/tch-cto-playbook/references/hexagon-architecture.md) — Technology code structure.
- [Legacy configuration removal](docs/operations/legacy-config-removal.md) — evidence, impact, and rollback.
