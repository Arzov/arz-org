# Arzov Skills & Playbooks

## Overview

Playbooks contain role-specific instructions, decision frameworks, and best practices. Each agent loads its designated skill(s) at runtime.

## Active Skills

| Skill | Agents | Purpose | Location |
|-------|--------|---------|----------|
| **core** | (reference) | Shared transversal standards (mission, vision, decision filters, response format, language standard) | `.opencode/skills/core/` |
| **org-ceo-playbook** | org-ceo | Strategic orchestration, mission alignment, delegation rules, 6-dept framework | `.opencode/skills/org-ceo-playbook/` |
| **org-analyzer-playbook** | org-analyzer | Investigation methodology, planning frameworks, codebase analysis workflows | `.opencode/skills/org-analyzer-playbook/` |
| **tch-cto-playbook** | tch-cto | Architecture decisions, repo patterns, CI/CD standards, engineering standards, hexagonal architecture, GitFlow guides, code examples | `.opencode/skills/tch-cto-playbook/` |
| **tch-developer-playbook** | tch-developer, tch-developer-fast | Hexagonal layers (ui→app→core→infra), BE/FE patterns, Git workflows, testing strategy | `.opencode/skills/tch-developer-playbook/` |
| **tch-auditor-playbook** | tch-auditor, tch-auditor-coder | Code review methodology, architectural audit, security assessment, best practices | `.opencode/skills/tch-auditor-playbook/` |

## Skill Structure

```
.opencode/skills/
├── core/
│   ├── SKILL.md                              # Skill definition
│   └── references/
│       └── standards.md                      # Transversal standards (mission, vision, filters)
│
├── org-ceo-playbook/
│   ├── SKILL.md                              # CEO role definition
│   └── [content]/
│
├── org-analyzer-playbook/
│   ├── SKILL.md                              # Analyzer role definition
│   └── [content]/
│
├── tch-cto-playbook/
│   ├── SKILL.md                              # CTO role definition
│   ├── references/
│   │   ├── engineering-standards.md          # Engineering non-negotiables + required tools
│   │   ├── hexagon-architecture.md           # Hexagonal/DDD patterns
│   │   ├── gitflow-guide.md                  # GitFlow standards
│   │   └── [other references]/
│   └── examples/                             # Code examples (ktor, koin, mongo, compose)
│
├── tch-developer-playbook/
│   ├── SKILL.md                              # Developer role definition
│   └── [content]/
│
└── tch-auditor-playbook/
    ├── SKILL.md                              # Auditor role definition
    └── [content]/
```

## Agent → Skill Mapping

### org-ceo
- **Primary:** `org-ceo-playbook`
- **Reference:** `core`

### org-analyzer
- **Primary:** `org-analyzer-playbook`
- **Reference:** `core`

### tch-cto
- **Primary:** `tch-cto-playbook`
- **Reference:** `core`

### tch-developer
- **Primary:** `tch-developer-playbook`
- **Reference:** `core`

### tch-developer-fast
- **Primary:** `tch-developer-playbook` (same as tch-developer)
- **Reference:** `core`

### tch-auditor
- **Primary:** `tch-auditor-playbook`
- **Reference:** `core`

### tch-auditor-coder
- **Primary:** `tch-auditor-playbook` (same as tch-auditor)
- **Reference:** `core`

### tch-cto-review
- **Primary:** `tch-cto-playbook`
- **Reference:** `core`

## How Skills Work

1. **Skill Loading:** When an agent is invoked, its designated playbook(s) are automatically loaded into context
2. **Reference Material:** The `core` skill provides common standards, patterns, and decision frameworks
3. **Role-Specific Rules:** Each playbook defines decision-making criteria specific to that role
4. **Inheritance:** Agents with the same role (e.g., tch-developer-fast inherits tch-developer-playbook) have consistent rules

## Playbook Contents

### org-ceo-playbook
- Mission alignment (entertain/connect/transcend)
- 6-department framework (org, tch, dsg, fin, grw, leg)
- Delegation patterns
- Strategic decision criteria

### org-analyzer-playbook
- Investigation methodology
- Planning frameworks
- Codebase analysis patterns
- Report generation standards

### tch-cto-playbook
- Architecture decision frameworks
- Repo naming and organization
- CI/CD standards (GitHub Actions)
- Engineering standards (non-negotiables, required tools)
- Hexagonal/DDD architecture references
- GitFlow guides and standards
- Code examples (BE/FE reference implementations)
- Secrets and configuration management

### tch-developer-playbook
- Hexagonal/DDD layer patterns
- Backend (Ktor) patterns
- Frontend (Compose/KMP) patterns
- Git workflow and commits
- MongoDB repository patterns
- Testing and coverage standards

### tch-auditor-playbook
- Architectural audit methodology
- Code review criteria
- Security assessment frameworks
- Performance and optimization guidelines
- Anti-pattern identification

## Accessing Skill Content

To reference skill content in your agent prompts or decision-making:

```python
# Load a specific playbook for reference
task(subagent_type="tch-cto", prompt="Usa tch-cto-playbook para revisar: ...")

# Reference CTO playbook architecture standards
task(subagent_type="tch-developer", prompt="Basándote en tch-cto-playbook/references/hexagon-architecture.md, ...")
```

---

> **Configuration:** Skills are defined in `.opencode/skills/{skill-name}/SKILL.md`
> **See also:** [`AGENTS.md`](./AGENTS.md) for agent hierarchy and delegation rules.
