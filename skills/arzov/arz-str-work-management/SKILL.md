---
name: arz-str-work-management
key: arzov/arz-str-work-management
description: "Arzov Control Task lifecycle for Arzov. Use when a request creates, plans, executes, reviews, cancels, or closes operational work."
---
# Work Management

Arzov Control Tasks and Board are the active operational record. Follow `skills/arzov/arz-str-work-management/references/task-policy.md`.

- Conversation and Ask-mode work create no Task, worktree, branch, or pull request.
- A concrete create, start, or execute request creates an Arzov Control Task. Use Plan mode before production work when acceptance, delivery, or evidence needs approval.
- Only edited repositories use task-bound isolated worktrees; read `arz-org` checkout as configuration without one. No central/child route prerequisite. Commits and pushes require explicit user request or approved envelope naming them; PRs require their approved boundary.
- `ceo` owns planning, decisions, and evidence fan-in. `worker` executes only complete independent packages.
- Human approval gates closure and all irreversible, credential-exposing, production, deployment, publication, outreach, or spending actions.
- Arzov Control Tasks own lifecycle, evidence, closure; GitHub repositories, branches, labels, commits, PRs only; no Issue/Project task automation. See `references/work-management.md`.
- Skills/agents change only on explicit human request/manual operation; never incidental recording, promotion, or automatic syncing. Setup: `docs/installation/local.md`, clone and configure, not package import.
