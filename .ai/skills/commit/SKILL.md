---
name: commit
description: "Commit-message drafting and explicitly authorized Conventional Commit execution. Use ONLY when the user asks for a commit message or explicitly asks to commit the current bounded changes; never trigger for general Git, coding, branch, PR, release, or deployment requests."
---
# Detailed Commit Contract

This is the single global commit procedure. It drafts or, only where the current agent is permitted, creates one atomic Conventional Commit. Loading this skill never grants authorization or broadens an agent's permissions.

A commit and its validation text are evidence under `.ai/skills/work-management/references/work-management.md`; commit drafting or execution never authorizes an Issue comment, state transition, close, cancellation, reopen, Target Date update, PR action, or other lifecycle mutation.

## Trigger and Authorization

- A request for a **commit message**, message review, or message suggestion authorizes drafting only. Do not stage or commit.
- Only the user's explicit request to **commit the current bounded changes** authorizes one new commit attempt after the checks below.
- **Deterministic work-start exception:** an approved decision to start a planned versioned route authorizes the CTO, and only the CTO, to create the one empty kickoff commit required by the canonical GitFlow runbook when the branch head would otherwise equal its PR base. It needs no second commit prompt. Its exact subject is `chore(gitflow): initialize <SCOPE-NUMBER> <route> coordination`; it has the verified start SHA as sole parent, the same tree as that parent, and an empty body. It contains no product change. Any other commit still requires the ordinary explicit commit request.
- Explicit commit authorization does not authorize amend, push, tag, branch creation/switch/deletion, PR creation/merge, release, deploy, publication, hook bypass, unrelated staging, destructive cleanup, or submodule-pointer changes.
- Leaf agents remain unable to stage or commit, including after an explicit user commit request or approved work start. If current permissions deny execution, return the proposed message and state the boundary.
- Never infer authorization from completion, a branch name, an Issue, a previous commit request, or “finish the task.”
- Never infer work acceptance or closure from commit authorization or a successful commit.

## Atomicity and Preflight

Before an authorized commit, inspect status, the intended diff, any already-staged changes, and recent message style. Verify that every intended path is inside the work envelope and that the diff forms one coherent change.

**Corporate-email check.** Read the effective `git config user.email` and confirm it ends with `@arzov.com`. The Arzov organization ruleset enforces `commit_author_email_pattern` and `committer_email_pattern` as `ends_with @arzov.com` on `main`/`dev` in every repository, so a personal address produces a commit that is rejected later or permanently needs a bypass. If the effective address is not corporate, do not commit and do not reconfigure Git yourself: report the exact configured address, the rule it violates, and that the human must set a corporate address (for example `git config user.email <name>@arzov.com`), then wait. Silently committing with a personal address, or changing the human's Git identity without being asked, are both forbidden.

Stop without staging or committing if the candidate set is unrelated, logically separable, secret-bearing, generated release output, outside scope, or includes an unreviewed submodule-pointer change. Propose an atomic split and wait for the user to select the intended unit. Stage only the exact reviewed paths for the authorized unit; never use broad staging, `--amend`, `--no-verify`, hook modification, or destructive cleanup.

## Message Format

Use an English imperative header of at most 72 characters:

```text
type(scope): imperative summary

Context:
- Why this change is needed.

Changes:
- Durable description of the behavior or contract changed.

Validation:
- Exact command and result, or "Not run — <truthful reason>".
```

Allowed types are `feat`, `fix`, `chore`, `refactor`, `test`, `docs`, `build`, `ci`, `perf`, `style`, and `revert`. Add `Decisions`, `Impact`, `Issue`, or `Spec` sections only when applicable and known. Use the exact central reference (for example `Arzov/arz-org#123`) without inventing a closing keyword.

Never invent validation, coverage, references, decisions, impact, co-authors, issue numbers, spec paths, or outcomes. A cited spec path must use `.ai/specs/org-{feature}/` for company work or `projects/{project}/.ai/specs/{scope-code}-{feature}/` for ordinary project work; legacy `projects/{project}/specs/` is never a specification source. If validation did not run, say `Not run — <truthful reason>` rather than implying success. After an authorized successful commit, report the observed commit hash and exact included paths; do not perform a follow-on publication action.
