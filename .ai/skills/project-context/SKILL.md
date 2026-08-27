---
name: project-context
description: "Project-context bootstrap policy for any agent starting work inside a project. Read the applicable README before acting; the CEO asks for missing durable context and workers report blockers."
---
# Project Context Bootstrap

- Every project's `README.md` is its authoritative context entrypoint; an agent obtains context from that README before acting and closes any gap by capturing the answer back into the README so no one has to ask again.
- This file does not broaden an envelope, bypass human gates, or move fan-in ownership; runtime-exposed tools remain available for exact authorized actions.

## When It Applies

- The agent starts work, resumes work, or lacks the functional, structural, or boundary context to act correctly — scoped to a project.

| Scope of the work | Authoritative README |
|---|---|
| Ordinary project (`STG` Streeling, `ARZ` Arzov) | `projects/{project}/README.md` |
| Company / `ORG` workspace-level context | Workspace root `README.md` |

- The README stays authoritative; the derived knowledge layer (`knowledge-management`) is non-authoritative synthesis and never replaces the README, the code and tests, or the central Issue, and is updated separately under its own skill.

## Step 1 — Read the Project README First

1. Before investigating code, planning, or delegating, read the applicable README end to end.
2. Treat its context — what the project is, how it works, boundaries, scope/code, repositories, specification roots, artifacts — as the baseline.
3. Escalate to code, tests, or the central Issue only for authoritative state the README explicitly defers to them.

- No agent guesses and proceeds on an invented assumption.

## Step 2 — Handle Missing Context

| Role | Required response to missing context |
|---|---|
| CEO (`org-ceo`) | Ask the human the specific unblocking question, capture the answer into the README, then continue or re-dispatch |
| Worker (`org-worker`) | Stop and report the exact missing context to the CEO as a blocker |

CEO obligations:

- Ask the human the specific question needed to unblock.
- Capture the durable, factual part of the answer back into the applicable README, respecting that README's ownership and every normal mutation gate, directly or through a bounded worker package.
- Continue or re-dispatch the work with the now-sufficient context.
- Ownership of the two README kinds: an ordinary-project README is project-owned; the workspace root README is company governance; only an authorized agent updates a README, within that ownership and the normal mutation gates.

Worker restrictions:

- A worker never asks the human or edits outside allowed writes; Git/GitHub use requires exact field-10 authorization.
- A worker may edit a README only when that exact path is allowed; the CEO asks the human and owns the update and fan-in.

## Step 3 — Capture the Answer into the README

- Keep the captured content durable and factual (what the project is or how it works); keep transient task state out of the README — it stays in the central Issue.
- Add or extend the relevant section only; preserve native product names and existing structure and match the README's existing style and language.
- Treat the capture itself as a documentation edit; commit/push/PR or other external mutation occurs only when the envelope names it exactly.
