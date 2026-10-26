# Arzov Control Work Tracking Contract

Active owner: [Task policy](../../arz-str-work-management/references/task-policy.md). GitHub supports code delivery, never task lifecycle.

## Records and Authority

| Concern | Owner / contract |
|---|---|
| Objective, steps, dependencies, plan | Arzov Control Task and versioned plan; one authoritative operational record |
| Progress, blockers, evidence | Task thread, artifacts, run receipts, acceptance mapping; preserve executor and revision |
| Acceptance, closure, cancellation, reopen | Explicit human decision recorded in Arzov Control; CEO fan-in, never worker acceptance |
| GitHub | Repositories, branches, labels, commits, PRs only; no Issue/Project task automation or duplicate lifecycle |
| Scope | `ARZ` Arzov (organization, governance and products); `STG` Streeling; equals the task project; independent of repository prefix |
| Department | [Standards catalog](standards.md#departments-and-accountability) |
| Task reference | Actual Arzov Control Task identifier or approved stable reference; never invent a numeric GitHub Issue |
| Repository work | Only edited repositories need worktrees; read `arz-org` checkout as configuration without one |

## Delivery and Evidence

1. Identify Task, approved plan, scope, exact paths, dependencies, acceptance, validation, and mutation boundary.
2. Allocate only required edited-repository routes under [GitFlow](../../arz-tch-technology/references/gitflow-guide.md); no central/child prerequisite or submodules.
3. Link authorized PRs and provider artifacts to the Task; no closing keywords for a GitHub lifecycle record.
4. Report observed commands, executor/results, omissions, risks, and blockers; missing output remains unverified.
5. CEO maps evidence to acceptance; human decides closure. A commit, PR merge, passing check, or date never closes a Task automatically.

## Mutation Boundary

| Trigger | Action |
|---|---|
| Conversation / Ask mode | No Task or repository route mutation |
| Approved bounded work | Execute exact allowed operations; preserve unrelated work and verify receipts |
| Commit or push | Explicit user request or approved envelope naming the operation; no task-start exception |
| Skills / agents | Explicit human request/manual edit only; never incidental work, prospective promotion, or automatic synchronization |
| Irreversible, credential-exposing, ambiguous, wide-blast | Warn and obtain exact human confirmation |
| Publication, deployment, spend, outreach | Separate exact authorization; otherwise `NOT PERFORMED` |
| Provider denial | Report denied operation; never request credentials, change identity, or invent authority |
