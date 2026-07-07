# Arzov Skills & Playbooks

## Overview

Playbooks contain role-specific instructions, decision frameworks, and best practices. Each agent loads its designated skill(s) at runtime.

## Active Skills

| Skill | Agents | Purpose | Location |
|-------|--------|---------|----------|
| **core** | (reference) | Shared transversal standards (mission, vision, decision filters, response format, language standard) | `.opencode/skills/core/` |
| **sdd** | all | Spec-Driven Development workflow: spec → plan → tasks lifecycle, gates, ownership per role, artifact templates | `.opencode/skills/sdd/` |
| **org-ceo-playbook** | org-ceo | Strategic orchestration, mission alignment, delegation rules, advisory consultation, 6-dept framework | `.opencode/skills/org-ceo-playbook/` |
| **tch-cto-playbook** | tch-cto | Architecture decisions, repo patterns, CI/CD, engineering standards, hexagonal architecture, GitFlow, code examples, investigation methodology, adversarial review, code review | `.opencode/skills/tch-cto-playbook/` |
| **tch-developer-playbook** | tch-developer | Hexagonal layers (ui→app→core→infra), BE/FE patterns, testing strategy | `.opencode/skills/tch-developer-playbook/` |

## Skill Structure

```
.opencode/skills/
├── core/
│   ├── SKILL.md                              # Skill definition
│   └── references/
│       └── standards.md                      # Transversal standards (mission, vision, filters)
│
├── sdd/
│   └── SKILL.md                              # SDD workflow + spec/plan/tasks templates
│
├── org-ceo-playbook/
│   └── SKILL.md                              # CEO role definition
│
├── tch-cto-playbook/
│   ├── SKILL.md                              # CTO role definition (incl. investigation + adversarial review + code review)
│   ├── references/
│   │   ├── engineering-standards.md          # Engineering non-negotiables + required tools
│   │   ├── hexagon-architecture.md           # Hexagonal/DDD patterns
│   │   └── gitflow-guide.md                  # GitFlow standards
│   └── examples/                             # Code examples (ktor, koin, mongo, compose)
│
└── tch-developer-playbook/
    └── SKILL.md                              # Developer role definition (BE + FE)
```

## Agent → Skill Mapping

### org-ceo
- **Primary:** `org-ceo-playbook`
- **Reference:** `core`, `sdd` (owns `spec.md`)

### tch-cto
- **Primary:** `tch-cto-playbook`
- **Reference:** `core`, `sdd` (owns `plan.md` + `tasks.md`)

### tch-developer
- **Primary:** `tch-developer-playbook`
- **Reference:** `core`, `sdd` (executes `tasks.md`), `tch-cto-playbook` (architecture + examples)

## How Skills Work

1. **Skill Loading:** When an agent is invoked, its designated playbook(s) are automatically loaded into context
2. **Reference Material:** The `core` skill provides common standards, patterns, and decision frameworks
3. **Role-Specific Rules:** Each playbook defines decision-making criteria specific to that role

## Playbook Contents

### sdd
- Lifecycle: `spec.md` (CEO) → `plan.md` + `tasks.md` (CTO) → implementation (Developer)
- Gates between stages; artifacts live at `projects/{project}/specs/{feature-slug}/`
- Templates for all three artifacts
- Scope exception: fixes/chores skip SDD, features never do

### org-ceo-playbook
- Mission alignment (entertain/connect/transcend)
- 6-department framework (org, tch, dsg, fin, grw, leg)
- Delegation patterns (CEO → CTO only)
- Advisory consultation (`CONSULT ONLY` prefix — technical input without execution)
- Feature flow via SDD (`spec.md` ownership)
- Strategic decision criteria

### tch-cto-playbook
- Architecture decision frameworks
- Repo naming and organization
- CI/CD standards (GitHub Actions)
- Engineering standards (non-negotiables, required tools)
- Hexagonal/DDD architecture references
- GitFlow guides and standards
- Code examples (BE/FE reference implementations)
- Secrets and configuration management
- API routing standards (domain context, kebab-case)
- Technical debt documentation (`TODO(category):` inline)
- i18n strategy (3 layers: compose-resources, BE error codes, FE translator)
- **Investigation Methodology** (absorbed from former `org-analyzer-playbook`) — when and how to investigate before delegating
- **Adversarial Review** (absorbed from former `tch-auditor-playbook`) — when and how to apply adversarial lens for high-risk decisions
- **Code Review** — criteria for when CTO reviews vs delegates to Developer

### tch-developer-playbook
- Hexagonal/DDD layer patterns
- Backend (Ktor) patterns: routes, use cases, MongoDB repositories, Koin DI, auth
- Frontend (Compose/KMP) patterns: screens, state management, remote repositories
- Accessibility (WCAG 2.1 AA), responsive design
- Testing and coverage standards (≥95% BE, ≥80% FE UI logic)
- Backend + Frontend report templates

## Accessing Skill Content

To reference skill content in your agent prompts or decision-making:

```python
# Load CTO playbook for an architectural task
task(subagent_type="tch-cto", prompt="Using tch-cto-playbook, review: ...")

# Reference architecture standards from a developer task
task(subagent_type="tch-developer", prompt="Following tch-cto-playbook/references/hexagon-architecture.md, ...")
```

---

> **Configuration:** Skills are defined in `.opencode/skills/{skill-name}/SKILL.md`
> **See also:** [`AGENTS.md`](./AGENTS.md) for agent hierarchy and delegation rules.
