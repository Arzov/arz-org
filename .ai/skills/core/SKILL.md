---
name: core
description: "Shared reference repository for Arzov transversal standards. NOT a functional skill for agents — reference material only."
---
# Core — Arzov Reference Repository

`core` is a read-only reference repository. No agent loads it as a functional skill at runtime; it centralizes the transversal standards shared by every Arzov playbook.

- `references/` holds transversal reference material only; technical reference material (architecture, GitFlow, code examples) lives in the owning department playbook, never here.

## Transversal References

| File | Owns |
|---|---|
| `references/standards.md` | Mission, vision, decision filter, language, leadership, scope codes, environments |
| `references/writing-style.md` | Format by content type, hard prohibitions, conservation test, agent↔user and agent↔agent shapes, verbatim veracity strings |
| `references/delegation-contract.md` | Dependency graphs, complete work-package envelopes, leaf restrictions, fan-in evidence |
| `references/work-tracking.md` | Intended central Issue taxonomy, hierarchy, ownership, visible IDs, PR linkage |

Every skill and agent cites these files by canonical path:

```
.ai/skills/core/references/standards.md
.ai/skills/core/references/writing-style.md
.ai/skills/core/references/delegation-contract.md
.ai/skills/core/references/work-tracking.md
```

- Cross-role workflows (request → human-gated closure, SDD `spec.md`) and department-owned technical references (engineering standards, architecture, GitFlow, code examples) are owned by `work-management`, `sdd`, and `tch-cto-playbook` respectively; see those skills and `docs/SKILLS.md` for the full map.