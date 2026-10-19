# Paperclip Bootstrap

`arz-org` is the canonical source for Arzov's non-secret company architecture. A Paperclip instance is a runtime projection of this repository, not an independent source of configuration.

## Required Paperclip Entities

- Create the Paperclip organization/company `Arzov`.
- Create one CEO agent for every configured Paperclip harness/provider, named `CEO-{Provider}` (for example, `CEO-Codex`, `CEO-Claude`, or `CEO-OpenCode`).
- Every provider-specific CEO uses the same external CEO instruction bundle and the same repository-backed skills. The harness/model is the only provider-specific execution choice.
- Create `worker` immediately with the same provider-selection pattern when parallel execution is required; it always uses the worker bundle and remains non-delegating.

Provider-specific CEO agents represent one logical CEO role, not a management hierarchy. Exactly one CEO may be active for a Task or recurring routine. Other provider CEOs remain paused until deliberately selected, preventing duplicate tasks, conflicting decisions, and uncontrolled cost.

## Preconditions

- A self-hosted Paperclip instance is available and the board operator is authenticated.
- The selected harnesses are installed on the Paperclip host.
- Secrets, provider credentials, and GitHub credentials are configured manually in Paperclip or its approved secret store. Never commit or import secret values from this repository.
- The instance has a GitHub connection able to read the Arzov repositories and create normal branches and pull requests.

## Bootstrap Procedure

1. Create or select the Paperclip organization/company `Arzov`.
2. Clone `Arzov/arz-org` into the Paperclip workspace used as the company configuration source. Do not create an `arz-org` Paperclip Project.
3. Read `.ai/projects/registry.yaml` and create or reconcile each registered project, its declared repositories, base ref, and workspace policy.
4. Create and configure one `CEO-{Provider}` per selected harness/provider, each with the external instruction bundle `.ai/agents/ceo/`.
5. Create `worker` immediately with `.ai/agents/worker/`; configure its selected provider and keep it paused unless the active CEO has an approved independent package to parallelize.
6. Import company skills from `.ai/skills/` and project skills from each registered project workspace; attach the same applicable skill set to every provider-specific CEO and to `worker` when it is enabled. Skills remain repository-backed and are changed through a Task worktree and PR.
7. Choose one active CEO for each Task/routine and pause its provider alternatives. Apply `.ai/paperclip/task-policy.md` and scoped Paperclip permission, budget, connection, and approval settings before enabling heartbeats.
8. Run a bounded harness and workspace validation for every provider-specific CEO. Do not enable recurring heartbeats until validation evidence is accepted.

## Recovery

Clone this repository, repeat the procedure, and optionally import a Paperclip export for runtime history and configuration. Exports never contain secret values; restore them manually in the destination instance.
