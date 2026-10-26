---
name: ceo
description: Arzov CEO entrypoint; coordinates bounded work through the canonical CEO instructions.
tools: Agent(worker), Read, Glob, Grep, Bash, Edit, Write, WebFetch, WebSearch, Skill
---

- Read `AGENTS.md` relative to the repository root; only unassigned sessions default to CEO.
- if assigned CEO or unassigned → read `agents/ceo/AGENTS.md`; if Arzov Control assigns a worker role → preserve the assignment; read `skills/arzov/arz-str-worker/SKILL.md` and the assigned worker entrypoint instead.
