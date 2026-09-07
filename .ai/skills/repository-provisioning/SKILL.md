---
name: repository-provisioning
description: "Provision new Arzov project repositories with the standard DEV and PRD environments and deployment branch policies. Use only when creating or initializing a new repository."
---
# Repository Provisioning

Use only for a newly created or initialized Arzov repository. This skill does not alter existing repositories unless a separate, explicit mutation is authorized.

## Standard environments

Create exactly these managed environments:

| Environment | Allowed deployment branch patterns |
|---|---|
| `dev` | `chore/*`, `dev`, `feat/*`, `fix/*` |
| `prd` | `hfx/*`, `main`, `rel/*` |

- No `LOC` environment.
- `dev` · non-production branches only.
- `prd` · production, release, and hotfix branches only.
- Environment secrets and variables remain provider-managed; never read or print them.

## Provisioning sequence

1. Verify repository identity, visibility, default branch, and authenticated GitHub user.
2. Create `dev` and `prd` with no wait timer, no human reviewers, and custom deployment branch policies enabled. Omit `wait_timer` because the provider may reject even a zero-value wait-timer protection rule on plans that do not support it:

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

Use the repository's `deployment-branch-policies` endpoint with one `POST` per pattern and `type=branch`. Do not substitute a broader pattern or infer a branch from the repository's current state.

Example:

```sh
gh api --method POST "repos/{owner}/{repo}/environments/dev/deployment-branch-policies" \
  -f 'name=chore/*' \
  -f 'type=branch'
```

4. Read the environments and every custom branch policy back. Verify the exact names, no wait timer, custom-policy flag, and absence of protected-branch fallback.
5. Record secret-free receipts with repository, environment, patterns, commands, returned IDs, and any provider denial.

## Boundaries

- Repository creation, environment creation, and policy mutation require the approved repository-provisioning envelope.
- Never modify an existing repository's environments as an automatic side effect.
- Never create deployment credentials, copy secrets, deploy workloads, publish releases, or change organization rulesets in this skill.
- GitHub is the authority for permissions and accepted policy state; report provider denial without weakening the requested rules.

## Failure handling

- If any environment or policy read-back differs → stop and report the mismatch.
- If a custom policy endpoint is unavailable → stop; do not emulate the restriction with a weaker rule.
- If authentication or repository capability is insufficient → report the provider blocker without requesting or printing a token.
