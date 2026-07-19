---
name: core
description: "Shared reference repository for Arzov transversal standards. NOT a functional skill for agents — reference material only."
---
# Core — Arzov Reference Repository

This skill is a **read-only reference repository**. It is not a functional skill loaded by agents at runtime.
It centralizes shared transversal standards used across all Arzov playbooks.

> **Note:** Technical references (architecture, GitFlow, code examples) have been moved to respective department playbooks.

## Structure

```
skills/core/
├── SKILL.md                        ← this file (index + usage guide)
└── references/                     ← transversal reference material only
    ├── standards.md                ← mission, leadership, language, environments
    ├── delegation-contract.md      ← dependency graphs, envelopes, leaf/fan-in boundaries
    └── work-tracking.md            ← central Issue identity, taxonomy, and portfolio metadata
```

## Contents Index

| File | Purpose |
|---|---|
| `references/standards.md` | Mission, vision, decision filter, language, leadership, project codes, environments |
| `references/delegation-contract.md` | Dependency graphs, complete work-package envelopes, leaf restrictions, fan-in evidence |
| `references/work-tracking.md` | Intended central Issue taxonomy, hierarchy, ownership, visible IDs, and PR linkage |

## How to Reference

Skills and agents reference these files using paths from `.opencode/`:

```
.opencode/skills/core/references/standards.md
.opencode/skills/core/references/delegation-contract.md
.opencode/skills/core/references/work-tracking.md
```

Cross-role workflows:
- Work management (request → human-gated closure): `.opencode/skills/work-management/SKILL.md`
- Canonical work-management reference: `.opencode/skills/work-management/references/work-management.md`
- SDD (spec → plan → tasks): `.opencode/skills/sdd/SKILL.md`

Technical references are now located in department playbooks:
- Engineering standards: `.opencode/skills/tch-cto-playbook/references/engineering-standards.md`
- Architecture: `.opencode/skills/tch-cto-playbook/references/hexagon-architecture.md`
- GitFlow: `.opencode/skills/tch-cto-playbook/references/gitflow-guide.md`
- Code examples: `.opencode/skills/tch-cto-playbook/examples/`
