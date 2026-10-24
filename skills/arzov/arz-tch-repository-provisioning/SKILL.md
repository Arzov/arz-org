---
name: arz-tch-repository-provisioning
key: arzov/arz-tch-repository-provisioning
description: "Provision new Arzov project repositories with the standard DEV and PRD environments and deployment branch policies. Use only when creating or initializing a new repository."
---
# Repository Provisioning

New/initialized repositories only; existing-repository mutation requires separate explicit authorization.

## Standard environments

| Environment | Allowed deployment branch patterns |
|---|---|
| `dev` | `chore/*`, `dev`, `feat/*`, `fix/*` |
| `prd` | `hfx/*`, `main`, `rel/*` |

- Exactly DEV/non-production and PRD/production-release-hotfix; no LOC. Secrets/variables provider-managed, never read/printed.

## Provisioning sequence

1. Verify identity, visibility, active GitHub user/permissions, local Git identity; require actual `defaultBranchRef=main`, initialize `main`/`dev` only within approved scope. Preflight: `arz-tch-project-context`; credentials separately gated; no secret processing or default commit/push.
2. Create `dev`/`prd`: no timer/reviewers, custom branch policies; omit `wait_timer` (even zero may be unsupported):

```sh
gh api --method PUT "repos/{owner}/{repo}/environments/dev" \
  -F prevent_self_review=false \
  -F 'deployment_branch_policy[protected_branches]=false' \
  -F 'deployment_branch_policy[custom_branch_policies]=true'

gh api --method PUT "repos/{owner}/{repo}/environments/prd" \
  -F prevent_self_review=false \
  -F 'deployment_branch_policy[protected_branches]=false' \
  -F 'deployment_branch_policy[custom_branch_policies]=true'
```

3. Add the exact custom branch policies:

```text
dev: chore/* · dev · feat/* · fix/*
prd: hfx/* · main · rel/*
```

Repository `deployment-branch-policies`: one `POST` per pattern, `type=branch`; no broader pattern or inferred branch:

```sh
gh api --method POST "repos/{owner}/{repo}/environments/dev/deployment-branch-policies" \
  -f 'name=chore/*' \
  -f 'type=branch'
```

4. Read back every environment/policy: exact names, no timer, custom flag, no protected-branch fallback; record secret-free repository/environment/pattern/command/ID/denial receipts.
5. Register approved project context, scopes, repository/GitHub identifiers, clone destination in `.ai/projects/registry.yaml`; `schema_version: 1`, relative `workspace.clone_root` default `..`. Context: `.ai/projects/{project}/README.md`, `knowledge/`; active specifications in Paperclip. Skills/agents only on explicit human request/manual operation, never incidental creation, promotion, or auto-sync; project skills retain owning-project-only scope.
6. Missing clone → exact registered repository at verified unused sibling target within authorization; verify remote before reads/mutations. Preserve wrong/dirty directories; no overwrite, recursive clone, submodules/gitlinks, or `arzov.code-workspace`. Worktrees only in edited repositories at `.ai/.worktrees/{SCOPE}-{task-reference}-{slug}/`; read `arz-org` as configuration without one; no central/child route prerequisite.

## Boundaries

| Trigger | Boundary |
|---|---|
| Creation/policy mutation | Approved provisioning envelope; no automatic existing-environment changes |
| Credentials/deployment/publication/rulesets | No deployment credentials, secret copying, workload deployment, releases or organization ruleset changes |
| Read-back mismatch/unavailable policy endpoint | Stop/report; no weaker emulation |
| Authentication/capability denial | GitHub authority; report, never request/print token or weaken rules |
