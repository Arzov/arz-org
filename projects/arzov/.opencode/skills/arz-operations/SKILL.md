---
name: arz-operations
description: "Arzov agentic-operations context for central Issues, future GitFlow Actions, future local Canvas, and project skills. Use ONLY when work targets Arzov/arz-workspace operations policy or projects/arzov agent artifacts."
---

# Arzov Operations

This active project skill specializes company policy for the `arz` project. Global policy always wins: this skill cannot broaden permissions or weaken security, delegation, human approval, TDD for executable behavior, clean coverage, or quality gates.

## Stable Context

- Repository: `Arzov/arz-workspace`; project code: `arz`.
- Initial leaders are `org-ceo`, `tch-cto`, and `grw-cgo`; leaves are `tch-developer` and `grw-social-acquisition`.
- Global agent/runtime policy lives under root `.opencode/`; this skill provides project context only.
- Credentials, environment values, signing material, release artifacts, `.git`, and submodule pointers remain protected.

## Central Issues Policy

- Future operational work is tracked in central `Arzov/arz-workspace` Issues, never a GitHub Project.
- An initiative may have only one level of executable child Issues. State, ownership, and progress belong in those Issues rather than duplicated spec checklists.
- Visible work IDs use uppercase `ARZ-{central-issue-number}`; branch IDs use lowercase `arz-{central-issue-number}`.
- Executing-repository PRs reference the central child Issue. Only the final completing PR may use a closing keyword.
- Issue taxonomy, forms, labels, and automation are intended policy; their presence must not be inferred. One exact Issue creation may be separately authorized and routed to the CTO under the global `github-operations` skill, but this project skill grants no mutation authority.

## Future GitFlow Policy

Future repository Actions may implement the canonical Technology GitFlow contract; this skill does not claim those Actions or rulesets are installed. Permanent branches are `main` and `dev`; approved temporary prefixes are `feat`, `fix`, `chore`, `rel`, `hfx`, and `backport`. Start operations create branches only, reconciliation is idempotent and opens at most one backport PR, cleanup protects permanent branches, and release-process automation remains separate from deployment.

Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively for local execution and is never provisioned, deployed, or managed by CI/infrastructure. CI/infrastructure manages only DEV and PRD: development prereleases target DEV; release candidates and final releases target PRD.

## Future Local Canvas Policy

A future implementation may live under `apps/canvas/`, but this skill does not authorize or represent Canvas code, hosting, or deployment. The contract is loopback-only, read-only GitHub-to-local sync, token-safe, telemetry-free, and remote-database-free. A token-free local snapshot may support startup and manual refresh with visible stale/offline state; malformed Issues must be isolated instead of breaking the view.

## Project-Skill Lifecycle

- Active project skills use `projects/arzov/.opencode/skills/arz-{capability}/SKILL.md` and only the `arz-` prefix.
- Repeated-work proposals stay under `projects/arzov/.opencode/skill-candidates/arz-{capability}/`, contain no `SKILL.md`, and remain outside discovery.
- Promotion is manual and requires owner, scope, trigger/non-trigger, example, validation, permissions/security, PR, and CI review. It is never performed by candidate generation.

## Boundaries

- Use this skill for Arzov operational decisions and agent-layer artifacts; do not use it as authority for unrelated projects or product behavior.
- Treat GitFlow Actions/rulesets and Canvas as policy-only future operations. Central-Issue creation remains external and is available only through a separate exact authorization and the narrow global `github-operations` procedure.
- Never infer authorization to mutate Git/GitHub state, external systems, protected repositories, credentials, or generated/release artifacts.
