# Arzov Workspace

Arzov's workspace coordinates company strategy, Technology execution, and Growth acquisition through [OpenCode](https://opencode.ai) and Spec-Driven Development (SDD). Root `opencode.json`, `.opencode/**`, `.github/**`, this README, and `docs/**` own company runtime and governance; project directories own only their ordinary project context.

## Runtime

Root [`opencode.json`](opencode.json) is the reproducible runtime entrypoint. It selects `org-ceo`, permits two delegation levels, disables session sharing, and protects credentials, signing material, release artifacts, `.git`, and the credentials repository. No ordinary project or project-skill path is privileged by company identity. The published schema requires an OpenCode release that supports `subagent_depth`; use OpenCode 1.18.3 or newer.

Quit and restart OpenCode after changing runtime, agent, or skill files; configuration is loaded only at startup.

### Operator Dependencies

- OpenCode 1.18.3 or newer.
- GitHub CLI (`gh`) 2.x for user-authorized repository, central-Issue, and narrow Project operations. Authentication is operator-managed; only the CTO may check status or operate it, and no agent may request or print a token.

GitHub mutations are not implied by installation or authentication. Only the CTO executes GitHub operations, following `github-operations`, with GitHub as the permission authority and the user's approved plan, work start, closure decision, or exact administration decision as the authorization boundary.

For GitHub, the tool is the permission authority: `gh` authenticates as the current user and GitHub enforces what that user may do, so the agent layer keeps no operation-specific GitHub allowlist. The CTO exclusively owns Git and GitHub execution and performs the deterministic control-plane sequence covered by an approved work start or closure without a second commit prompt or per-command confirmation, then verifies every mutation with a read-only receipt. An explicit completed-code closure request authorizes its corresponding dependency-ordered `gh pr merge --admin` attempts without another comment or confirmation, and `--admin` is the default protected-branch path because GitHub decides what the authenticated user may do; unrelated irreversible/wide-blast operations retain their explicit intent gate. See the [GitHub CLI notes](docs/operations/github-cli.md).

### Runtime Git/GitHub boundary

- OpenCode uses per-agent permissions. CTO Bash rules are ordered broad-first and narrow-last (`*` denies, then direct `git *` and `gh *` allow); Developer Bash is completely denied.
- Claude Code has no session-wide `git` or `gh` allow. Its project `PreToolUse` Bash hook reads documented `agent_type` and `tool_input.command`, permits only direct CTO `git`/`gh`, and denies every other Bash attempt, including all Developer Bash. The Claude Developer definition also omits the Bash tool.
- Claude Code settings hooks receive `agent_type` for spawned subagents, not for the main session. Consequently, `claude --agent tch-cto` used directly as the main session fails closed for Bash; control-plane work runs through the `tch-cto` subagent.
- Agents never execute Gradle/npm/test/compiler/linter/app/server/Docker/simulator/device/Terraform validation or run commands. Engineering validation is static `Read`/`Grep`/`Glob`/diff review; executable evidence is human-in-the-loop. Managed permission deny/ask rules still take precedence over a hook allow. Full behavior, human-only test payloads, references, and residual limits are in [`.claude/hooks/README.md`](.claude/hooks/README.md).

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

- All future operational Issues live in `Arzov/arz-org` and remain canonical. Exactly one private organization Project, `Arzov Work`, may index only those Issues through exactly one table view named `Portfolio`; the visible columns are exactly Title, Assignees, Status, Scope, Department, Priority, and Target Date, and Scope options are exactly ORG, ARZ, and STG.
- An initiative has direct executable children only. Executing repositories reference the central child; only a `work:final` PR may close it.
- Issues own bodies, lifecycle, ownership, hierarchy, dependencies, acceptance, approvals, blockers, and evidence. The Project must not duplicate those records, and conflicts resolve to the Issue.
- The Project has one DATE `Target Date` for intended acceptance verification/Issue closure. Every initial date and retarget is human-approved and recorded in the Issue timeline; it never changes state automatically.
- Done/cancelled, closure, cancellation, and reopen remain exact human gates. Leaves submit evidence only; routine Growth planning defaults to one central Issue artifact, table, or attachment with no branch. Durable artifacts use one versioned Markdown or CSV file in an approved project repository, with a branch only when that file changes. Neither path authorizes publication, spend, outreach, or scaling.
- Features use `spec.md` (CEO) → `plan.md`/`tasks.md` (CTO) → leaf execution → leader fan-in. Every specification uses an applicable `.ai/specs/` root: company specifications route to `.ai/specs/org-{feature}/`, ordinary project specifications route to `projects/{project}/.ai/specs/{scope-code}-{feature}/`, completed company records live under `.ai/specs/history/`, and optional project history remains under the same project `.ai/specs/history/`. Legacy `projects/{project}/specs/` directories must not exist.
- A project skill may live at `projects/{project}/.opencode/skills/{scope-code}-{capability}/` only for genuine project context — this path intentionally keeps the `.opencode/` name even though project `specs/`/`knowledge/` moved to `.ai/`, because OpenCode's own skill auto-discovery only recognizes the literal `.opencode/skills/`/`.claude/skills/`/`.agents/skills/` directory names at any nesting level. Each approved stable skill folder is registered explicitly in runtime discovery; parent project skill roots are never scanned, and no project path is registered while no stable project skill exists. Generated candidates remain quarantined and non-discoverable.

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
- Validation: `V0`/`V1` are agent-static; `V2` is a targeted README command recipe plus human output; `V3` is a full README recipe plus human/CI output.
- Executable changes use test-first human-in-the-loop TDD. Clean ≥95% line, branch, and function coverage is a gate only with fresh human/CI evidence; missing `V2`/`V3` output remains unverified unless explicitly waived by the human at closure with residual risk recorded.
- Code, comments, runtime configuration, and engineering evidence are English-only.

## Documentation

- [`docs/AGENTS.md`](docs/AGENTS.md) — exact graph, permissions, envelopes, and fan-in.
- [`docs/SKILLS.md`](docs/SKILLS.md) — global and project skill discovery, and sensing/adding skills.
- [Arzov way of working](docs/operations/way-of-working.md) — operator request-to-closure flow, planning checklist, human gates, and code/Growth examples.
- [Canonical work management](.ai/skills/work-management/references/work-management.md) — complete planning, lifecycle, Target Date, evidence, branch, closure, cancellation, and reopen contract.
- [GitHub CLI operations](docs/operations/github-cli.md) — dependency, authority model, and common operations.
- [Central work tracking](.ai/skills/core/references/work-tracking.md) — taxonomy, hierarchy, ownership, and PR linkage.
- [`Arzov Work` Project setup](docs/operations/github-project-preview.md) — target configuration and GitHub UI setup for the portfolio Project.
- [GitFlow control plane](.ai/skills/tch-cto-playbook/references/gitflow-guide.md) — canonical CTO runbook and policy for later Actions/ruleset work.
- [Hexagonal architecture](.ai/skills/tch-cto-playbook/references/hexagon-architecture.md) — Technology code structure.
- [Legacy configuration removal](docs/operations/legacy-config-removal.md) — evidence, impact, and rollback.
