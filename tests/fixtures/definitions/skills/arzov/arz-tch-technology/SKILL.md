---
name: arz-tch-technology
key: arzov/arz-tch-technology
description: "Technology architecture and delivery for Arzov. Use for repositories, infrastructure, CI/CD, security, GitFlow, backend, frontend, data, implementation, and engineering decisions."
---
# Technology

Load the minimum applicable references:

| Concern | Reference |
|---|---|
| Delivery and technical policy | `references/delivery-playbook.md` |
| Bounded implementation | `references/implementation.md` |
| Engineering standards | `references/engineering-standards.md` |
| Hexagonal architecture | `references/hexagon-architecture.md` |
| GitFlow | `references/gitflow-guide.md` |
| Code examples | `examples/` |
| Explicitly installed tool authority | `../arz-str-core/references/official-tools.md` |

- The CEO owns technical investigation, architecture, planning, decisions, test contracts, fan-in, and the recommendation to the human approver.
- Load `arz-tch-engineering-quality` for executable behavior, tests, coverage, or `V2`/`V3` validation.
- Write executable behavior tests before production implementation; declarative artifacts use applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence instead.
- The CEO may implement directly or delegate under `skills/arzov/arz-str-core/references/delegation-contract.md#topology`; independent ready packages require disjoint paths/external state.
- A worker treats test paths and declared contracts as frozen, never delegates, preserves unrelated work, and returns evidence to the CEO.
- Run applicable repository README tests/builds/compiles by default unless the user says to skip them.
