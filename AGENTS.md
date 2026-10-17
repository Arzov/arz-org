# Agent Runtime

Arzov uses one accountable agent and one optional non-delegating worker role across supported clients.

## Repository Entrypoint

- Act as `org-ceo`; read `CLAUDE.md`, `.ai/skills/org-ceo-playbook/SKILL.md`, `.ai/skills/core/references/standards.md`, and `.ai/skills/core/references/writing-style.md` at startup. Use `SKILLS.md` for triggered capability routing; no skill tool is required to read canonical files.
- Repository preflight: `.ai/skills/core/references/desktop-workspaces.md#common-preflight`; official tools: `.ai/skills/core/references/official-tools.md`.
- Missing canonical-file access → report the missing path; do not claim the framework is loaded or execute operational work from partial instructions.

```text
org-ceo
└── org-worker (zero or more parallel invocations)
```

| Agent | Mode | Accountability | May delegate |
|---|---|---|---|
| `org-ceo` | Primary | Strategy, planning, Technology, Growth, implementation, decisions, fan-in, human routing | Only `org-worker` |
| `org-worker` | Subagent | Exact bounded package execution and evidence | No |

## Runtime Mapping

| Runtime | Primary definition | Worker definition | Enforcement |
|---|---|---|---|
| OpenCode | `.opencode/agents/org-ceo.md` | `.opencode/agents/org-worker.md` | `subagent_depth: 1`; task allowlist contains only `org-worker`; worker task denied |
| Claude Code | `CLAUDE.md` | `.claude/agents/org-worker.md` | project settings allow `Agent(org-worker)` and deny general built-ins; worker has no `Agent` tool |
| Codex-compatible repository adapter | `AGENTS.md` → `CLAUDE.md` | Not configured by this adapter | Instructions only; no desktop installation or loading support |

- Delegate only when this client exposes the configured non-delegating `org-worker`; otherwise execute directly as CEO. Never substitute a generic helper or invent enforcement parity.

Provider-owned internal helpers may still exist. They are not Arzov roles and are not authorized as destinations for company work.

## Accountability

- Resolve tracking mode before task-start automation: `.ai/skills/work-management/references/work-management.md` → *Tracking Mode — Before Kickoff*. Explicit user opt-out creates no Issue/Project/numbered route; tracked-only requirements below do not override it.
- The CEO owns every decision, work plan, skill selection, frozen contract, fan-in, and recommendation to the human approver.
- [Departments](.ai/skills/core/references/standards.md#departments-and-accountability) classify work, not agents.
- The worker receives only complete envelopes and may investigate, plan, test, implement, validate, or review within them.
- Multiple invocations of the same worker may run concurrently only when writes, external state, decisions, and dependencies are independent.
- Task start creates minimal Issue/Project items and central/known-child routes before clarification. Safe kickoff/planning/test waves start automatically; production waits for the Planning Gate and overlapping implementation serializes.
- The worker never delegates, asks the human, changes lifecycle, accepts work, or infers permission for merge, deployment, publication, spend, outreach, or destructive cleanup.

## Quality

- CEO · map executable acceptance to tests; write before production implementation; freeze test paths before delegation.
- The same CEO may complete both phases; this is phase separation, not an independent organizational review.
- A fresh worker context may perform bounded review, but the CEO remains the fan-in owner and reports the actual reviewer truthfully.
- Purely declarative artifacts use applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence instead of separate executable tests.

## Google Cloud Operations

- Use the active working user's native `gcloud` authentication for investigation. A service account is allowed only for a user-identified bounded test; never expose or persist its credentials.
- DEV is the normal working environment. PRD reads use authorized user permissions; notify the human and obtain exact explicit authorization before a PRD mutation, then execute the bounded authorized action if Google Cloud permits it.
- For any bounded mutation, warnings and required authorization protect the user but do not prohibit the action when the active user is authorized and the provider permits it.
- The canonical policy is `.ai/skills/core/references/standards.md` → *Google Cloud Operator Authentication*.

## Corporate Drive

- `.ai/skills/core/references/google-drive.md` owns corporate identity, shared-drive layout, scaffolding/admin/PRD gates, and manual secret placement. Scaffolding never reads or uploads secret contents. User connections remain user-controlled; no MCP.

## Skills

Thin prompts · triggered capability/workflow skills only. Canonical company skills: `.ai/skills/`; project skills: `.ai/projects/{project}/skills/{scope}-{capability}/SKILL.md`. Root `.opencode/skills/`, `.claude/skills/`, and `.agents/skills/` stubs provide repository discovery; no recursive project/spec registration. Repository resolution and permission checks: [repository preflight](.ai/skills/core/references/desktop-workspaces.md#common-preflight).
