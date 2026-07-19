# Legacy Agent-Layer Configuration Disposition

Date: 2026-07-18 · Revision: `agent-layer-only`

## Evidence and Decision

No legacy agent/runtime file was deleted during this revision. The execution baseline contained no tracked or untracked `.claude/settings.local.json`, so removal, impact, and rollback for that path are not attributable to this slice. Files outside the approved surface were not recreated, removed, or normalized.

The active runtime is the schema-declared root `opencode.json` plus `.opencode/agents/**`, `.opencode/skills/**`, and the explicitly registered Arzov project-skill path. Candidate folders are quarantined and contain no active `SKILL.md`. Pre-existing `.github/**` and `apps/canvas/**` worktree artifacts are outside this slice and are neither active agent configuration nor removal candidates here.

## Removal Register

| Path | Action in this revision | Evidence | Rollback |
|---|---|---|---|
| Legacy/dead agent-layer config | None | No demonstrably unused agent-layer runtime file required deletion after scope review. | Not applicable. |

## Future Removal Rule

A later removal requires proof that the file is unused, an explicit allowed path, impact analysis, and a reversible rollback note. Never remove active GitHub, GCP, Terraform, repository, credential, product, CI/CD, or deployment material under an agent-configuration cleanup task. Do not restore a dangerous broad allowlist; replace it only with a reviewed least-privilege configuration for a demonstrated active tool.
