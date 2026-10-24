# Project-Department Skill Migration

Canonical grammar: `{project}-{department}-{capability}`. Folder and `name` match; explicit key `arzov/{name}`. `arz` is organizational Arzov, `stg` is Streeling. [Catalog](../../SKILLS.md) owns current discovery.

| Previous name | Canonical name |
|---|---|
| `core` | `arz-str-core` |
| `core-worker` | `arz-str-worker` |
| `core-project-context` | `arz-tch-project-context` |
| `str-ceo-playbook` | `arz-str-ceo-playbook` |
| `str-sdd` | `arz-str-sdd` |
| `str-work-management` | `arz-str-work-management` |
| `tch-commit` | `arz-tch-commit` |
| `tch-engineering-quality` | `arz-tch-engineering-quality` |
| `tch-github-operations` | `arz-tch-github-operations` |
| `tch-repository-provisioning` | `arz-tch-repository-provisioning` |
| `tch-structure-lint` | `arz-tch-structure-lint` |
| `tch-technology` | `arz-tch-technology` |
| `grw-content-planning` | `arz-grw-content-planning` |
| `grw-growth` | `arz-grw-growth` |
| `grw-social-acquisition` | `arz-grw-social-acquisition` |
| `stg-tch-deployment` | Unchanged; Streeling-only |
| `stg-tch-mongo-data-modeling` | Unchanged; Streeling-only |

## Boundaries

- Paperclip setup clones/verifies the repository and configures canonical sources; no company-package import. Client adapters redirect to canonical files and are ignored by bootstrap.
- New or changed skills require manual user edits or explicit human requests; no candidate registry, automatic generation, promotion, or synchronization.
- Worktrees exist only in repositories actually edited. Referencing a skill during STG work does not create an `arz-org` route.
- Source changes do not automatically reconfigure Paperclip; authorized maintenance reads back actual runtime settings and records evidence in the Paperclip Task.
