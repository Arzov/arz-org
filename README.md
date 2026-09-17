# Arzov Workspace

Arzov's workspace coordinates company strategy, Technology execution, and Growth acquisition through [OpenCode](https://opencode.ai) and Specification-Driven Delivery (SDD). Root `opencode.json`, `.opencode/**`, `.github/**`, this README, and `docs/**` own company runtime and governance; project directories own only their ordinary project context.

## Runtime

Root [`opencode.json`](opencode.json) is the reproducible runtime entrypoint. It selects `org-ceo`, permits one non-nesting worker level, disables session sharing, and protects credentials, signing material, release artifacts, `.git`, and the credentials repository. No ordinary project or project-skill path is privileged by company identity. The published schema requires an OpenCode release that supports `subagent_depth`; use OpenCode 1.18.3 or newer.

Quit and restart OpenCode and Claude after changing runtime, agent, or skill files; configuration is loaded at startup.

### Operator Dependencies

- OpenCode 1.18.3 or newer.
- GitHub CLI (`gh`) 2.x for authorized repository, central-Issue, and Project operations. Any agent may operate inside its approved envelope; GitHub is the permission authority. Never request or print a token.

GitHub mutations are not implied by installation or authentication. The CEO or a bounded worker may execute exact operations authorized by the approved plan/envelope, following `github-operations`; the CEO owns fan-in and receipts.

For GitHub, `gh` authenticates as the current user and GitHub enforces actual permissions. Clear bounded operations covered by an approved decision proceed without per-command confirmation and receive read-only receipts. Irreversible, credential-exposing, ambiguous, or wide-blast actions require warning and exact confirmation. See the [GitHub CLI notes](docs/operations/github-cli.md).

### Runtime Git/GitHub boundary

- Permissions are declarative only — no guard code, hooks, or custom scripts. Normal operations are allowed; destructive, Python, and sensitive operations use runtime `ask`.
- The CEO owns accountability; the CEO and bounded workers may use Bash, Git/GitHub, validation, and external tools inside approved envelopes.
- Agents run applicable Technology tests/builds/compiles by default unless the user says to skip them. Evidence names actual executor and output.
- The canonical description, including residual provider limits, is [`docs/AGENTS.md`](docs/AGENTS.md).

## Agent Graph

Arzov has one accountable agent, `org-ceo`, and one optional non-delegating subagent definition, `org-worker`. The CEO owns Organization, Technology, and Growth decisions and may invoke multiple path-disjoint worker packages concurrently. See [`docs/AGENTS.md`](docs/AGENTS.md).

Every versioned Issue uses an isolated workspace: ignored local worktrees under `.ai/.worktrees/` or isolated provider clones in Cloud. Primary checkouts stay on permanent branches; no-branch Issues need no repository workspace. When a request names multiple Issues without choosing an execution order, the CEO evaluates safe parallel waves and offers parallel worker execution instead of assuming sequential work. Branch grammar, PR roles, release flow, and serialized fan-in remain unchanged.

## Durable Work

- All future operational Issues live in `Arzov/arz-org` and remain canonical. Exactly one private organization Project, `Arzov Work`, may index only those Issues through exactly one table view named `Portfolio`; the visible columns are exactly Title, Assignees, Status, Scope, Department, Priority, and Target Date, and Scope options are exactly ARZ and STG.
- Every Issue is standalone; parent/child relationships, sub-Issues, and initiative hierarchy are forbidden. Multiple steps or deliverables for one outcome stay as a checklist inside that Issue; distinct outcomes use separate standalone Issues linked only by dependencies. Exactly one `work:final` PR may close code work.
- Issue bodies contain only Objective and Tasks. Labels and `Arzov Work` carry metadata; specs, artifacts, PRs, provider records, and the single closure Resolution comment carry supporting detail and evidence. No manual Issue comment is added before closure or cancellation.
- The Project has one optional DATE `Target Date`. For `type:campaign`, it is the human-approved proposed publication date; otherwise it is the intended acceptance verification/Issue closure date. It never authorizes publication or changes state automatically.
- Done/cancelled, closure, cancellation, and reopen remain exact human gates. Routine Growth planning defaults to one central Issue artifact, table, or attachment with no branch. Durable artifacts use one versioned Markdown or CSV file in an approved project repository, with a branch only when that file changes. Neither path independently authorizes publication, spend, outreach, or scaling.
- Every task follows Planning → Implementation. Its Issue is the minimum Specification-Driven Delivery record; complex/durable work uses one `spec.md` with Intent, Delivery Plan, Evidence, and Work Packages under the applicable `.ai/specs/` root. Legacy separate `plan.md`/`tasks.md` records remain historical contracts.
- A project skill may live at `projects/{project}/.opencode/skills/{scope-code}-{capability}/` only for genuine project context — this path intentionally keeps the `.opencode/` name even though project `specs/`/`knowledge/` moved to `.ai/`, because OpenCode discovers literal runtime skill directories. Each approved stable skill folder is registered explicitly; canonical project content may live under that project's `.ai/skills/` root and runtime stubs point to it. Nothing is auto-generated or auto-promoted.

## Company and Project Boundary

- `ARZ`/`arz` identifies the Arzov company/project context, including company-wide work and Arzov's own developments.
- `STG`/`stg` identifies the ordinary [Streeling project](projects/streeling/README.md).
- `TCH` and `GRW` are the department codes.
- `projects/arzov` and `projects/streeling` are peer ordinary projects. Neither owns root company governance.
- `Arzov/arz-org` is the central company/project workspace; its `arz-` prefix is consistent with `Scope=ARZ`. The local folder may remain `arz-workspace`.

## Derived Knowledge

- [Company knowledge](.ai/knowledge/index.md), [ARZ knowledge](projects/arzov/.ai/knowledge/index.md), and [STG knowledge](projects/streeling/.ai/knowledge/index.md) provide small, scoped, non-authoritative synthesis layers.
- [`knowledge-management`](.ai/skills/knowledge-management/SKILL.md) defines manual ingest, query, and lint; canonical Issues, skills, approved specs/ADRs, code, and tests remain authoritative by concern.

## Canonical Terminology

- Permanent product branches: `main`, `dev`.
- Arzov organization `default_repository_branch`: `main` for future repositories; every created repository still verifies its own `defaultBranchRef`.
- Temporary prefixes: `feat`, `fix`, `chore`, `rel`, `hfx`, `backport`.
- Environments: exactly LOC, DEV, and PRD. LOC is exclusively local execution and is never provisioned, deployed, or managed by CI/infrastructure. CI/infrastructure manages only DEV and PRD: development prereleases → DEV; release candidates and final releases → PRD.
- Validation: `V0`/`V1` are static; `V2` is targeted README command output; `V3` is full README test/build/lint/coverage output. Evidence may be agent-, human-, or CI-executed.
- Executable changes use CEO-authored tests before production implementation, mocked external boundaries, default agent execution of applicable tests/builds/compiles, and no dead code. Clean ≥95% configured coverage metrics require fresh agent/human/CI evidence.
- Purely declarative Terraform/HCL, YAML/JSON manifests, declarative SQL, policy, and configuration receive no separate executable tests; Arzov uses applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence. Embedded imperative code remains test-first.
- Code, comments, runtime configuration, and engineering evidence are English-only.

## Documentation

- [`docs/AGENTS.md`](docs/AGENTS.md) — exact graph, permissions, envelopes, and fan-in.
- [`docs/SKILLS.md`](docs/SKILLS.md) — global and project skill discovery, and sensing/adding skills.
- [Arzov way of working](docs/operations/way-of-working.md) — operator request-to-closure flow, planning checklist, human gates, and code/Growth examples.
- [Canonical work management](.ai/skills/work-management/references/work-management.md) — complete planning, lifecycle, Target Date, evidence, branch, closure, cancellation, and reopen contract.
- [GitHub CLI operations](docs/operations/github-cli.md) — dependency, authority model, and common operations.
- [Central work tracking](.ai/skills/core/references/work-tracking.md) — flat Issue taxonomy, ownership, dependencies, and PR linkage.
- [`Arzov Work` Project setup](docs/operations/github-project-preview.md) — target configuration and GitHub UI setup for the portfolio Project.
- [GitFlow control plane](.ai/skills/technology/references/gitflow-guide.md) — canonical branch/operator runbook and policy.
- [Hexagonal architecture](.ai/skills/technology/references/hexagon-architecture.md) — Technology code structure.
- [Legacy configuration removal](docs/operations/legacy-config-removal.md) — evidence, impact, and rollback.
