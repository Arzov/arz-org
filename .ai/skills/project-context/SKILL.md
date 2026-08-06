---
name: project-context
description: "Project-context bootstrap policy for any agent starting work inside a project. Triggers when work begins in a project directory (an ordinary project such as Streeling or Arzov, or the company workspace root): read that project's README for authoritative context before acting, and when required context is missing, route it so it is captured back into the README and never re-asked. Defines who reads, how a leaf reports missing context as a blocker instead of asking the user, and who is authorized to update the README."
---
# Project Context Bootstrap

Every project's `README.md` is its authoritative context entrypoint. An agent obtains context from that README before acting, and closes any gap by capturing the answer back into the README so no one has to ask again.

This file is a policy, not an authorization:

- It never broadens an agent's permissions.
- It never bypasses a human approval or mutation gate.
- It never moves envelope or fan-in ownership off a leader.
- It grants no Git/GitHub, deploy, spend, or outreach authority.

## When It Applies

- The agent starts work scoped to a project.
- The agent resumes work scoped to a project.
- The agent lacks the functional, structural, or boundary context to act correctly.

| Scope of the work | Authoritative README |
|---|---|
| Ordinary project (`STG` Streeling, `ARZ` Arzov) | `projects/{project}/README.md` |
| Company / `ORG` workspace-level context | Workspace root `README.md` |

The README stays authoritative. The derived knowledge layer (`knowledge-management`) is non-authoritative synthesis and never replaces the README, the code and tests, or the central Issue; it is updated separately under its own skill.

## Step 1 — Read the Project README First

1. Before investigating code, planning, or delegating, read the applicable README end to end.
2. Treat its context — what the project is, how it works, boundaries, scope/code, repositories, specification roots, artifacts — as the baseline.
3. Escalate to code, tests, or the central Issue only for authoritative state the README explicitly defers to them.

No agent guesses and proceeds on an invented assumption.

## Step 2 — Handle Missing Context by Role

| Role | Required response to missing context |
|---|---|
| Leader (`org-ceo`, `tch-cto`, `grw-cgo`) | Ask the human the specific unblocking question, capture the answer into the README, then continue or re-dispatch |
| Leaf (`tch-developer`, `grw-social-acquisition`) | Stop and report the exact missing context to the owning leader as a blocker |

Leader obligations:

1. Ask the human the specific question needed to unblock.
2. Capture the durable, factual part of the answer back into the applicable README, respecting that README's ownership and every normal mutation gate.
3. Perform that capture directly, or delegate it as a bounded documentation package to the leaf.
4. Continue or re-dispatch the work with the now-sufficient context.

Ownership of the two README kinds:

- An ordinary-project README is project-owned.
- The workspace root README is company governance.
- Only an authorized agent updates a README, within that ownership and the normal mutation gates.

Leaf restrictions:

- A leaf never asks the human.
- A leaf never edits outside its allowed writes.
- A leaf may edit a README only when that exact README path is in its allowed writes, and then only its content.
- A leaf never touches Git or GitHub state.
- The leader, not the leaf, asks the human and updates or delegates the update of the README.

## Step 3 — Capture the Answer into the README

- Keep the captured content durable and factual: what the project is or how it works.
- Keep transient task state out of the README; it stays in the central Issue.
- Add or extend the relevant section only; do not rewrite unrelated sections.
- Preserve native product names and existing structure.
- Match the README's existing style and language.
- Treat the capture as a working-tree documentation edit — never a commit, push, PR, or other external mutation.
- Never infer authorization for such a mutation from the capture; the normal Git/GitHub, publication, and human-approval gates stay separate.
