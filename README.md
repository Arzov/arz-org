# Arzov Workspace

Arzov's local-workspace framework coordinates strategy, Technology, and Growth through OpenCode, compatible Codex/Claude desktop modes, and Specification-Driven Delivery (SDD). Canonical governance lives in `.ai/**`; `opencode.json`, `.opencode/**`, `CLAUDE.md`, `.claude/**`, `.agents/**`, `.github/**`, and root operator documents expose it to clients. Project directories own ordinary project context.

## Desktop Setup — No MCP

1. Open the local `arz-org` folder in Codex or Claude Code Local; for Cowork, select the folder and use explicit folder instructions.
2. Follow [desktop installation and verification](.ai/skills/core/references/desktop-workspaces.md); Codex uses `AGENTS.md` plus `.agents/skills/`, Claude Code uses `CLAUDE.md` plus `.claude/skills/`.
3. Verify canonical-file access, revision, skill routing, and actual permissions before starting work. Ordinary Claude Chat is uploaded context, not a verified local-folder runtime.

| Framework boundary | Contract |
|---|---|
| Official tools | GitHub, GCP, Google Drive; [purposes and authorization](.ai/skills/core/references/official-tools.md) |
| Optional capabilities | User-controlled connections; [candidate tools/plugins/skills](.ai/skills/technology/references/tool-candidates.md) documented, never auto-installed or adopted |
| Knowledge | Decisions/context/evidence remain in durable Arzov records; external artifacts retain provider ownership and version references |
| Security | Instructions guide behavior; native client/provider permissions enforce access; no MCP, automatic connection, or universal enforcement parity |

- Setup is declarative: no executable installer, plugin, hook, global settings, or credential change. Read-only bootstrap and [explicit framework install](.ai/skills/core/references/desktop-workspaces.md#explicit-framework-install) are distinct; install may verify corporate Drive and create missing scaffolding only under the documented gates.
- Use one mutating session per task route; consult [runtime mapping](AGENTS.md#runtime-mapping) before delegation.

### Corporate Google Drive

| Concern | Framework contract |
|---|---|
| Identity / destination | Verified corporate `@arzov.com` connection; organization-owned shared drives `arzov-dev` and `arzov-prd`; no personal fallback |
| Layout | `org/{tch,grw}` and `projects/{project}/{tch,grw}`; references, real Issue-linked work and optional dated ad-hoc artifacts |
| Secrets | Manual upload by an appropriately authorized user; agent recommends destination/name, never processes secrets during installation |
| Installation | Inspect existing units; verified admin/provider capability before create-if-absent; exact explicit authorization before PRD scaffold mutation |

- Canonical structure, naming, permissions and secret guidance: [Corporate Google Drive](.ai/skills/core/references/google-drive.md).

## Runtime

Root [`opencode.json`](opencode.json) is the reproducible runtime entrypoint. It selects `org-ceo`, permits one non-nesting worker level, disables session sharing, and protects credentials, signing material, release artifacts, `.git`, and the credentials repository. No ordinary project or project-skill path is privileged by company identity. The published schema requires an OpenCode release that supports `subagent_depth`; use OpenCode 1.18.3 or newer.

After runtime, agent, or skill changes, restart/reload affected clients and verify loading; see [desktop verification](.ai/skills/core/references/desktop-workspaces.md#verification-and-troubleshooting). OpenCode configuration loads at startup: quit and restart it.

### Operator Dependencies

- OpenCode 1.18.3 or newer.
- GitHub CLI (`gh`) 2.x for authorized repository, central-Issue, and Project operations. Any agent may operate inside its approved envelope; GitHub is the permission authority. Never request or print a token.

GitHub mutations are not implied by installation or authentication. The CEO or a bounded worker may execute exact operations authorized by the approved plan/envelope, following `github-operations`; the CEO owns fan-in and receipts.

For GitHub, `gh` authenticates as the current user and GitHub enforces actual permissions. Clear bounded operations covered by an approved decision proceed without per-command confirmation and receive read-only receipts. Irreversible, credential-exposing, ambiguous, or wide-blast actions require warning and exact confirmation. See [`github-operations`](.ai/skills/github-operations/SKILL.md).

### Runtime Git/GitHub boundary

- Permissions are declarative only — no guard code, hooks, or custom scripts. Normal operations are allowed; destructive, Python, and sensitive operations use runtime `ask`.
- The CEO owns accountability; the CEO and bounded workers may use Bash, Git/GitHub, validation, and external tools inside approved envelopes.
- Agents run applicable Technology tests/builds/compiles by default unless the user says to skip them. Evidence names actual executor and output.
- The canonical description, including residual provider limits, is [`AGENTS.md`](AGENTS.md).

## Agent Graph

Arzov has one accountable agent, `org-ceo`, and one optional non-delegating subagent definition, `org-worker`. The CEO owns Organization, Technology, and Growth decisions and may invoke multiple path-disjoint worker packages concurrently. See [`AGENTS.md`](AGENTS.md).

Resolve [tracking mode](.ai/skills/work-management/references/work-management.md#tracking-mode--before-kickoff) first: concrete started tasks are tracked by default; conversation and explicit user opt-out create no records/routes. Tracked task-start triggers parallelism assessment, minimal Issue/Project creation, isolated central/known-child routes, push and PRs before clarification; production waits for Planning. Untracked repository edits use an isolated detached workspace, not a fabricated Issue.

## Durable Work

- All future operational Issues live in `Arzov/arz-org`. Issues own Objective, Tasks, timeline, open/closed state, and Resolution; the private `Arzov Work` Project owns `Status`, `Scope`, `Department`, `Priority`, and `Target Date` through one `Portfolio` table.
- Every Issue is standalone; parent/child relationships, sub-Issues, and initiative hierarchy are forbidden. Multiple steps or deliverables for one outcome stay as a checklist inside that Issue; distinct outcomes use separate standalone Issues linked only by dependencies. Exactly one completing PR may close code work.
- Issue bodies contain only Objective and Tasks. Exactly one `type:*` label classifies each Issue; specs, artifacts, PRs, provider records, and the terminal Resolution comment carry supporting detail and evidence. No manual Issue comment is added before closure or cancellation.
- The Project has one optional DATE `Target Date`. For `type:campaign`, it is the human-approved proposed publication date; otherwise it is the intended acceptance verification/Issue closure date. It never authorizes publication or changes state automatically.
- Done/cancelled, closure, cancellation, and reopen remain exact human gates. Tracked tasks have a central route; durable tracked Growth artifacts add an approved child-repository route. Neither route authorizes publication, spend, outreach, or scaling.
- Every task follows Kickoff → Planning → Implementation. Tracked work uses its Issue as minimum SDD and a numbered `spec.md` when complex/durable; untracked work preserves intent, plan and evidence in conversation or an authorized deliverable. Legacy `plan.md`/`tasks.md` remain historical.
- A project skill may live at `projects/{project}/.opencode/skills/{scope-code}-{capability}/` only for genuine project context — this path intentionally keeps the `.opencode/` name even though project `specs/`/`knowledge/` moved to `.ai/`, because OpenCode discovers literal runtime skill directories. Each approved stable skill folder is registered explicitly; canonical project content may live under that project's `.ai/skills/` root and runtime stubs point to it. Nothing is auto-generated or auto-promoted.

## Company and Project Boundary

- `ORG`/`org` identifies the Arzov organization: governance, agents, skills, and workspace-level work.
- `ARZ`/`arz` identifies the Arzov project context under `projects/arzov`.
- `STG`/`stg` identifies the ordinary [Streeling project](projects/streeling/README.md).
- `TCH` and `GRW` are the department codes.
- `projects/arzov` and `projects/streeling` are peer ordinary projects. Neither owns root company governance.
- `Arzov/arz-org` is the central company/project workspace; its `arz-` prefix is consistent with `Scope=ARZ`. The local folder is `arz-org`.

- Canonical Issues, skills, approved specs/ADRs, code, and tests remain authoritative by concern.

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

- [`AGENTS.md`](AGENTS.md) — exact graph, permissions, envelopes, and fan-in.
- [`SKILLS.md`](SKILLS.md) — global and project skill discovery, and sensing/adding skills.
- [Canonical work management](.ai/skills/work-management/references/work-management.md) — complete planning, lifecycle, Target Date, evidence, branch, closure, cancellation, and reopen contract.
- [GitHub operations](.ai/skills/github-operations/SKILL.md) — CLI conventions, authority model, and common operations.
- [Central work tracking](.ai/skills/core/references/work-tracking.md) — flat Issue taxonomy, ownership, dependencies, and PR linkage.
- [GitFlow control plane](.ai/skills/technology/references/gitflow-guide.md) — canonical branch/operator runbook and policy.
- [Hexagonal architecture](.ai/skills/technology/references/hexagon-architecture.md) — Technology code structure.
- [GitHub operations](.ai/skills/github-operations/SKILL.md) — rulesets, required protection, and the `Arzov Work` Project.
