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

| Agent | Prefix | Function | Model | Type |
|:---|:---:|:---|:---:|:---:|
| `org-ceo` | `org` | Strategic orchestration, mission alignment, delegation to CTO | sonnet-4-6 | primary |
| `tch-cto` | `tch` | Architecture, repos, CI/CD, investigation, adversarial review, code review | sonnet-4-6 | subagent |
| `tch-developer` | `tch` | Coding (Ktor BE + KMP/Compose FE + full-stack + simple/fast tasks) | sonnet-4-6 | subagent |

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

## Model Assignment

All agents use **`opencode/claude-sonnet-4-6`** — single unified model.

## Capabilities Absorbed

The system was simplified from 8 agents to 3. The capabilities that previously had dedicated agents are now absorbed as follows:

| Former agent | Capability | New owner |
|---|---|---|
| `org-analyzer` | Codebase investigation + atomized planning | `tch-cto` — see `tch-cto-playbook` → *Investigation Methodology* |
| `tch-auditor` | Adversarial architectural review, risk assessment | `tch-cto` — see `tch-cto-playbook` → *Adversarial Review* |
| `tch-auditor-coder` | Code review of PRs / diffs | `tch-cto` (architectural diffs) or `tch-developer` (mechanical diffs) — see `tch-cto-playbook` → *Code Review* |
| `tch-cto-review` | Architectural sanity check | `tch-cto` (self-review) |
| `tch-developer-fast` | Simple, fast coding tasks | `tch-developer` (same agent) |

## Usage Examples

CEO → CTO:
```python
task(subagent_type="tch-cto", prompt="Diseña arquitectura para pagos")
```

CTO → Developer (BE / FE / full-stack / simple):
```python
task(subagent_type="tch-developer", prompt="Implementa POST /users en stg-api")
task(subagent_type="tch-developer", prompt="Renombra variable en RouteX")
```

Continue an existing developer session:
```python
task(subagent_type="tch-developer", task_id="{id}", prompt="Fix coverage gap in AuthUseCase")
```

## Skills & Playbooks

```
.opencode/skills/
├── core/                         (shared reference — no prefix)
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

---

> **Configuration:** All agent definitions in `.opencode/agents/`. All playbooks in `.opencode/skills/`.
