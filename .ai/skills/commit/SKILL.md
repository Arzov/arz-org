---
name: commit
description: "Commit-message drafting and explicitly authorized Conventional Commit execution. Use ONLY when the user asks for a commit message or explicitly asks to commit the current bounded changes; never trigger for general Git, coding, branch, PR, release, or deployment requests."
---
# Detailed Commit Contract

Single global commit procedure. It drafts one atomic Conventional Commit, or creates it where the current agent is permitted. Loading this skill grants no authorization and broadens no permission.

- A commit and its validation text are evidence under `.ai/skills/work-management/references/work-management.md`.
- Commit drafting or execution never authorizes an Issue comment, a state transition, a close, a cancellation, a reopen, a Target Date update, a PR action, or any other lifecycle mutation.

## Trigger and Authorization

| Trigger | What it authorizes |
|---|---|
| Request for a commit message, message review, or message suggestion | Drafting only — never stage, never commit |
| User's explicit request to commit the current bounded changes | One new commit attempt, after the preflight below |
| Approved decision to start a planned versioned route | The CTO alone creates the one empty GitFlow kickoff commit, with no second commit prompt |
| Anything else (completion, branch name, Issue, prior commit request, "finish the task") | Nothing — never infer authorization |

Deterministic work-start exception, in full:

- The CTO, and only the CTO, may create the kickoff commit, and only when the branch head would otherwise equal its PR base.
- Its exact subject is `chore(gitflow): initialize <SCOPE-NUMBER> <route> coordination`.
- It has the verified start SHA as sole parent, the same tree as that parent, and an empty body.
- It contains no product change.
- Every other commit still requires the ordinary explicit commit request.

Boundaries that explicit commit authorization never crosses:

- It does not authorize amend, push, tag, branch creation/switch/deletion, PR creation/merge, release, deploy, publication, hook bypass, unrelated staging, destructive cleanup, or submodule-pointer changes.
- Leaf agents still cannot stage or commit, including after an explicit user commit request or an approved work start.
- If current permissions deny execution, the agent returns the proposed message and states the boundary.
- Commit authorization or a successful commit never implies work acceptance or closure.

## Preflight

1. Inspect status, the intended diff, any already-staged changes, and the recent message style.
2. Verify every intended path sits inside the work envelope.
3. Verify the diff forms one coherent change.
4. Run the corporate-email check below.
5. Stage only the exact reviewed paths for the authorized unit.

### Corporate-email check

The Arzov organization ruleset enforces `commit_author_email_pattern` and `committer_email_pattern` as `ends_with @arzov.com` on `main` and `dev` in every repository, so a personal address produces a commit that is rejected later or permanently needs a bypass.

- Read the effective `git config user.email` and confirm it ends with `@arzov.com`.
- if the effective address is not corporate → do not commit.
- if the effective address is not corporate → do not reconfigure Git yourself.
- if the effective address is not corporate → report the exact configured address, the rule it violates, and that the human must set a corporate address (for example `git config user.email <name>@arzov.com`), then wait.
- Committing silently with a personal address is forbidden.
- Changing the human's Git identity unasked is forbidden.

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
| Spec path | `.ai/specs/org-{feature}/spec.md` for company work, `projects/{project}/.ai/specs/{scope-code}-{feature}/spec.md` for ordinary project work |
| Legacy path | `projects/{project}/specs/` is never a specification source |
| Validation line | `Not run — <truthful reason>` when validation did not run; never imply success |

- Never invent validation, coverage, references, decisions, impact, co-authors, issue numbers, spec paths, or outcomes.
- After an authorized successful commit, report the observed commit hash and the exact included paths.
- After an authorized successful commit, perform no follow-on publication action.
