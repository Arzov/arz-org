# Paperclip Bootstrap

`arz-org` is the canonical source for Arzov's non-secret company architecture. A Paperclip instance is a runtime projection of this repository, not an independent source of configuration.

## Required Paperclip Entities

- The Paperclip organization/company `Arzov` already exists. Bootstrap selects it; it does not create, rename, or replace it.
- The existing agent `CEO` uses the Codex adapter/harness. It is the sole accountable CEO and the only CEO agent.
- Create `Worker-Claude`, `Worker-Codex`, and `Worker-OpenCode` immediately as direct employees of `CEO`. Each worker has exactly one matching adapter/harness and uses the common worker instruction bundle.
- The CEO and every worker receive the same applicable repository-backed company and project skills. Provider choice changes execution capability, not Arzov policy or role boundaries.

Only `CEO` owns decisions, planning, delegation selection, and evidence fan-in. Workers are parallel execution capacity, not management roles; they remain non-delegating and receive only complete independent packages.

## Preconditions

- A self-hosted Paperclip instance is available and the board operator is authenticated.
- The selected harnesses are installed on the Paperclip host.
- Secrets and provider credentials are configured manually in Paperclip or its approved secret store. Never commit or import secret values from this repository.
- Configure the connector baseline in `.ai/paperclip/connectors.md`: GitHub, Google Drive, and GCP when its integration is supported. Native `gh` and `gcloud` remain fallbacks.

## Bootstrap Procedure

1. Select the existing Paperclip organization/company `Arzov`. Stop and report a bootstrap blocker if it does not exist.
2. Clone `Arzov/arz-org` into the Paperclip workspace used as the company configuration source. Do not create an `arz-org` Paperclip Project.
3. Read `.ai/projects/registry.yaml` and create or reconcile each registered project, its declared repositories, base ref, and workspace policy.
4. Create or reconcile `CEO` with the Codex adapter/harness and external instruction bundle `.ai/agents/ceo/`.
5. Create `Worker-Claude`, `Worker-Codex`, and `Worker-OpenCode` as direct reports to `CEO`, with their matching adapters/harnesses and `.ai/agents/worker/`; keep workers paused unless the CEO has an approved independent package to parallelize.
6. Import company skills from `.ai/skills/` and project skills from each registered project workspace; attach the same applicable skill set to `CEO` and every worker. Skills remain repository-backed and are changed through a Task worktree and PR.
7. Apply `.ai/paperclip/task-policy.md`, `.ai/paperclip/connectors.md`, and scoped Paperclip permission, budget, connection, and approval settings before enabling heartbeats.
8. Run a bounded harness and workspace validation for `CEO` and every worker. Do not enable recurring heartbeats until validation evidence is accepted.

## Recovery

Clone this repository, repeat the procedure, and optionally import a Paperclip export for runtime history and configuration. Exports never contain secret values; restore them manually in the destination instance.
