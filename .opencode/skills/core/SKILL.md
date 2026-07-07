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
    └── standards.md                ← mission, vision, decision filter, language standard, project codes
```

## Contents Index

| File | Purpose |
|---|---|
| `references/standards.md` | Mission, vision, decision filter, language standard, project codes, department structure |

## How to Reference

Skills and agents reference these files using paths from `.opencode/`:

```
.opencode/skills/core/references/standards.md
```

Cross-role workflows:
- SDD (spec → plan → tasks): `.opencode/skills/sdd/SKILL.md`

Technical references are now located in department playbooks:
- Engineering standards: `.opencode/skills/tch-cto-playbook/references/engineering-standards.md`
- Architecture: `.opencode/skills/tch-cto-playbook/references/hexagon-architecture.md`
- GitFlow: `.opencode/skills/tch-cto-playbook/references/gitflow-guide.md`
- Code examples: `.opencode/skills/tch-cto-playbook/examples/`
