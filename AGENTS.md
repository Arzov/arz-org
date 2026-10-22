# Paperclip Runtime Source

Arzov is operated through Paperclip. This repository is the canonical, versioned source for non-secret company architecture.

- Paperclip uses the existing `CEO` agent with the Codex harness and loads `.ai/agents/ceo/`. `Worker-Claude`, `Worker-Codex`, and `Worker-OpenCode` report directly to `CEO`; each uses one matching harness and `.ai/agents/worker/`.
- Paperclip imports skills from `.ai/skills/`; skills preserve the Arzov way of working and load on demand.
- Follow `.ai/paperclip/bootstrap.md`, `.ai/paperclip/task-policy.md`, `.ai/paperclip/connectors.md`, and `.ai/paperclip/project-sync.md`.
- Paperclip Tasks are the operational record. `CEO` owns each Task; provider-specific workers execute only independent bounded packages. Repository work uses isolated worktrees, normal branches, and pull requests.
- Paperclip connectors are preferred for GitHub, Google Drive, and supported GCP operations; `gh`, Drive native access, and `gcloud` are audited fallbacks. Secrets, connections, budgets, and runtime state belong in Paperclip or its authorized secret store, never in Git.

GitHub remains the authority for repository state, labels, branches, commits, and pull requests. Historical GitHub Issues and the `Arzov Work` Project are preserved but are not the future task board.
