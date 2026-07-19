# Arzov Workspace

Arzov's workspace coordinates company strategy, Technology execution, and Growth acquisition through [OpenCode](https://opencode.ai) and Spec-Driven Development (SDD).

## Runtime

Root [`opencode.json`](opencode.json) is the reproducible runtime entrypoint. It selects `org-ceo`, permits two delegation levels, disables session sharing, registers only the approved Arzov project-skill path, and protects credentials, signing material, release artifacts, `.git`, and the credentials repository. The published schema requires an OpenCode release that supports `subagent_depth`; use OpenCode 1.18.3 or newer.

Quit and restart OpenCode after changing runtime, agent, or skill files; configuration is loaded only at startup.

### Operator Dependencies

- OpenCode 1.18.3 or newer.
- GitHub CLI (`gh`) 2.x for user-authorized repository and central-Issue operations. Authentication is operator-managed; agents may check status but never request or print a token.

GitHub mutations are not implied by installation or authentication. Only the CTO may execute the narrow `github-operations` command surface after exact user authorization, reviewed preview, confirmation, and runtime `ask` approval.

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

- All future operational Issues live in `Arzov/arz-workspace`; there is no GitHub Project. Agent policy does not create or mutate them.
- An initiative has direct executable children only. Executing repositories reference the central child; only a `work:final` PR may close it.
- Features use `spec.md` (CEO) → `plan.md`/`tasks.md` (CTO) → leaf execution → leader fan-in.
- Project skills live at `projects/{project}/.opencode/skills/{project-code}-{capability}/`; generated candidates remain quarantined outside discovery.

## Canonical Terminology

- Permanent product branches: `main`, `dev`.
- Temporary prefixes: `feat`, `fix`, `chore`, `rel`, `hfx`, `backport`.
- Environments: exactly LOC, DEV, and PRD. LOC is exclusively local execution and is never provisioned, deployed, or managed by CI/infrastructure. CI/infrastructure manages only DEV and PRD: development prereleases → DEV; release candidates and final releases → PRD.
- Validation: `V0` no-run, `V1` targeted static, `V2` targeted build/test, `V3` full verification.
- Executable changes use TDD and clean ≥95% line, branch, and function coverage.
- Code, comments, runtime configuration, and engineering evidence are English-only.

## Future Local Canvas

The approved future Canvas location is `apps/canvas/`; this agent-layer contract does not create application code. Its required behavior is local and read-only: GitHub → Canvas, loopback binding, server-only read credential, token-free snapshot state, visible stale/offline status, malformed-item isolation, and no hosting, telemetry, remote database, mutation, or deployment.

## Documentation

- [`docs/AGENTS.md`](docs/AGENTS.md) — exact graph, permissions, envelopes, and fan-in.
- [`docs/SKILLS.md`](docs/SKILLS.md) — global/project/candidate discovery and promotion.
- [GitHub CLI operations](docs/operations/github-cli.md) — required dependency, role permissions, and narrow authorization boundary.
- [Central work tracking](.opencode/skills/core/references/work-tracking.md) — intended taxonomy, hierarchy, ownership, and PR linkage.
- [Future GitFlow](.opencode/skills/tch-cto-playbook/references/gitflow-guide.md) — canonical agent policy for later Actions/ruleset work.
- [Future local Canvas](docs/operations/canvas.md) — local-only read/security/cache contract without application code.
- [Hexagonal architecture](.opencode/skills/tch-cto-playbook/references/hexagon-architecture.md) — Technology code structure.
- [Legacy configuration removal](docs/operations/legacy-config-removal.md) — evidence, impact, and rollback.
