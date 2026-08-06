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
    ├── writing-style.md            ← mandatory format contract for files and agent responses
    ├── delegation-contract.md      ← dependency graphs, envelopes, leaf/fan-in boundaries
    └── work-tracking.md            ← central Issue identity, taxonomy, and portfolio metadata
```

## Contents Index

| File | Purpose |
|---|---|
| `references/standards.md` | Mission, vision, decision filter, language, leadership, scope codes, environments |
| `references/writing-style.md` | Format by content type, hard prohibitions, conservation test, agent↔user and agent↔agent shapes, verbatim veracity strings |
| `references/delegation-contract.md` | Dependency graphs, complete work-package envelopes, leaf restrictions, fan-in evidence |
| `references/work-tracking.md` | Intended central Issue taxonomy, hierarchy, ownership, visible IDs, and PR linkage |

## How to Reference

Skills and agents reference these files using paths from `.opencode/`:

```
.ai/skills/core/references/standards.md
.ai/skills/core/references/writing-style.md
.ai/skills/core/references/delegation-contract.md
.ai/skills/core/references/work-tracking.md
```

Cross-role workflows:
- Work management (request → human-gated closure): `.ai/skills/work-management/SKILL.md`
- Canonical work-management reference: `.ai/skills/work-management/references/work-management.md`
- SDD (spec → plan → tasks): `.ai/skills/sdd/SKILL.md`

Technical references are now located in department playbooks:
- Engineering standards: `.ai/skills/tch-cto-playbook/references/engineering-standards.md`
- Architecture: `.ai/skills/tch-cto-playbook/references/hexagon-architecture.md`
- GitFlow: `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`
- Code examples: `.ai/skills/tch-cto-playbook/examples/`
