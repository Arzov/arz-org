# Legacy Configuration and Retired Application Disposition

Date: 2026-07-18 · Revision: `global-work-project`

## Evidence and Decision

The earlier `agent-layer-only` revision truthfully removed no legacy agent/runtime file and treated the then-existing local portfolio application as out of scope. The approved `global-work-project` revision supersedes only that disposition: the duplicate local portfolio application and its dedicated root hooks are retired, while mixed files retain unrelated operations behavior.

The active runtime remains the schema-declared root `opencode.json` plus `.opencode/agents/**` and `.opencode/skills/**`. No project path is registered while no stable project skill exists; exact stable project-skill folders are registered only when approved. Candidate folders remain quarantined and contain no active `SKILL.md`. The retired application is not an active runtime component or a supported fallback for portfolio tracking.

## Removal Register

| Path | Action in this revision | Evidence | Rollback |
|---|---|---|---|
| Legacy/dead agent-layer config | None | No demonstrably unused agent-layer runtime file required deletion after scope review. | Not applicable. |
| Retired local portfolio application | Delete the complete application tree. | The approved removal task owns complete-tree deletion; CTO fan-in must verify the directory is absent. | Do not restore piecemeal. A future replacement would require a new approved spec, security review, maintenance owner, and full validation. |
| Dedicated workflow, contract-test, ignore, and runtime-watcher hooks | Remove only the proven application-specific entries. | The approved removal tasks identify each dedicated hook; CTO fan-in must verify unrelated operations jobs, tests, protections, and runtime behavior remain. | Restore only with the complete reviewed application; isolated hooks would be dead or misleading configuration. |

## Future Removal Rule

A later removal requires proof that the file is unused, an explicit allowed path, impact analysis, and a reversible rollback note. Never remove active GitHub, GCP, Terraform, repository, credential, product, CI/CD, or deployment material under an agent-configuration cleanup task. Do not restore a dangerous broad allowlist or a retired duplicate application; use a reviewed least-privilege configuration for a demonstrated active tool.
