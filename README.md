# Arzov Workspace

Arzov's workspace coordinates company strategy, Technology execution, and Growth acquisition through [OpenCode](https://opencode.ai) and Spec-Driven Development (SDD). Root `opencode.json`, `.opencode/**`, `.github/**`, this README, and `docs/**` own company runtime and governance; project directories own only their ordinary project context.

## Runtime

Root [`opencode.json`](opencode.json) is the reproducible runtime entrypoint. It selects `org-ceo`, permits two delegation levels, disables session sharing, and protects credentials, signing material, release artifacts, `.git`, and the credentials repository. No ordinary project or project-skill path is privileged by company identity. The published schema requires an OpenCode release that supports `subagent_depth`; use OpenCode 1.18.3 or newer.

Quit and restart OpenCode after changing runtime, agent, or skill files; configuration is loaded only at startup.

### Operator Dependencies

- OpenCode 1.18.3 or newer.
- GitHub CLI (`gh`) 2.x for user-authorized repository, central-Issue, and narrow Project operations. Authentication is operator-managed; agents may check status but never request or print a token.

GitHub mutations are not implied by installation or authentication. Only the CTO may execute the narrow `github-operations` command surface after exact user authorization, reviewed preview, confirmation, and runtime `ask` approval.

The local [controlled label-bootstrap policy](docs/operations/github-cli.md#controlled-label-bootstrap) adds no general label-management authority: only `tch-cto` may later create one of the exactly 25 tuples from `.github/issue-taxonomy.json`, one command at a time and through the full per-command gates. GitHub user/admin privileges are necessary but never sufficient. A complete OpenCode restart, resolved-runtime validation, and accepted external repository-identity migration evidence are prerequisites. This local policy and documentation create no labels, Issues, Project changes, repository migration, or other external state.

## Initial Agent Graph

There are exactly three leaders:

| Leader | Department | Ownership | Direct report |
|---|---|---|---|
| `org-ceo` | Organization | Strategy, approved specs, cross-department fan-in | `tch-cto`, `grw-cgo` |
| `tch-cto` | Technology | Architecture, engineering plans/tasks, technical fan-in | `tch-developer` |
| `grw-cgo` | Growth | Audiences, channels, experiments, metrics, Growth fan-in | `grw-social-acquisition` |

The two specialists are non-delegating leaves. They cannot mutate Git history, branches, PRs, releases, deployments, or submodule pointers. The Growth leaf also cannot publish, spend, or perform outreach.

Leaders use dependency graphs, dispatch independent ready nodes concurrently, and provide complete work-package envelopes. See [`docs/AGENTS.md`](docs/AGENTS.md).

## Durable Work

- All future operational Issues live in `Arzov/arz-org` and remain canonical. Exactly one private organization Project, `Arzov Work`, may index only those Issues through exactly one table view named `Portfolio`; the target visible columns are exactly Title, Assignees, Status, Scope, Department, Priority, and Target Date, and Scope options are exactly ORG, ARZ, and STG. The repository rename and manual field/option migration remain pending external evidence; local policy does not prove or create external state.
- An initiative has direct executable children only. Executing repositories reference the central child; only a `work:final` PR may close it.
- Issues own bodies, lifecycle, ownership, hierarchy, dependencies, acceptance, approvals, blockers, and evidence. The Project must not duplicate those records, and conflicts resolve to the Issue.
- The Project has one DATE `Target Date` for intended acceptance verification/Issue closure. Every initial date and retarget is human-approved and recorded in the Issue timeline; it never changes state automatically.
- Done/cancelled, closure, cancellation, and reopen remain exact human gates. Leaves submit evidence only; routine Growth planning defaults to one central Issue artifact, table, or attachment with no branch. Durable artifacts use one versioned Markdown or CSV file in an approved project repository, with a branch only when that file changes. Neither path authorizes publication, spend, outreach, or scaling.
- Features use `spec.md` (CEO) → `plan.md`/`tasks.md` (CTO) → leaf execution → leader fan-in. Every specification uses an applicable `.opencode/specs/` root: company specifications route to `.opencode/specs/org-{feature}/`, ordinary project specifications route to `projects/{project}/.opencode/specs/{scope-code}-{feature}/`, completed company records live under `.opencode/specs/history/`, and optional project history remains under the same project `.opencode/specs/history/`. Legacy `projects/{project}/specs/` directories must not exist.
- A project skill may live at `projects/{project}/.opencode/skills/{scope-code}-{capability}/` only for genuine project context. Each approved stable skill folder is registered explicitly in runtime discovery; parent project skill roots are never scanned, and no project path is registered while no stable project skill exists. Generated candidates remain quarantined and non-discoverable.

## Company and Project Boundary

- `ORG`/`org` identifies company-wide work that is not owned by an ordinary product project.
- `ARZ`/`arz` identifies only the ordinary [Arzov project](projects/arzov/README.md).
- `STG`/`stg` identifies the ordinary [Streeling project](projects/streeling/README.md).
- `ORG`, `TCH`, and `GRW` remain department codes. `ORG` is intentionally valid in both dimensions: `Scope=ORG` means company-wide ownership, while `Department=ORG` means the Organization department. Field/context distinguishes the two uses.
- `projects/arzov` and `projects/streeling` are peer ordinary projects. Neither owns root company governance.
- `Arzov/arz-org` is the sole repository-naming exception: despite its `arz-` prefix, it owns company/ORG governance and never means `Scope=ARZ`. The local folder may remain `arz-workspace`.

## Derived Knowledge

- [Company knowledge](.opencode/knowledge/index.md), [ARZ knowledge](projects/arzov/.opencode/knowledge/index.md), and [STG knowledge](projects/streeling/.opencode/knowledge/index.md) provide small, scoped, non-authoritative synthesis layers.
- [`knowledge-management`](.opencode/skills/knowledge-management/SKILL.md) defines manual ingest, query, and lint; canonical Issues, skills, approved specs/ADRs, code, and tests remain authoritative by concern.

## Canonical Terminology

- Permanent product branches: `main`, `dev`.
- Temporary prefixes: `feat`, `fix`, `chore`, `rel`, `hfx`, `backport`.
- Environments: exactly LOC, DEV, and PRD. LOC is exclusively local execution and is never provisioned, deployed, or managed by CI/infrastructure. CI/infrastructure manages only DEV and PRD: development prereleases → DEV; release candidates and final releases → PRD.
- Validation: `V0` no-run, `V1` targeted static, `V2` targeted build/test, `V3` full verification.
- Executable changes use TDD and clean ≥95% line, branch, and function coverage.
- Code, comments, runtime configuration, and engineering evidence are English-only.

## Documentation

- [`docs/AGENTS.md`](docs/AGENTS.md) — exact graph, permissions, envelopes, and fan-in.
- [`docs/SKILLS.md`](docs/SKILLS.md) — global/project/candidate discovery and promotion.
- [Arzov way of working](docs/operations/way-of-working.md) — operator request-to-closure flow, planning checklist, human gates, and code/Growth examples.
- [Canonical work management](.opencode/skills/work-management/references/work-management.md) — complete planning, lifecycle, Target Date, evidence, branch, closure, cancellation, and reopen contract.
- [GitHub CLI operations](docs/operations/github-cli.md) — required dependency, role permissions, and narrow authorization boundary.
- [Repository identity migration](docs/operations/repository-identity-migration.md) — human-only rename/remote commands, pause, verification, and rollback guidance.
- [Central work tracking](.opencode/skills/core/references/work-tracking.md) — intended taxonomy, hierarchy, ownership, and PR linkage.
- [`Arzov Work` Project operator guide](docs/operations/github-project-preview.md) — pending human-only `Project`-to-`Scope` field migration and evidence checklist, with the 2026-07-18 non-executed creation preview preserved as historical evidence.
- [Future GitFlow](.opencode/skills/tch-cto-playbook/references/gitflow-guide.md) — canonical agent policy for later Actions/ruleset work.
- [Hexagonal architecture](.opencode/skills/tch-cto-playbook/references/hexagon-architecture.md) — Technology code structure.
- [Legacy configuration removal](docs/operations/legacy-config-removal.md) — evidence, impact, and rollback.
