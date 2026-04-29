# Arzov Multi-Agent System

## Overview

8 agents organized by function and responsibility. All communication via `task(subagent_type="...", ...)`.

## Agent Hierarchy

```
                         ┌──────────────────┐
                         │   org-ceo        │
                         │   (Primary)      │
                         └────────┬─────────┘
                                  │
                  ┌───────────────┼───────────────┐
                  │               │               │
        ┌─────────▼──────┐  ┌─────▼──────┐  ┌────▼───────────┐
        │  org-analyzer  │  │  tch-cto   │  │  (Future: dsg, │
        │  Investigation │  │ Orchestrate│  │   fin, grw,    │
        │     Planning   │  │            │  │   leg, sty)    │
        └────────────────┘  └─────┬──────┘  └────────────────┘
                                  │
                  ┌───────────────┼───────────────┬───────────────┐
                  │               │               │               │
        ┌─────────▼──────┐  ┌─────▼───────┐  ┌────▼───────────┐  ┌──▼──────────────┐
        │ tch-developer  │  │ tch-auditor │  │ tch-auditor    │  │ tch-cto-review  │
        │  Coding (BE/FE)│  │  Audit arch │  │ -coder         │  │  Arch review    │
        │                │  │             │  │ Code review    │  │                 │
        └────────────────┘  └─────────────┘  └────────────────┘  └─────────────────┘
        
        ┌─────────────────────────────────────────────────────────────────┐
        │ tch-developer-fast: Simple tasks, speed critical (Fast lane)    │
        └─────────────────────────────────────────────────────────────────┘
```

## Agents

| Agent | Prefix | Function | Model | Type |
|:---|:---:|:---|:---:|:---:|
| `org-ceo` | `org` | Strategic orchestration | hy3-preview-free | primary |
| `org-analyzer` | `org` | Investigation + Planning | hy3-preview-free | subagent |
| `tch-cto` | `tch` | Architecture + Coordination | hy3-preview-free | subagent |
| `tch-developer` | `tch` | Coding (BE/FE/Full-stack) | sonnet-4-6 | subagent |
| `tch-developer-fast` | `tch` | Simple coding tasks | haiku-4-5 | subagent |
| `tch-auditor` | `tch` | Architectural audit | hy3-preview-free | subagent |
| `tch-auditor-coder` | `tch` | Code review | sonnet-4-6 | subagent |
| `tch-cto-review` | `tch` | Architectural review | hy3-preview-free | subagent |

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

### HY3-preview-free (5 agents)
Thinking, planning, reasoning, architectural review:
- org-ceo, org-analyzer, tch-cto, tch-auditor, tch-cto-review

### Sonnet-4-6 (2 agents)
Code generation, implementation, code review:
- tch-developer, tch-auditor-coder

### Haiku-4-5 (1 agent)
Simple tasks, speed critical:
- tch-developer-fast

## Usage Examples

CEO → CTO:
```python
task(subagent_type="tch-cto", prompt="Diseña arquitectura para pagos")
```

CTO → Developer (Backend or Frontend):
```python
task(subagent_type="tch-developer", prompt="Implementa POST /users en stg-api")
```

CTO → Developer (Fast lane):
```python
task(subagent_type="tch-developer-fast", prompt="Renombra variable en RouteX")
```

CTO → Analyzer (Investigation):
```python
task(subagent_type="org-analyzer", prompt="Analiza stg-api, plan para webhooks")
```

CTO → Auditor (Risk assessment):
```python
task(subagent_type="tch-auditor", prompt="Audita: ¿es segura esta arquitectura?")
```

CTO → Auditor-Coder (Code review):
```python
task(subagent_type="tch-auditor-coder", prompt="Revisa PR #42 — ¿bugs o anti-patterns?")
```

## Skills & Playbooks

Each agent loads its playbook at runtime. Skills are organized by department prefix + granular by function:

```
.opencode/skills/
├── core/                         (shared reference — no prefix)
├── org-ceo-playbook/             (CEO strategic orchestration)
├── org-analyzer-playbook/        (Analysis & investigation)
├── tch-cto-playbook/             (Architecture & coordination)
├── tch-developer-playbook/       (BE/FE implementation)
└── tch-auditor-playbook/         (Architectural audit & review)
```

See [`SKILLS.md`](./SKILLS.md) for details on each skill and agent assignments.

## Delegation Rules

### CEO delegates to CTO and Analyzer
```python
task(subagent_type="tch-cto", prompt="...")
task(subagent_type="org-analyzer", prompt="...")
```

### CTO delegates to Developers, Auditors, or Analyzer
```python
task(subagent_type="tch-developer", prompt="...")
task(subagent_type="tch-developer-fast", prompt="...")
task(subagent_type="org-analyzer", prompt="...")
task(subagent_type="tch-auditor", prompt="...")
task(subagent_type="tch-auditor-coder", prompt="...")
task(subagent_type="tch-cto-review", prompt="...")
```

### Developer never delegates
Permission: `task: deny`

## Future Expansion

When adding agents for other departments (Design, Finance, Growth, Legal, Strategy), follow the naming convention:

- `dsg-ux` (Design → UX specialist)
- `fin-analyst` (Finance → Analyst)
- etc.

---

> **Configuration:** All agent definitions in `.opencode/agents/`. All playbooks in `.opencode/skills/`.
