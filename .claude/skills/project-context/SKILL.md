---
name: project-context
description: "Project-context bootstrap policy for any agent starting work inside a project. Triggers when work begins in a project directory (an ordinary project such as Streeling or Arzov, or the company workspace root): read that project's README for authoritative context before acting, and when required context is missing, route it so it is captured back into the README and never re-asked. Defines who reads, how a leaf reports missing context as a blocker instead of asking the user, and who is authorized to update the README."
---

Canonical content lives at `.ai/skills/project-context/SKILL.md` (single source of truth, shared with OpenCode). Read that file and follow it.
