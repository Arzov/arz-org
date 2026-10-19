# Arzov Skills

Skills are canonical, repository-backed procedures under `.ai/skills/{department-prefix}-{capability}/SKILL.md`. Paperclip imports them from the `arz-org` workspace and attaches only the relevant skills to `ceo` or `worker`.

## Rules

- Skills preserve the Arzov way of working: planning, acceptance, evidence, safety, human gates, isolated worktrees, and pull requests.
- Use `{department-prefix}-{capability}` for future department skills: `tch`, `grw`, `dsn`, `str`, `lgl`, and `fin`.
- `core` remains the shared reference collection.
- Existing skill names migrate only through a coordinated Task; see `.ai/paperclip/skill-migration.md`.
- Do not create empty skills. A new skill needs a reusable procedure, trigger description, and validation contract.
- Paperclip-originated skill changes use the normal Task → worktree → commit → PR route.
- A Paperclip-created project skill is provisional until that route writes it under `.ai/projects/{project}/skills/{project-acronym}-{department-prefix}-{capability}/` and Paperclip refreshes the repository-backed source.

See `.ai/paperclip/task-policy.md` and `.ai/paperclip/bootstrap.md`.
