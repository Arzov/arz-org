# Skill Naming Migration

All future company skills use `{department-prefix}-{capability}`. The prefix expresses the department whose procedure the skill represents; it does not create an agent.

| Current skill | Target name | Department |
|---|---|---|
| `commit` | `tch-commit` | Technology |
| `content-planning` | `grw-content-planning` | Growth |
| `engineering-quality` | `tch-engineering-quality` | Technology |
| `github-operations` | `tch-github-operations` | Technology |
| `growth` | `grw-growth` | Growth |
| `org-ceo-playbook` | `str-ceo-playbook` | Strategy |
| `project-context` | `str-project-context` | Strategy |
| `repository-provisioning` | `tch-repository-provisioning` | Technology |
| `sdd` | `str-sdd` | Strategy |
| `social-acquisition` | `grw-social-acquisition` | Growth |
| `structure-lint` | `tch-structure-lint` | Technology |
| `technology` | `tch-technology` | Technology |
| `work-management` | `str-work-management` | Strategy |

`core` remains `core` because it is a shared reference collection, not a department procedure.

## Design

Design skills use the `dsn-` prefix. Do not create an empty placeholder. The first Design skill is added only with a concrete reusable procedure and acceptance contract, for example `dsn-design-system`, `dsn-ui-review`, or `dsn-wireframing`.

## Migration Rule

Rename skills only in a coordinated Task that updates all canonical references and validates Paperclip imports. During the migration, Paperclip must not attach both the old and renamed skill to an agent. No automated alias is created.
