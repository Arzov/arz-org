---
name: arz-str-sdd
key: arzov/arz-str-sdd
description: "Specification-Driven Delivery for Arzov Control Tasks. Use when planning or executing a durable outcome through intent, delivery, evidence, and bounded work packages."
---
# Specification-Driven Delivery

Arzov Control Task documents own active specifications. `arz-org` owns reusable policies, agent bundles, skills, project registry, and repository artifacts; it does not create a duplicate active `spec.md` for each Task.

## Task Specification

For durable, complex, cross-repository, or high-risk work, create the Task in Arzov Control `Plan` mode and write its versioned `plan` document with:

1. **Intent** — problem, scope, exclusions, owner, and human gate.
2. **Delivery Plan** — approach, repositories, worktrees, dependencies, risks, and packages.
3. **Evidence** — acceptance criteria mapped to tests, static checks, provider receipts, or human review.
4. **Work Packages** — dependency DAG, executor (`ceo` or bounded `worker`), allowed paths, and mutation boundary.

The human approves the plan before production execution. Lock the approved Arzov Control plan document when the task and instance support locking; material change creates a new revision and returns to planning.

## Repository Work

- Worktrees only in repositories actually edited after plan approval; read `arz-org` configuration checkout without one. No central/child route prerequisite.
- Approved branches/PRs link to the Task; no default commit/push unless user requested or approved envelope names them. Arzov Control owns lifecycle/evidence/closure; GitHub code artifacts only.
- `worker` receives only a complete bounded package from `ceo`.
- Executable behavior remains test-first. Declarative artifacts use static/schema/lint/render/validate/dry-run/provider evidence.
- Skills/agents change only on explicit human request/manual operation, never incidental capture, prospective promotion, or automatic syncing. Bootstrap: `docs/installation/local.md`, clone and configure, not import.

## Evidence and Closure

The Task thread, plan revisions, artifacts, run receipts, and PR references are the active evidence record. `ceo` performs fan-in and the human accepts or requests changes. Historical repository specifications remain historical records; do not rewrite them into active task tracking.
