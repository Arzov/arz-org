---
name: project-context
description: "Project-context bootstrap policy for any agent starting work inside a project. Triggers when work begins in a project directory (an ordinary project such as Streeling or Arzov, or the company workspace root): read that project's README for authoritative context before acting, and when required context is missing, route it so it is captured back into the README and never re-asked. Defines who reads, how a leaf reports missing context as a blocker instead of asking the user, and who is authorized to update the README."
---
# Project Context Bootstrap

Every project's `README.md` is its authoritative context entrypoint. Before acting inside a project, obtain context from that README; when the README lacks context you need, close the gap by capturing the answer back into the README so no one has to ask again. This makes project READMEs self-reinforcing and stops agents from repeatedly asking the human what a project is or how it works.

This skill is a **policy**, not an authorization. It never broadens an agent's permissions, never bypasses human approval or mutation gates, and never moves envelope or fan-in ownership off a leader.

## When this applies

- You start, or resume, work scoped to a project.
- You lack the functional, structural, or boundary context to act correctly.

Which README is authoritative:

| Scope of the work | Authoritative README |
|---|---|
| Ordinary project (e.g. `STG` Streeling, `ARZ` Arzov) | `projects/{project}/README.md` |
| Company / `ORG` workspace-level context | Workspace root `README.md` |

The README is the authoritative source. The derived knowledge layer (`knowledge-management`) is non-authoritative synthesis and never replaces the README, code/tests, or the central Issue.

## Step 1 — Read the project README first

Before investigating code, planning, or delegating, read the applicable README end to end. Treat its context (what the project is, how it works, boundaries, scope/code, repositories, specification roots, artifacts) as the baseline. Only escalate to code, tests, or the central Issue for authoritative state the README explicitly defers to them.

## Step 2 — Handle missing context by role

If the README does not carry context you genuinely need, the response depends on your role. Never guess and proceed on an invented assumption.

### Orchestrator / leader (`org-ceo`, `tch-cto`, `grw-cgo`)

1. Ask the human the specific question needed to unblock.
2. Once answered, capture the durable, factual part of that answer back into the applicable README — respecting that README's ownership and permissions (an ordinary-project README is project-owned; the workspace root README is company governance), and every normal mutation gate. Do this directly or delegate it as a bounded documentation package to your leaf.
3. Then continue or (re)dispatch the work with the now-sufficient context.

### Leaf (`tch-developer`, `grw-social-acquisition`)

A leaf **never asks the human** and **never edits outside its allowed writes**. When reality (missing context) conflicts with the envelope, per the delegation contract the leaf stops and reports the exact missing context as a **blocker** to its owning leader. The leader — not the leaf — asks the human and updates (or delegates the update of) the README. A leaf may edit a README only when that exact README path is in its allowed writes, and even then only content, never Git/GitHub state.

## Step 3 — Capture the answer into the README

When an authorized agent records the answer:

- Keep it durable and factual: what the project is or how it works, not transient task state (transient state stays in the central Issue).
- Add or extend the relevant section; do not rewrite unrelated sections.
- Preserve native product names and existing structure.
- Match the README's existing style and language.

The capture is a working-tree documentation edit. It is **not** a commit, push, PR, or any external mutation, and it never infers authorization to perform one — normal permission and human-approval gates for Git/GitHub/publication still apply and stay separate.

## Boundaries

- The skill authorizes nothing. It does not grant Git/GitHub, deploy, spend, or outreach authority, and it cannot broaden a leaf's permissions.
- A leaf never asks the human and never writes outside its allowed writes; it reports missing context as a blocker.
- Only an authorized agent updates a README, within that README's ownership and the normal mutation gates.
- The README stays authoritative; the derived knowledge wiki is not a substitute and is updated separately under `knowledge-management` when it applies.
