---
name: core
description: "Shared reference repository for Arzov transversal standards. NOT a functional skill for agents — reference material only."
---
# Core — Arzov Reference Repository

`core` is a read-only reference repository. No agent loads it as a functional skill at runtime; it centralizes the transversal standards shared by every Arzov playbook.

- `references/` holds transversal reference material only.
- Technical reference material (architecture, GitFlow, code examples) lives in the owning department playbook, never here.

## Transversal References

| File | Owns |
|---|---|
| `references/standards.md` | Mission, vision, decision filter, language, leadership, scope codes, environments |
| `references/writing-style.md` | Format by content type, hard prohibitions, conservation test, agent↔user and agent↔agent shapes, verbatim veracity strings |
| `references/delegation-contract.md` | Dependency graphs, complete work-package envelopes, leaf restrictions, fan-in evidence |
| `references/work-tracking.md` | Intended central Issue taxonomy, hierarchy, ownership, visible IDs, PR linkage |

Every skill and agent cites these files by their canonical path:

```
.ai/skills/core/references/standards.md
.ai/skills/core/references/writing-style.md
.ai/skills/core/references/delegation-contract.md
.ai/skills/core/references/work-tracking.md
```

## Cross-Role Workflows

| Workflow | Canonical file |
|---|---|
| Request → human-gated closure (skill entrypoint) | `.ai/skills/work-management/SKILL.md` |
| Request → human-gated closure (canonical reference) | `.ai/skills/work-management/references/work-management.md` |
| SDD — one `spec.md` carrying §1 Spec, §2 Plan, §3 Tests, §4 Tasks | `.ai/skills/sdd/SKILL.md` |

## Department-Owned Technical References

| Reference | Canonical file |
|---|---|
| Engineering standards | `.ai/skills/tch-cto-playbook/references/engineering-standards.md` |
| Architecture | `.ai/skills/tch-cto-playbook/references/hexagon-architecture.md` |
| GitFlow | `.ai/skills/tch-cto-playbook/references/gitflow-guide.md` |
| Code examples | `.ai/skills/tch-cto-playbook/examples/` |
