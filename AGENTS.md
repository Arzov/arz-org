# Paperclip Runtime Source

Arzov is operated through Paperclip. This repository is the canonical, versioned source for non-secret company architecture.

- Paperclip loads `.ai/agents/ceo/` for the persistent `ceo` agent and `.ai/agents/worker/` for the optional bounded `worker` agent.
- Paperclip imports skills from `.ai/skills/`; skills preserve the Arzov way of working and load on demand.
- Follow `.ai/paperclip/bootstrap.md`, `.ai/paperclip/task-policy.md`, and `.ai/paperclip/project-sync.md`.
- Paperclip Tasks are the operational record. Repository work uses isolated worktrees, normal branches, and pull requests.
- Secrets, connections, budgets, and runtime state belong in Paperclip or its authorized secret store, never in Git.

GitHub remains the authority for repository state, labels, branches, commits, and pull requests. Historical GitHub Issues and the `Arzov Work` Project are preserved but are not the future task board.
