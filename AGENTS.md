# Agent Runtime

Arzov uses one accountable agent and one optional non-delegating worker definition in both OpenCode and Claude.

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
| Claude | `CLAUDE.md` | `.claude/agents/org-worker.md` | project settings allow `Agent(org-worker)` and deny general built-ins; worker has no `Agent` tool |

Provider-owned internal helpers may still exist. They are not Arzov roles and are not authorized as destinations for company work.

## Accountability

- The CEO owns every decision, work plan, skill selection, frozen contract, fan-in, and recommendation to the human approver.
- Departments `TCH` and `GRW` are classification values, not agent identities.
- The worker receives only complete envelopes and may investigate, plan, test, implement, validate, or review within them.
- Multiple invocations of the same worker may run concurrently only when writes, external state, decisions, and dependencies are independent.
- Task start creates minimal Issue/Project items and central/known-child routes before clarification. Safe kickoff/planning/test waves start automatically; production waits for the Planning Gate and overlapping implementation serializes.
- The worker never delegates, asks the human, changes lifecycle, accepts work, or infers permission for merge, deployment, publication, spend, outreach, or destructive cleanup.

## Quality

- The CEO maps executable acceptance to tests and writes those tests before production implementation.
- Test paths freeze before production implementation is delegated.
- The same CEO may complete both phases; this is phase separation, not an independent organizational review.
- A fresh worker context may perform bounded review, but the CEO remains the fan-in owner and reports the actual reviewer truthfully.
- Purely declarative artifacts use applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence instead of separate executable tests.

## Google Cloud Operations

- Use the active working user's native `gcloud` authentication for investigation. A service account is allowed only for a user-identified bounded test; never expose or persist its credentials.
- DEV is the normal working environment. PRD reads use authorized user permissions; notify the human and obtain exact explicit authorization before a PRD mutation, then execute the bounded authorized action if Google Cloud permits it.
- The canonical policy is `.ai/skills/core/references/standards.md` → *Google Cloud Operator Authentication*.

## Skills

Agent prompts stay thin. Capability knowledge loads on demand from `technology`, `engineering-quality`, `growth`, `social-acquisition`, `content-planning`, company workflow skills, and approved project skills. Canonical content lives under `.ai/skills/`; `.opencode/skills/` and `.claude/skills/` are runtime stubs.
