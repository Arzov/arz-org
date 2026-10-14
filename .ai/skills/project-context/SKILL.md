---
name: project-context
description: "Route-first project bootstrap. Read the README during kickoff; ask missing-context questions only after routes exist."
---
# Project Context Bootstrap

- Resolve `.ai/skills/work-management/references/work-management.md` → *Tracking Mode — Before Kickoff*. Route/Issue/spec requirements below are tracked-only; untracked context uses the authorized deliverable and detached workspace, without inventing records. Missing-context questions follow bounded kickoff/context inspection rather than nonexistent route receipts.
- Every project `README.md` is its context entrypoint. Read it during task kickoff; missing context never delays minimal route materialization.
- This skill never broadens an envelope or bypasses human gates.

## When It Applies

- Project work starts/resumes or lacks functional, structural, or boundary context.

| Scope of the work | Authoritative README |
|---|---|
| Ordinary project (`STG` Streeling, `ARZ` Arzov) | `projects/{project}/README.md` |
| Organization (`ORG` governance, agents, skills) | root `README.md` |
| Company workspace context | Workspace root `README.md` |

- The README stays authoritative; it never replaces the code and tests or the central Issue.

## Step 1 — Kickoff Context

1. Read the applicable README before selecting known child routes.
2. Use it plus the request to derive scope/repositories; absent facts become explicit task assumptions.
3. Materialize known child routes with the central route before questions; add only newly discovered routes during Planning.

## Step 2 — Handle Missing Context

| Role | Required response to missing context |
|---|---|
| CEO (`org-ceo`) | After kickoff, ask one grouped question set; capture durable answers; continue/re-dispatch |
| Worker (`org-worker`) | Report gaps to the CEO; stop only the affected package |

CEO obligations:

- Ask after route receipts; capture durable facts in the owning README and task-specific facts in the Issue/spec.
- Continue or re-dispatch within the existing routes; create newly identified child routes through GitFlow.

Worker restrictions:

- A worker never asks the human or edits outside allowed writes; the CEO owns questions and fan-in.

## Step 3 — Capture the Answer into the README

- Keep durable project facts in the README and transient state in the Issue/spec; preserve structure and language.
- README edits use an authorized task route.
