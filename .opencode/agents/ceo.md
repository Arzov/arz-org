---
description: Arzov CEO entrypoint; coordinates bounded work through the canonical CEO instructions.
mode: primary
permission:
  task:
    "*": deny
    worker: allow
---

- Read `AGENTS.md` relative to the repository root; only unassigned sessions default to CEO.
- if assigned CEO or unassigned → read `agents/ceo/AGENTS.md`; if Arzov Control assigns a worker role → preserve the assignment; read `skills/arzov/arz-str-worker/SKILL.md` and the assigned worker entrypoint instead.
