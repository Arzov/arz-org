---
name: str-sdd
description: "Specification-Driven Delivery for Arzov Paperclip Tasks. Use when planning or executing a durable outcome through intent, delivery, evidence, and bounded work packages."
---
# Specification-Driven Delivery

Paperclip Task documents own active specifications. `arz-org` owns reusable policies, agent bundles, skills, project registry, and repository artifacts; it does not create a duplicate active `spec.md` for each Task.

## Task Specification

For durable, complex, cross-repository, or high-risk work, create the Task in Paperclip `Plan` mode and write its versioned `plan` document with:

1. **Intent** — problem, scope, exclusions, owner, and human gate.
2. **Delivery Plan** — approach, repositories, worktrees, dependencies, risks, and packages.
3. **Evidence** — acceptance criteria mapped to tests, static checks, provider receipts, or human review.
4. **Work Packages** — dependency DAG, executor (`ceo` or bounded `worker`), allowed paths, and mutation boundary.

The human approves the plan before production execution. Lock the approved Paperclip plan document when the task and instance support locking; material change creates a new revision and returns to planning.

## Repository Work

- A Paperclip Task creates an isolated worktree only after its plan identifies repository work.
- Implementation uses normal branches and pull requests. The Task links its PR as an external reference.
- `worker` receives only a complete bounded package from `ceo`.
- Executable behavior remains test-first. Declarative artifacts use static/schema/lint/render/validate/dry-run/provider evidence.

## Evidence and Closure

The Task thread, plan revisions, artifacts, run receipts, and PR references are the active evidence record. `ceo` performs fan-in and the human accepts or requests changes. Historical repository specifications remain historical records; do not rewrite them into active task tracking.
