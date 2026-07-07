# Arzov Multi-Agent System

## Overview

3 agents organized by function and responsibility. All communication via `task(subagent_type="...", ...)`.

## Agent Hierarchy

```
        ┌──────────────────┐
        │     org-ceo      │
        │     (Primary)    │
        └────────┬─────────┘
                 │
        ┌────────▼─────────┐
        │     tch-cto      │
        │  (Architecture +  │
        │   Investigation + │
        │   Adversarial    │
        │   Review)        │
        └────────┬─────────┘
                 │
        ┌────────▼─────────┐
        │  tch-developer   │
        │  Coding (BE/FE/  │
        │   full-stack)    │
        └──────────────────┘
```

## Agents

| Agent | Prefix | Function | Type | Model |
|:---|:---:|:---|:---:|:---|
| `org-ceo` | `org` | Strategic orchestration, mission alignment, spec ownership (SDD), delegation to CTO | primary | `openai/gpt-5.5` |
| `tch-cto` | `tch` | Architecture, repos, CI/CD, investigation, adversarial review, code review, plan/tasks (SDD) | subagent | `github-copilot/claude-sonnet-5` |
| `tch-developer` | `tch` | Coding (Ktor BE + KMP/Compose FE + full-stack + simple/fast tasks), executes tasks.md (SDD) | subagent | `github-copilot/claude-sonnet-4.6` |

**Model rationale:** CEO uses a deep-reasoning model for planning; CTO and Developer use Copilot subscription models (no pay-per-use). Avoid `opencode/*` (Zen) models — they bill per use.

## Naming Convention

`{prefix}-{role}[-{variant}]`

Prefixes by department:
- `org`: Transversal (Organization)
- `tch`: Tech
- `dsg`: Design (future)
- `fin`: Finance (future)
- `grw`: Growth (future)
- `leg`: Legal (future)
- `sty`: Strategy (future)

## Capabilities Absorbed

The system was simplified from 8 agents to 3. The capabilities that previously had dedicated agents are now absorbed as follows:

| Former agent | Capability | New owner |
|---|---|---|
| `org-analyzer` | Codebase investigation + atomized planning | `tch-cto` — see `tch-cto-playbook` → *Investigation Methodology* |
| `tch-auditor` | Adversarial architectural review, risk assessment | `tch-cto` — see `tch-cto-playbook` → *Adversarial Review* |
| `tch-auditor-coder` | Code review of PRs / diffs | `tch-cto` (architectural diffs) or `tch-developer` (mechanical diffs) — see `tch-cto-playbook` → *Code Review* |
| `tch-cto-review` | Architectural sanity check | `tch-cto` (self-review) |
| `tch-developer-fast` | Simple, fast coding tasks | `tch-developer` (same agent) |

## Feature Flow (SDD)

Features follow **Spec-Driven Development** — three persistent artifacts before any code, at `projects/{project}/specs/{feature-slug}/`. Full workflow and templates: `.opencode/skills/sdd/SKILL.md`.

```
spec.md (CEO) → plan.md + tasks.md (CTO) → implementation (Developer) → review (CTO) → done (CEO)
```

Bug fixes and chores skip SDD; features never do.

## Usage Examples

CEO → CTO (feature, after spec approval):
```python
task(subagent_type="tch-cto", prompt="Spec approved at projects/{project}/specs/{slug}/spec.md — produce plan and tasks")
```

CEO → CTO (advisory consultation, no execution):
```python
task(subagent_type="tch-cto", prompt="CONSULT ONLY (no implementation): feasibility of real-time notifications in stg-app?")
```

CTO → Developer (feature / fix / simple):
```python
task(subagent_type="tch-developer", prompt="Execute tasks.md at projects/{project}/specs/{slug}/ — repo stg-api")
task(subagent_type="tch-developer", prompt="Rename variable in RouteX")
```

Continue an existing developer session:
```python
task(subagent_type="tch-developer", task_id="{id}", prompt="Fix coverage gap in AuthUseCase")
```

## Skills & Playbooks

```
.opencode/skills/
├── core/                         (shared reference — no prefix)
├── sdd/                          (Spec-Driven Development workflow — all agents)
├── org-ceo-playbook/             (CEO strategic orchestration)
├── tch-cto-playbook/             (Architecture + investigation + adversarial review + code review)
└── tch-developer-playbook/       (BE/FE implementation)
```

See [`SKILLS.md`](./SKILLS.md) for details on each skill and agent assignments.

## Delegation Rules

### CEO delegates only to CTO
```python
task(subagent_type="tch-cto", prompt="...")
```
CEO never calls `tch-developer` directly.
For technical questions during conversation, the CEO uses the `CONSULT ONLY (no implementation):` prefix — the CTO answers with analysis only (no code, no delegation).

### CTO delegates only to Developer
```python
task(subagent_type="tch-developer", prompt="...")
```
Investigation and adversarial review are CTO responsibilities — not delegated.

### Developer never delegates
Permission: `task: deny`

## Future Expansion

When adding agents for other departments (Design, Finance, Growth, Legal, Strategy), follow the naming convention:

- `dsg-ux` (Design → UX specialist)
- `fin-analyst` (Finance → Analyst)
- etc.

## Claude Code Mirror

The same system is usable from Claude Code via `.claude/` at the workspace root:

- **Agents:** `.claude/agents/{org-ceo,tch-cto,tch-developer}.md` — adapted copies (Claude Code frontmatter). Models map to Claude tiers: CEO/CTO → `opus`, Developer → `sonnet` (Claude Code cannot run OpenAI/Copilot models).
- **Skills:** `.claude/skills/*` — **symlinks** to `.opencode/skills/*`. Edit skills only in `.opencode/skills/`; the mirror updates automatically.

**Key difference:** Claude Code subagents cannot spawn other subagents, so the CEO → CTO → Developer chain is orchestrated by the main conversation, handing off through the SDD artifacts on disk (`spec.md` → `plan.md`/`tasks.md` → implementation). Each agent ends its response saying which agent to invoke next.

---

> **Configuration:** Source of truth in `.opencode/agents/` and `.opencode/skills/`. Claude Code mirror in `.claude/` (agents adapted, skills symlinked).
