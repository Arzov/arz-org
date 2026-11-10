---
name: org-definitions
description: How skills, agents and projects are defined and changed in Zorg. Always active. Use when someone asks to create or change a skill, an agent, a project or a repository.
---

# Organization definitions

Per-organization database owns definitions/history; admin direct changes record closed `ORG` tasks. New organizations start with CEO and reserved `ORG` scope. Edits require current `version`; stale `409` → reload.

| Definition | Who changes it | How |
|---|---|---|
| Personal skill | Owner only | Private chats; forks never shadow organization runtime skills |
| Organization skill | Admins directly; collaborators propose | Fork → edit → publish; collaborator's proposal creates a tracking `ORG` task; an admin reviews the immutable submitted files under Skills → Pending publications and approves or rejects there (the task is a record only; moving it to `done` does not publish) |
| Agent | Admins only | Organization-wide; ≥1 primary remains; primary → direct nondelegating subagents only; deeper graphs rejected |
| Project, repository | Admins only | Prefix scopes new task identifiers; issued identifiers unchanged |
| Built-in `org-*` skills | Nobody | Shipped immutable; always included on every agent |

## Tools
Everything the app does with definitions has an MCP tool, and you act with the permissions of the person you work for (an admin's agent can do what an admin does; otherwise the same refusals apply): `catalog_get`, `agent_get/create/update/remove`, `skill_get/create/update/patch/remove/fork/publish`, `publication_list/decide`, `project_create/update`, `repository_add/update/remove`, `definitions_import`.
- To change part of a skill, read it with `skill_get`, then use `skill_patch { id, version, … }`: `edits` replaces an exact piece of text in a file (it must appear once), `files` adds or replaces whole files, `remove` deletes files. Only what you send changes, so a one-file change never means resending the others. `skill_update` replaces every file and is for rewriting a skill completely.
- `definitions_import { folder }` (admins): loads a definitions folder (`config/instance.yaml`, `agents/`, `skills/`, `projects/`) from any source. Clone the repository first with your GitHub tools under `~/repos` or `~/work`; the folder must be inside the person's home. Existing definitions get a new version. Import skills before agents that use them, and check the primary agent first: a different `ceo` key creates a second primary.

## Repositories and Git
- Every change to a repository happens in a worktree (`worktree_create`), even with nobody else working on it: the person's copies are bare, and worktrees live in `/workspaces/<organization>/<person>`. Remove yours with `worktree_remove` once the work is pushed.
- Registering a repository on a project (admins) names it as the organization's; it never grants access. GitHub decides, per person, with their own login. Unregistered repositories are fine to work in: that is work without a project.
- If GitHub refuses a push because the person's login lacks a permission (for example `workflow`, needed for anything under `.github/workflows/`), say exactly that and tell them to open **Connectors → GitHub → Update permissions**, then push again. Never drop the file from the commit unless they say so, and never ask for a token. Change workflow files only when the work calls for it.
- To let the person see the work on their own computer, commit and push the branch, then follow `org-local-runner`; never ask them to set anything up.
- Commits use the person's own Git identity, taken from their GitHub account when they connect it. Read it with `git_identity_get`; change it with `git_identity_set` only when the person asks or agrees. Which email or branches to use is this organization's policy, in its own skills.

## Building and testing
- Builds, tests and services run in the worktree's environment in the workspace, a separate container: `env_up` prepares it, `env_exec` runs a command, `env_status` lists them, `env_down` stops them.
- You work out what the repository needs by reading it (package.json, .nvmrc, pyproject.toml, go.mod, pom.xml, Gemfile, migrations, docker-compose files, README). Nothing is preinstalled; packages come from conda-forge with the version you choose, and services (a database, a cache) start on their own `$PORT`. A repository needs no file of ours.
- If its tests use Docker, install the equivalent services instead. If preparing fails, read the error, adjust and try again.

## Requests
1. Clarify purpose, audience, success.
2. Draft in chat: skill `SKILL.md` (name, one-line trigger description, instructions), optional references; agent name, purpose, manager, skills, instructions.
3. Apply it with the tools above when the person asks, after confirming wide changes (replacing a primary agent, importing a whole folder). If the person's role does not allow it, say so and offer a proposal instead. A task is optional tracking only.
