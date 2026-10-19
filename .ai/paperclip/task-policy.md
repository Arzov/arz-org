# Paperclip Task Policy

Paperclip Tasks are Arzov's operational tracking record. This policy preserves the Arzov way of working.

## Lifecycle

1. A human request creates or updates a Paperclip Task in `Plan` mode when scope, acceptance, or delivery is not approved.
2. The `ceo` defines intent, acceptance, dependencies, evidence, and work packages. The human approves the plan before production execution.
3. Repository work uses an isolated worktree and a normal Git branch. Independent path-disjoint packages may be assigned to `worker`.
4. The selected harness implements only the approved package, records actual evidence, commits, pushes, and opens a pull request.
5. The `ceo` performs evidence fan-in. Human approval remains required for closure and any external irreversible, spend, publication, deployment, or production action.

## Agent Rules

- `CEO-{Provider}` agents are harness-specific replicas of one logical CEO role. The selected CEO owns decisions, planning, skill selection, delegation decisions, and evidence fan-in for its active Task.
- Every CEO replica receives the same `ceo` instruction bundle and applicable repository-backed skills. Do not allow multiple CEO replicas to execute the same Task or routine concurrently.
- `worker` receives a complete bounded package only. It never delegates, changes lifecycle, accepts work, or infers approval for merge, deployment, publication, spend, outreach, or destructive cleanup.
- Departmental skills classify expertise. They do not create additional agents or management layers.

## Git and GitHub

- Paperclip-created work follows the repository's `main`/`dev` GitFlow and branch grammar.
- Never push directly to a permanent branch. Use a branch and pull request.
- GitHub labels remain available. GitHub Issues and the GitHub Project are historical references after their Paperclip migration is reconciled.
- A GitHub URL recorded in a Task is an external reference, not a second lifecycle record.

## Project Skills

- A project Task may identify a reusable project-specific procedure and propose or create a Paperclip skill.
- The durable source is the project workspace in `arz-org`: `.ai/projects/{project}/skills/{project-acronym}-{department-prefix}-{capability}/SKILL.md`.
- A Paperclip-created skill is provisional until the assigned Task writes it to that path in an isolated `arz-org` worktree, commits it, and opens a pull request.
- After the approved repository change is integrated, Paperclip refreshes or imports the repository-backed skill and attaches it only to the agents that need it.
- Do not leave a Paperclip-managed-only copy as the canonical project skill. Skills without a reusable procedure, trigger description, and validation contract remain Task artifacts rather than skills.

## Safety

- Keep secrets in Paperclip's secret store or the authorized host secret manager; never in repository files, Task comments, prompts, exports, or pull requests.
- Configure the smallest necessary Paperclip connection, trust, and budget scope for each agent.
- Use execution-policy human approvals for work requiring an approval gate.
