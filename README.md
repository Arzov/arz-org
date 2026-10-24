# Arzov Agent and Skill Repository

Versioned agents, skills, and company policies for Arzov. Paperclip owns work planning, assignment, evidence, and Task closure. GitHub owns repositories, branches, labels, commits, and pull requests.

## Install in Paperclip

Ask an existing Paperclip agent:

> Clone or verify `https://github.com/Arzov/arz-org` in an authorized host directory, then follow `.ai/paperclip/bootstrap.md` to configure the existing Arzov company, CEO, workers, and canonical skills. Use `agents/` and `skills/arzov/`; ignore the Claude, Codex, and OpenCode compatibility files. Do not import a company package. Show the bounded configuration changes, honor approvals, preserve existing identities, and validate before activation. Never process credential values.

The installing agent verifies the clone and applies supported Paperclip configuration operations. Missing authentication, permissions, or capabilities are reported—not bypassed. See [bootstrap](.ai/paperclip/bootstrap.md) and [connectors](.ai/paperclip/connectors.md).

## Sources

| Concern | Canonical source |
|---|---|
| CEO | `agents/ceo/`; role `ceo`, Codex adapter |
| Workers | `agents/worker-{claude,codex,opencode}/`; role `general`, matching adapters, direct reports to CEO |
| Shared Worker behavior | `skills/arzov/arz-str-worker/SKILL.md`; general-purpose bounded execution, no delegation |
| Skills | `skills/arzov/{project}-{department}-{capability}/`; 17 skills, [catalog](SKILLS.md) |
| Projects | `.ai/projects/registry.yaml` and `.ai/projects/{project}/`; `arz` is the organizational Arzov project, `stg` is Streeling |
| Runtime policy | `.ai/paperclip/`; credentials, connections, budgets, and runtime IDs remain outside Git |
| Direct client adapters | `.agents/skills/`, `.claude/`, `.codex/agents/`, `.opencode/`, `CLAUDE.md`, `opencode.json`; thin redirects, ignored by Paperclip bootstrap |

## Work and Repository Boundaries

| Work | Required workspace |
|---|---|
| Read agents, skills, or project context | Verified `arz-org` checkout; no extra worktree |
| Change only `stg-api` | Isolated worktree in `stg-api` only |
| Change multiple code repositories | One isolated worktree in each repository actually edited |
| Explicitly change an agent, skill, or company policy | Isolated worktree in `arz-org`, like any other edited repository |
| Code work with no requested configuration change | No central `arz-org` route, PR, skill candidate, or automatic repository update |

- Independent clones, not submodules; verify target identity and preserve dirty/unrelated work. Normal branch/PR workflow; commits and pushes only when requested or explicitly authorized.
- Paperclip Task/plan owns acceptance, dependencies, evidence, and final resolution. PR merge does not close a Task automatically; human acceptance is recorded and the lifecycle is changed in Paperclip.
- Add or modify skills only through manual user edits or an explicit human request, including a Paperclip Task. No candidate registry, automatic creation, promotion, or incidental synchronization.

## Safety and Validation

| Concern | Owner / boundary |
|---|---|
| Tools | [Connector baseline](.ai/paperclip/connectors.md); authorized Paperclip connection first, audited native fallback; Git remains local for worktrees and commits |
| GCP | Approved integration when supported, otherwise active user's `gcloud`; no silent identity switch; exact authorization before PRD mutation |
| Drive | [Corporate identity and storage](skills/arzov/arz-str-core/references/google-drive.md); verified corporate access, no personal fallback |
| Secrets | Authorized runtime store, never Git, prompts, or Task evidence; connections user-controlled |
| Human gates | Lifecycle, merge, spend, publication, deployment, outreach, irreversible actions, and production changes retain applicable approval gates |
| Engineering | [Quality](skills/arzov/arz-tch-engineering-quality/SKILL.md); test-first executable changes, static/schema/provider evidence for declarative changes; actual results only |
| GitFlow | [Per-repository guide](skills/arzov/arz-tch-technology/references/gitflow-guide.md); `main`/`dev`, isolated worktrees only where changes occur |
| Clients | Reload affected clients after adapter changes; quit and restart OpenCode; discovery and enforcement require observed validation |

Operational documentation and configuration are English. Static checks are not installation evidence; source changes do not automatically reconfigure Paperclip.
