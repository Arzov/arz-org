---
name: commit
description: "Conventional Commit drafting and authorized execution. Use when the user requests a commit message/commit or an approved implementation envelope explicitly includes commits."
---
# Detailed Commit Contract

- Resolve tracking mode first: `.ai/skills/work-management/references/work-management.md` → *Tracking Mode — Before Kickoff*. Task-start kickoff authorization below is tracked-only; explicit opt-out authorizes no automatic commit, branch, push, or PR. Later route-dependent actions require a separately agreed compatible plan.
Single global commit procedure. It drafts one atomic Conventional Commit, or creates it where the current agent is permitted. Loading this skill grants no authorization and broadens no permission.

- A commit and its validation text are evidence under `.ai/skills/work-management/references/work-management.md`.
- Commit drafting or execution never authorizes an Issue comment, a state transition, a close, a cancellation, a reopen, a Target Date update, a PR action, or any other lifecycle mutation.

## Trigger and Authorization
| Trigger | What it authorizes |
|---|---|
| Request for a commit message, message review, or message suggestion | Drafting only — never stage, never commit |
| User's explicit request to commit the current bounded changes | One new commit attempt after preflight |
| Approved implementation envelope explicitly including commits | Atomic commits for that bounded package after each preflight |
| Task-start intent | Its deterministic empty GitFlow kickoff when required |
| Anything else | Draft only; never infer authorization from validation or completion |

Deterministic task-start exception:
- The CEO or delegated operator may create the kickoff, only when branch head would otherwise equal PR base.
- Its exact subject is `chore(gitflow): initialize <SCOPE-NUMBER> <route> coordination`.
- It has the verified start SHA as sole parent, the same tree as that parent, and an empty body; it contains no product change.
- Every other commit requires either explicit commit language or an implementation envelope that names commits.

Boundaries that explicit commit authorization never crosses:

- It does not authorize amend, push, tag, branch creation/switch/deletion, PR creation/merge, release, deploy, publication, hook bypass, unrelated staging, destructive cleanup, or submodule-pointer changes.
- Any agent may stage/commit when its envelope authorizes it and runtime permissions allow it; provider denial is reported as external.
- Commit authorization or a successful commit never implies work acceptance or closure.

## Preflight

1. Inspect status, the intended diff, any already-staged changes, and the recent message style.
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

- Stop without staging or committing when the candidate set is unrelated, logically separable, secret-bearing, generated release output, outside scope, or includes an unreviewed submodule-pointer change.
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
| Optional sections | Add `Decisions`, `Impact`, `Issue`, or `Spec` only when applicable and known |
| Central reference | Exact form such as `Arzov/arz-org#123`, with no invented closing keyword |
| Spec path | `.ai/specs/org-{issue}-{feature}/spec.md` for organization work, `projects/arzov/.ai/specs/arz-{issue}-{feature}/spec.md` for Arzov project work, `projects/{project}/.ai/specs/{scope-code}-{issue}-{feature}/spec.md` for other project work; prefix follows the domain, number follows the central Issue |
| Legacy path | `projects/{project}/specs/` is never a specification source |
| Validation line | `Not run — <truthful reason>` when validation did not run; never imply success |

- Never invent validation, coverage, references, decisions, impact, co-authors, issue numbers, spec paths, or outcomes.
- After an authorized successful commit, report the observed commit hash and the exact included paths, and perform no follow-on publication action.
