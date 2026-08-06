---
name: project-context
description: "Project-context bootstrap policy for any agent starting work inside a project. Triggers when work begins in a project directory (an ordinary project such as Streeling or Arzov, or the company workspace root): read that project's README for authoritative context before acting, and when required context is missing, route it so it is captured back into the README and never re-asked. Defines who reads, how a leaf reports missing context as a blocker instead of asking the user, and who is authorized to update the README."
---
# Project Context Bootstrap

- Every project's `README.md` is its authoritative context entrypoint; an agent obtains context from that README before acting and closes any gap by capturing the answer back into the README so no one has to ask again.
- This file is a policy, not an authorization: it never broadens permissions, bypasses a human approval or mutation gate, moves envelope or fan-in ownership off a leader, or grants Git/GitHub, deploy, spend, or outreach authority.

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

## Step 2 — Handle Missing Context by Role

| Role | Required response to missing context |
|---|---|
| Leader (`org-ceo`, `tch-cto`, `grw-cgo`) | Ask the human the specific unblocking question, capture the answer into the README, then continue or re-dispatch |
| Leaf (`tch-developer`, `grw-social-acquisition`) | Stop and report the exact missing context to the owning leader as a blocker |

Leader obligations:

- Ask the human the specific question needed to unblock.
- Capture the durable, factual part of the answer back into the applicable README, respecting that README's ownership and every normal mutation gate — directly, or by delegating it as a bounded documentation package to the leaf.
- Continue or re-dispatch the work with the now-sufficient context.
- Ownership of the two README kinds: an ordinary-project README is project-owned; the workspace root README is company governance; only an authorized agent updates a README, within that ownership and the normal mutation gates.

Leaf restrictions:

- A leaf never asks the human, never edits outside its allowed writes, and never touches Git or GitHub state.
- A leaf may edit a README only when that exact README path is in its allowed writes, and then only its content; the leader, not the leaf, asks the human and updates or delegates the update of the README.

## Step 3 — Capture the Answer into the README

- Keep the captured content durable and factual (what the project is or how it works); keep transient task state out of the README — it stays in the central Issue.
- Add or extend the relevant section only; preserve native product names and existing structure and match the README's existing style and language.
- Treat the capture as a working-tree documentation edit — never a commit, push, PR, or other external mutation; never infer authorization for such a mutation from the capture; the normal Git/GitHub, publication, and human-approval gates stay separate.