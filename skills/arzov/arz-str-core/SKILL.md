---
name: arz-str-core
key: arzov/arz-str-core
description: "Shared reference repository for Arzov transversal standards. NOT a functional skill for agents — reference material only."
---
# Core — Arzov Reference Repository

`arz-str-core` is a read-only reference repository, not a functional runtime skill; it centralizes transversal standards.

- `references/` holds transversal reference material only; technical reference material (architecture, GitFlow, code examples) lives in the owning department playbook, never here.

## Transversal References

| File | Owns |
|---|---|
| `references/standards.md` | Mission, vision, decision filter, language, leadership, scope codes, environments |
| `references/writing-style.md` | Format by content type, hard prohibitions, conservation test, agent↔user and agent↔agent shapes, verbatim veracity strings |
| `references/delegation-contract.md` | Dependency graphs, complete envelopes, tool/mutation boundaries, fan-in evidence |
| `references/work-tracking.md` | Arzov Control Task identity, evidence, ownership, code-delivery linkage |

Every skill and agent cites these files by canonical path:

```
skills/arzov/arz-str-core/references/standards.md
skills/arzov/arz-str-core/references/writing-style.md
skills/arzov/arz-str-core/references/delegation-contract.md
skills/arzov/arz-str-core/references/work-tracking.md
```

- Cross-capability workflows and technical references: `arz-str-work-management`, `arz-str-sdd`, `arz-tch-technology`; `skills/arzov/arz-str-work-management/references/task-policy.md` owns lifecycle, `docs/installation/local.md` owns clone-and-configure setup, not package import.
