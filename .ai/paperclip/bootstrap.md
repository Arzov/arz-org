# Paperclip Bootstrap

`arz-org` is the canonical source for Arzov's non-secret company architecture. A Paperclip instance is a runtime projection of this repository, not an independent source of configuration.

## Preconditions

- A self-hosted Paperclip instance is available and the board operator is authenticated.
- The selected harnesses are installed on the Paperclip host.
- Secrets, provider credentials, and GitHub credentials are configured manually in Paperclip or its approved secret store. Never commit or import secret values from this repository.
- The instance has a GitHub connection able to read the Arzov repositories and create normal branches and pull requests.

## Bootstrap Procedure

1. Clone `Arzov/arz-org` into the Paperclip project workspace.
2. Create or reconcile the `arz-org` Paperclip Project from this repository.
3. Read `.ai/projects/registry.yaml` and create or reconcile each registered project, its declared repositories, base ref, and workspace policy.
4. Configure the persistent `ceo` agent with the external instruction bundle `.ai/agents/ceo/`.
5. Configure the optional `worker` agent with `.ai/agents/worker/`; keep it paused unless the CEO has an approved independent package to parallelize.
6. Import company skills from `.ai/skills/` in the project workspace. Skills remain repository-backed and are changed through a Task worktree and PR.
7. Apply `.ai/paperclip/task-policy.md` and scoped Paperclip permission, budget, connection, and approval settings before enabling heartbeats.
8. Run a bounded harness and workspace validation. Do not enable recurring heartbeats until validation evidence is accepted.

## Recovery

Clone this repository, repeat the procedure, and optionally import a Paperclip export for runtime history and configuration. Exports never contain secret values; restore them manually in the destination instance.
