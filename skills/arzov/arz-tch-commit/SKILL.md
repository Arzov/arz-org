---
name: arz-tch-commit
key: arzov/arz-tch-commit
description: "Conventional Commit drafting and authorized execution. Use when the user requests a commit message/commit or an approved implementation envelope explicitly includes commits."
---
# Detailed Commit Contract

- Tracking: `skills/arzov/arz-str-work-management/references/task-policy.md`. An Arzov Control Task and approved plan authorize repository work; Ask-mode conversation grants no automatic commit, branch, push, or PR.
- Global atomic Conventional Commit procedure; loading grants no permission. Commit/validation are Arzov Control evidence, never Task lifecycle, PR actions, acceptance, or closure authorization.

## Trigger and Authorization
| Trigger | What it authorizes |
|---|---|
| Request for a commit message, message review, or message suggestion | Drafting only — never stage, never commit |
| User's explicit request to commit the current bounded changes | One new commit attempt after preflight |
| Approved implementation envelope explicitly including commits | Atomic commits for that bounded package after each preflight |
| Task-start intent | No commit or push; no empty coordination/kickoff exception |
| Anything else | Draft only; never infer authorization from validation or completion |

Every commit requires explicit user commit language or an approved envelope naming commits; push requires its own explicit authorization. No empty coordination commits or automatic task-start publication.

Boundaries that explicit commit authorization never crosses:

- No amend, push, tag, branch creation/switch/deletion, PR creation/merge, release, deploy, publication, hook bypass, unrelated staging or destructive cleanup; no submodules/gitlinks.
- Any agent may stage/commit when its envelope authorizes it and runtime permissions allow it; provider denial is reported as external.
- Commit authorization or a successful commit never implies work acceptance or closure.

## Preflight

1. Resolve via `arz-tch-project-context`; verify expected remote/Git identity. Inspect status, intended/staged diffs, `git log --oneline -10`; preserve unrelated work.
2. Verify every intended path sits inside the work envelope.
3. Verify the diff forms one coherent change.
4. Run the corporate-email check below.
5. Stage only the exact reviewed paths for the authorized unit.

### Corporate-email check

- The Arzov organization ruleset enforces `commit_author_email_pattern` and `committer_email_pattern` as `ends_with @arzov.com` on `main` and `dev` in every repository, so a personal address produces a commit that is rejected later or permanently needs a bypass.
- Read the effective `git config user.email` and confirm it ends with `@arzov.com`.
- if the effective address is not corporate → do not commit, do not reconfigure Git yourself, and report the exact configured address, the rule it violates, and that the human must set a corporate address (for example `git config user.email <name>@arzov.com`), then wait.
- Committing silently with a personal address is forbidden; changing the human's Git identity unasked is forbidden.

### Stop conditions

- Stop without staging/committing: unrelated, separable, secret-bearing, generated release output, out-of-scope changes or gitlinks.
- On any stop condition, propose an atomic split and wait for the user to select the intended unit.
- Never use broad staging, `--amend`, `--no-verify`, hook modification, or destructive cleanup.

## Message Format

English imperative header of at most 72 characters:

```text
type(scope): imperative summary

Context:
- Why this change is needed.

Changes:
- Durable description of the behavior or contract changed.

Validation:
- Exact command and result, or "Not run — <truthful reason>".
```

| Element | Rule |
|---|---|
| Type | One of `feat`, `fix`, `chore`, `refactor`, `test`, `docs`, `build`, `ci`, `perf`, `style`, `revert` |
| Optional sections | Add `Decisions`, `Impact`, `Task`, or `Plan` only when applicable and known |
| Task reference | Actual Arzov Control Task/plan reference; no required GitHub Issue or invented closing keyword |
| Spec path | Active specification: Arzov Control Task/plan under `skills/arzov/arz-str-work-management/references/task-policy.md`; cite historical `.ai/specs/` or `.ai/projects/{project}/specs/` only when applicable, never create a duplicate active spec or Issue |
| Legacy path | Historical records preserved, never active specification sources |
| Validation line | `Not run — <truthful reason>` when validation did not run; never imply success |

- Never invent validation, coverage, references, decisions, impact, co-authors, issue numbers, spec paths, or outcomes.
- After an authorized successful commit, report the observed commit hash and the exact included paths, and perform no follow-on publication action.
