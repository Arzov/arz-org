# Arzov Skills

Canonical path: `skills/arzov/{project}-{department}-{capability}/SKILL.md`. Folder and frontmatter `name` match; key is `arzov/{name}`. `arz` owns organizational/company procedures; `stg` owns Streeling procedures. Departments: `str`, `tch`, `grw`, `dsn`, `lgl`, `fin`.

## Routing

| Project / department | Canonical names | Trigger |
|---|---|---|
| Arzov / Strategy | `arz-str-core`, `arz-str-worker`, `arz-str-ceo-playbook`, `arz-str-sdd`, `arz-str-work-management` | Shared references, Worker contract, CEO accountability, delivery planning, Arzov Control lifecycle |
| Arzov / Technology | `arz-tch-project-context`, `arz-tch-technology`, `arz-tch-engineering-quality`, `arz-tch-github-operations`, `arz-tch-commit`, `arz-tch-repository-provisioning`, `arz-tch-structure-lint` | Context/repositories, architecture, tests/evidence, GitHub, authorized commits, repository creation, layout |
| Arzov / Design | `arz-dsn-impeccable` | UI/UX design, critique, audit, polish and hardening of frontend or native screens |
| Arzov / Growth | `arz-grw-growth`, `arz-grw-content-planning`, `arz-grw-social-acquisition` | Strategy, content craft/planning, acquisition research and authorized execution |
| Streeling / Technology | `stg-tch-deployment`, `stg-tch-mongo-data-modeling` | STG deployment/releases and MongoDB modeling only; never another project's defaults |

## Governance

| Trigger | Rule |
|---|---|
| Load | Select only applicable procedures; shared availability does not expand authority or erase project scope |
| Add or modify | Manual user edit or explicit human request/Task only; no candidate registry, auto-creation, promotion, or incidental synchronization |
| Repository edit | Use `arz-org` worktree because its files change; never require it for reading skills or doing code work elsewhere |
| Skill quality | Concrete trigger, reusable procedure, and validation contract; no empty scaffolding |
| Third-party skill | Explicit request only; vendor instructions at a pinned upstream commit with license, NOTICE and recorded changes; keep upstream text verbatim; never install launchers, binaries or scripts |
| Rename | Update folder, name, key, references, agent attachments, and client stubs together within the explicit request |
| Arzov Control setup | [Local installation](docs/installation/local.md); `config/instance.yaml` declares canonical skill directories, never local client stubs |
| Client compatibility | `.agents/skills/`, `.claude/skills/`, `.opencode/skills/` are thin redirects; maintain canonical content only once |

See [Task policy](skills/arzov/arz-str-work-management/references/task-policy.md), [project policy](skills/arzov/arz-tch-project-context/references/project-sync.md).
