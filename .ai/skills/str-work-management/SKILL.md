---
name: str-work-management
description: "Paperclip Task lifecycle for Arzov. Use when a request creates, plans, executes, reviews, cancels, or closes operational work."
---
# Work Management

Paperclip Tasks and Board are the active operational record. Follow `.ai/paperclip/task-policy.md`.

- Conversation and Ask-mode work create no Task, worktree, branch, or pull request.
- A concrete create, start, or execute request creates a Paperclip Task. Use Plan mode before production work when acceptance, delivery, or evidence needs approval.
- Repository work uses a task-bound isolated worktree, normal branch, commit, and pull request.
- `ceo` owns planning, decisions, and evidence fan-in. `worker` executes only complete independent packages.
- Human approval gates closure and all irreversible, credential-exposing, production, deployment, publication, outreach, or spending actions.
- GitHub Issues and `Arzov Work` remain historical records while migration is reconciled; do not create new operational records there.
