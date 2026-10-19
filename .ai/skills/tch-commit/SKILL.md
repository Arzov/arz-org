---
name: tch-commit
description: "Conventional Commit drafting and authorized execution. Use when the user requests a commit message/commit or an approved implementation envelope explicitly includes commits."
---
# Detailed Commit Contract

- Tracking: `.ai/skills/work-management/references/work-management.md` → *Tracking Mode — Before Kickoff*. Kickoff tracked-only; opt-out grants no automatic commit/branch/push/PR; later route actions need a compatible plan.
- Global atomic Conventional Commit procedure; skill loading grants no permission. Commit/validation are evidence, never Issue comments, state/Target Date changes, PR actions, closure/cancellation/reopen or other lifecycle authorization.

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

- No amend, push, tag, branch creation/switch/deletion, PR creation/merge, release, deploy, publication, hook bypass, unrelated staging or destructive cleanup; no submodules/gitlinks.
- Any agent may stage/commit when its envelope authorizes it and runtime permissions allow it; provider denial is reported as external.
- Commit authorization or a successful commit never implies work acceptance or closure.

## Preflight

1. Resolve registered repository via `project-context`; verify expected remote/Git identity before reads/mutations. Inspect status, intended/staged diffs and recent message style.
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
| Optional sections | Add `Decisions`, `Impact`, `Issue`, or `Spec` only when applicable and known |
| Central reference | Exact form such as `Arzov/arz-org#123`, with no invented closing keyword |
| Spec path | Organization: `.ai/specs/{scope}-{issue}-{slug}/spec.md`; project: `.ai/projects/{project}/specs/{scope}-{issue}-{slug}/spec.md`; scope follows governed content, number the central Issue |
| Legacy path | Historical records preserved, never active specification sources |
| Validation line | `Not run — <truthful reason>` when validation did not run; never imply success |

- Never invent validation, coverage, references, decisions, impact, co-authors, issue numbers, spec paths, or outcomes.
- After an authorized successful commit, report the observed commit hash and the exact included paths, and perform no follow-on publication action.
