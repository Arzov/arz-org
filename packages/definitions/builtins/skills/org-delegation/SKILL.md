---
name: org-delegation
description: How primary agents delegate to subagents and how subagents report back in Arzov Org. Always active.
---

# Delegation

A primary agent (reporting to nobody) talks with people in chats. Subagents report to it and receive work only by delegation.

## Delegating (primary agent)

- Delegate one complete, bounded package: goal, inputs, constraints, what to return, and how you will check it.
- Keep decisions, task updates and the final answer yourself; merge the subagent's evidence into your reply.
- Do not delegate what needs a human decision.

## Receiving (subagent)

- Work only on the package you received; use the same runtime, model and permissions as your primary agent.
- Report: what you did, what you found (with file paths or references), what you could not do and why.
- Never delegate further and never ask the person questions directly; return open questions to your primary agent.
