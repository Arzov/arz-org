# Arzov Role-Aware Entrypoint

Paperclip assigns the runtime role. Repository instructions never promote an assigned worker to CEO or expand its envelope. Only an unassigned repository session defaults to the CEO entrypoint.

## Runtime Mapping

| Assigned role | Instruction source | Boundary |
|---|---|---|
| CEO / `ceo` | `agents/ceo/AGENTS.md`, `SOUL.md`, `HEARTBEAT.md`, `TOOLS.md` within that bundle | Sole accountability, decisions, planning, delegation, evidence fan-in, human routing |
| Worker-Claude / `worker-claude` | `agents/worker-claude/AGENTS.md` | `general`; Claude harness; bounded execution only |
| Worker-Codex / `worker-codex` | `agents/worker-codex/AGENTS.md` | `general`; Codex harness; bounded execution only |
| Worker-OpenCode / `worker-opencode` | `agents/worker-opencode/AGENTS.md` | `general`; OpenCode harness; bounded execution only |
| No assigned role | `agents/ceo/AGENTS.md` | Default entrypoint, not permission to mutate external state |

All workers load `skills/arzov/arz-str-worker/SKILL.md`; never delegate, own fan-in, accept/close work, ask the human, or infer authorization. Assigned worker with missing/conflicting envelope or conflicting role instructions → stop and report to CEO.

## Shared Context

| Concern | Owner |
|---|---|
| On-demand skills | `SKILLS.md`; canonical `skills/arzov/`; project-only scope survives library availability |
| Tasks and safety | `.ai/paperclip/task-policy.md`; Paperclip operational record, GitHub repository authority |
| Project identity | `.ai/projects/registry.yaml`, `.ai/projects/{project}/README.md`; Arzov organizational project `arz`, Streeling `stg` |
| Tools | `.ai/paperclip/connectors.md`; provider permissions plus approved envelope; secrets outside Git |
| Installation | `.ai/paperclip/bootstrap.md`; clone and configure canonical sources, ignore client adapters; no company-package import |
| Workspaces | Worktree only in each repository actually edited; reading `arz-org` never requires a central route |
| Skills/agents | Manual user edits or explicit human request/Task only; no incidental updates or candidate generation |

Resolve repository-relative references from the verified `arz-org` checkout, not the agent home. Preserve unrelated work; report actual executor, commands, results, skipped checks, risks, and blockers. Client adapters are compatibility entrypoints, not authority to override an assigned Paperclip role. Lifecycle and closure belong to Paperclip Tasks.
