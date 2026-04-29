# Arzov Multi-Agent System

## Overview

8 agents organized by function and responsibility. All communication via `task(subagent_type="...", ...)`.

## Agents

| Agent | Prefix | Function | Model | Type |
|:---|:---:|:---|:---:|:---:|
| `org-ceo` | `org` | Strategic orchestration | gpt-5-nano | primary |
| `org-analyzer` | `org` | Investigation + Planning | gpt-5-nano | subagent |
| `tch-cto` | `tch` | Architecture + Coordination | gpt-5-nano | subagent |
| `tch-developer` | `tch` | Coding (BE/FE/Full-stack) | sonnet-4-6 | subagent |
| `tch-developer-fast` | `tch` | Simple coding tasks | haiku-4-5 | subagent |
| `tch-auditor` | `tch` | Architectural audit | gpt-5-nano | subagent |
| `tch-auditor-coder` | `tch` | Code review | sonnet-4-6 | subagent |
| `tch-cto-review` | `tch` | Architectural review | gpt-5-nano | subagent |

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

### GPT-5-NANO (5 agents)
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
skills/
├── core/                         (shared reference — no prefix)
├── org-ceo-playbook/
├── org-analyzer-playbook/
├── tch-cto-playbook/
├── tch-developer-playbook/
├── tch-auditor-playbook/
├── tch-ktor-patterns/            (granular — loaded by tch-developer)
├── tch-mongo-patterns/
├── tch-compose-patterns/
├── tch-koin-patterns/
├── tch-git-commit/
├── tch-pr-review/
└── tch-testing-strategy/
```

## Delegation Rules

### CEO delegates to CTO
```python
task(subagent_type="tch-cto", prompt="...")
```

### CTO delegates to Developers or Analyzer
```python
task(subagent_type="tch-developer", prompt="...")
task(subagent_type="org-analyzer", prompt="...")
task(subagent_type="tch-auditor", prompt="...")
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
> **Nomenclature reference:** See `AGENTS_NOMENCLATURE_FINAL.md` for decision history and rationale.
