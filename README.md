# Arzov Workspace

Strategy, Technology, Growth, and SDD. Canonical governance: `.ai/**`; repository adapters: `opencode.json`, `.opencode/**`, `CLAUDE.md`, `.claude/**`, `.agents/**`, `.github/**`, and root operator documents. Project context: `.ai/projects/`; the collaboration workbench is the governed product-code exception inside this repository.

## Repository Runtime Boundary

Arzov does not provide instructions to install or load all repository skills or agents in Claude Desktop or Codex Desktop. The checked-in adapters remain repository-local entrypoints; use the [repository preflight](.ai/skills/core/references/desktop-workspaces.md#common-preflight) only after a runtime has opened the repository successfully.

| Framework boundary | Contract |
|---|---|
| Official tools | GitHub, GCP, Google Drive; [purposes and authorization](.ai/skills/core/references/official-tools.md) |
| Optional capabilities | User-controlled connections; [candidate tools/plugins/skills](.ai/skills/technology/references/tool-candidates.md) documented, never auto-installed or adopted |
| Knowledge | Decisions/context/evidence remain in durable Arzov records; external artifacts retain provider ownership and version references |
| Security | Instructions guide behavior; native client/provider permissions enforce access; no MCP, automatic connection, or universal enforcement parity |

- Use one mutating session per task route; consult [runtime mapping](AGENTS.md#runtime-mapping) before delegation.

### Corporate Google Drive

| Concern | Framework contract |
|---|---|
| Identity / destination | Verified corporate `@arzov.com` connection; organization-owned shared drives `arzov-dev` and `arzov-prd`; no personal fallback |
| Layout | [Canonical department layout](.ai/skills/core/references/google-drive.md#layout); references, real Issue-linked work and optional dated ad-hoc artifacts |
| Secrets | Manual upload by an appropriately authorized user; agent recommends destination/name, never processes secret contents during scaffolding |
| Scaffolding | Inspect existing units; verified admin/provider capability before create-if-absent; exact explicit authorization before PRD mutation |

- Canonical structure, naming, permissions and secret guidance: [Corporate Google Drive](.ai/skills/core/references/google-drive.md).

## Runtime

Root [`opencode.json`](opencode.json): reproducible entrypoint, `org-ceo`, one non-nesting worker level, no session sharing; credential/signing/release/`.git` and credentials-repository protections. Project paths confer no privilege. OpenCode ≥1.18.3 supports required `subagent_depth`.

After runtime, agent, or skill changes, reload the applicable runtime and verify repository adapter discovery. OpenCode configuration loads at startup: quit and restart it.

### Operator Dependencies

- GitHub CLI (`gh`) 2.x for authorized repository, central-Issue, and Project operations. Any agent may operate inside its approved envelope; GitHub is the permission authority. Never request or print a token.

GitHub: active user's `gh` authentication/provider permissions; installation/authentication grants no mutation authority. Approved bounded CEO/worker operations proceed without repeated confirmation, with read-back receipts; CEO owns fan-in. Irreversible, credential-exposing, ambiguous or wide-blast actions require warning/exact confirmation; this warning is not an additional prohibition after authorization when GitHub permits the bounded action: [`github-operations`](.ai/skills/github-operations/SKILL.md).

### Runtime Git/GitHub boundary

- Permissions are declarative only — no guard code, hooks, or custom scripts. Normal operations are allowed; destructive, Python, and sensitive operations use runtime `ask`.
- The CEO owns accountability; the CEO and bounded workers may use Bash, Git/GitHub, validation, and external tools inside approved envelopes.
- Agents run applicable Technology tests/builds/compiles by default unless the user says to skip them. Evidence names actual executor and output.
- The canonical description, including residual provider limits, is [`AGENTS.md`](AGENTS.md).

## Agent Graph

Arzov has one accountable agent, `org-ceo`, and one optional non-delegating subagent definition, `org-worker`. The CEO owns Organization, Technology, and Growth decisions and may invoke multiple path-disjoint worker packages concurrently. See [`AGENTS.md`](AGENTS.md).

## Collaboration Workbench Development

The Workbench application baseline is TypeScript and uses `pnpm`. Its current API core is deliberately local and in-memory: it proves project membership denial and revoked-context audit behavior without a live provider, CLI, database, filesystem, GitHub, Drive, or cloud call. Production adapters, Docker services, and the opt-in local companion remain separate planned packages.

```sh
pnpm test
pnpm lint
pnpm build
pnpm test:coverage
```

The API uses entity-aligned hexagonal boundaries under `apps/api/src/{app,infra}/`. External seams are injected ports and test fakes; browser and central containers never execute a host CLI directly.

Resolve [tracking mode](.ai/skills/work-management/references/work-management.md#tracking-mode--before-kickoff) first: concrete started tasks are tracked by default; conversation and explicit user opt-out create no records/routes. Tracked task-start triggers parallelism assessment, minimal Issue/Project creation, isolated central/known-child routes, push and PRs before clarification; production waits for Planning. Untracked repository edits use an isolated detached workspace, not a fabricated Issue.

## Durable Work

- All future operational Issues live in `Arzov/arz-org`. Issues own Objective, Tasks, timeline, open/closed state, and Resolution; the private `Arzov Work` Project owns `Status`, `Scope`, `Department`, `Priority`, and `Target Date` through one `Portfolio` table.
- Every Issue is standalone; parent/child relationships, sub-Issues, and initiative hierarchy are forbidden. Multiple steps or deliverables for one outcome stay as a checklist inside that Issue; distinct outcomes use separate standalone Issues linked only by dependencies. Exactly one completing PR may close code work.
- Issue bodies contain only Objective and Tasks. Exactly one `type:*` label classifies each Issue; specs, artifacts, PRs, provider records, and the terminal Resolution comment carry supporting detail and evidence. No manual Issue comment is added before closure or cancellation.
- The Project has one optional DATE `Target Date`. For `type:campaign`, it is the human-approved proposed publication date; otherwise it is the intended acceptance verification/Issue closure date. It never authorizes publication or changes state automatically.
- Done/cancelled, closure, cancellation, and reopen remain exact human gates. Tracked tasks have a central route; durable tracked Growth artifacts add an approved child-repository route. Neither route authorizes publication, spend, outreach, or scaling.
- Every task follows Kickoff → Planning → Implementation. Tracked work uses its Issue as minimum SDD and a numbered `spec.md` when complex/durable; untracked work preserves intent, plan and evidence in conversation or an authorized deliverable. Legacy `plan.md`/`tasks.md` remain historical.
- Genuine approved project skills: `.ai/projects/{project}/skills/{scope}-{capability}/SKILL.md`; matching root runtime stubs, explicit stable discovery. No auto-generation/promotion, empty skill scaffolding or recursive spec discovery.

## Company and Project Boundary

| Concern | Contract |
|---|---|
| Scope | ORG internal/corporate organization work; ARZ public/external Arzov development; STG [Streeling](.ai/projects/streeling/README.md); skills follow governed content |
| Departments | [Catalog](.ai/skills/core/references/standards.md#departments-and-accountability); classifications, not agents |
| Repository naming | `Arzov/arz-org`, local `arz-org`; prefix `arz` independent of work scope, never renamed `org` |
| Registry | `.ai/projects/registry.yaml`, `schema_version: 1`; portable repository directory/name/GitHub identifiers; relative `workspace.clone_root` default `..` from primary `arz-org` |
| Discovery | CEO resolves registry; expected remote/Git identity verified before reads/mutations; missing clone: exact registered GitHub repository at verified unused target using active user's permissions |
| Safety | Preserve unrelated/dirty work; no wrong-directory overwrite, eager recursive clone, submodules/gitlinks or `arzov.code-workspace`; credentials repository separately gated, no secret processing; no blanket external permissions |
| Project context | Peer `.ai/projects/{project}/README.md`, `knowledge/`, `skills/`, `specs/{scope}-{issue}-{slug}/spec.md`; no project owns company governance |
| Organization context | `.ai/skills/`, `.ai/specs/`; Issues, skills, approved specs/ADRs, code and tests authoritative by concern |
| Workspaces | Each repository's ignored `.ai/.worktrees/{SCOPE}-{issue}-{slug}/`; no central bundle; human closure cleanup per repository, permanent `main`/`dev` and Match signing branches excluded |

- Product code normally lives in independent sibling clones. The Arzov collaboration workbench is the explicit exception: its application source, Docker topology, and prototype artifacts live in `arz-org`; no submodule, gitlink, or sibling repository is created for it.

## Canonical Terminology

- Unified permanent branches: `main`, `dev`, including `arz-org`; normal task prefixes below. ORG-261's existing legacy branch/PR to `main` is the sole bootstrap exception.
- Arzov organization `default_repository_branch`: `main` for future repositories; every created repository still verifies its own `defaultBranchRef`.
- Temporary prefixes: `feat`, `fix`, `chore`, `rel`, `hfx`, `backport`.
- Environments: exactly LOC, DEV, and PRD. LOC is exclusively local execution and is never provisioned, deployed, or managed by CI/infrastructure. CI/infrastructure manages only DEV and PRD: development prereleases → DEV; release candidates and final releases → PRD.
- Validation: `V0`/`V1` are static; `V2` is targeted README command output; `V3` is full README test/build/lint/coverage output. Evidence may be agent-, human-, or CI-executed.
- Executable changes use CEO-authored tests before production implementation, mocked external boundaries, default agent execution of applicable tests/builds/compiles, and no dead code. Clean ≥95% configured coverage metrics require fresh agent/human/CI evidence.
- Purely declarative Terraform/HCL, YAML/JSON manifests, declarative SQL, policy, and configuration receive no separate executable tests; Arzov uses applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence. Embedded imperative code remains test-first.
- Code, comments, runtime configuration, and engineering evidence are English-only.

## Documentation

- [`AGENTS.md`](AGENTS.md) — exact graph, permissions, envelopes, and fan-in.
- [`SKILLS.md`](SKILLS.md) — global and project skill discovery, and sensing/adding skills.
- [Canonical work management](.ai/skills/work-management/references/work-management.md) — complete planning, lifecycle, Target Date, evidence, branch, closure, cancellation, and reopen contract.
- [GitHub operations](.ai/skills/github-operations/SKILL.md) — CLI conventions, authority model, and common operations.
- [Central work tracking](.ai/skills/core/references/work-tracking.md) — flat Issue taxonomy, ownership, dependencies, and PR linkage.
- [GitFlow control plane](.ai/skills/technology/references/gitflow-guide.md) — canonical branch/operator runbook and policy.
- [Hexagonal architecture](.ai/skills/technology/references/hexagon-architecture.md) — Technology code structure.
