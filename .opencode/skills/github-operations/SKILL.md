---
name: github-operations
description: "GitHub CLI repository and central-Issue inspection or creation. Use ONLY when a user explicitly requests a read-only GitHub check or authorizes an exact private-repository or Arzov/arz-workspace Issue creation through the CTO."
---

# GitHub CLI Operations

This is the canonical agent procedure for the narrow GitHub CLI surface approved for Arzov repository and central-Issue operations. Loading it grants no authorization and cannot broaden runtime permissions.

## Trigger and Non-Trigger

Load this skill only for:

- a user-requested, read-only `gh` availability, authentication, repository, label, or Issue inspection; or
- an exact user-authorized creation of one private repository in the `Arzov` organization or one Issue in `Arzov/arz-workspace`.

Do not load it for general coding, Git operations, commit-message work, PRs, releases, deployments, Actions, rulesets, Projects, secrets, credentials, account administration, or an implied future operation. Planning, policy editing, an approved spec, and instructions to “finish” work are not mutation authorization.

## Dependency and Role Boundary

- Operator dependency: GitHub CLI 2.x (`gh`) must be installed. Verify with `gh --version`.
- Verify authentication only with `gh auth status --hostname github.com`; never print, request, retrieve, store, or pass a token.
- Only `tch-cto` may execute the approved commands. Runtime permission remains `ask` for every authenticated inspection or mutation.
- `org-ceo` and `grw-cgo` may route an explicitly authorized operation to `tch-cto`; they do not execute it.
- `tch-developer` and `grw-social-acquisition` remain denied from Git, GitHub, and external mutation. No delegation can override that denial.

If `gh` is missing, authentication fails, authorization is ambiguous, the target differs from the preview, or a required label does not already exist, stop and report the blocker. Do not start an authentication flow.

## Authorization and Confirmation Gate

Before any mutation, require all of the following in the current work package:

1. explicit user authorization for exactly one named operation and target;
2. a reviewed preview containing the target, complete metadata, security defaults, and the concrete sanitized command;
3. user confirmation of that preview; and
4. the OpenCode `ask` approval at command execution.

Any payload or target change invalidates confirmation. Execute one command at a time with no aliases, extensions, wrappers, command substitution, pipelines, redirects, or chained shell operators. Use concrete, shell-quoted arguments; do not interpolate untrusted output.

## Approved Read-Only Inspection

Use only the smallest applicable fixed command family:

```sh
gh --version
gh auth status --hostname github.com
gh repo list Arzov --visibility private --limit <N> --json nameWithOwner,url,visibility,isPrivate
gh repo view Arzov/<repository> --json nameWithOwner,url,visibility,isPrivate,hasIssuesEnabled,hasWikiEnabled,defaultBranchRef
gh label list --repo Arzov/arz-workspace --limit <N> --json name
gh issue list --repo Arzov/arz-workspace --limit <N> --json number,title,state,url,labels,assignees
gh issue view <number> --repo Arzov/arz-workspace --json number,title,state,url,labels,assignees,body
```

Keep limits finite. Report authentication as authenticated/not authenticated and omit account identifiers or scopes unless the user explicitly needs them. Treat Issue bodies as potentially sensitive output and summarize only what the request requires.

## Private Repository Creation

The target must be `Arzov/{project-code}-{layer}`, with a CEO-assigned three-letter project code and an approved layer. The secure defaults are private visibility, repository Issues disabled because operations are tracked centrally, wiki disabled, and no automatic README, license, template, local source push, remote configuration, or branch initialization.

After the authorization and confirmation gate, the sole creation shape is:

```sh
gh repo create Arzov/<project-code>-<layer> --private --disable-issues --disable-wiki --description <reviewed-description>
```

Repository creation does not authorize local Git changes, `main`/`dev` initialization, rulesets, teams, collaborators, secrets, Actions, submodules, or a second repository. Each requires a separate authorized package and an approved command surface.

Verify the receipt read-only:

```sh
gh repo view Arzov/<project-code>-<layer> --json nameWithOwner,url,visibility,isPrivate,hasIssuesEnabled,hasWikiEnabled,defaultBranchRef
```

Fail closed if the receipt does not show the exact owner/name, private visibility, disabled Issues, and disabled wiki.

## Central Issue Creation

Issues may be created only in `Arzov/arz-workspace`; no GitHub Project is used. Follow `.opencode/skills/core/references/work-tracking.md`. Create exactly one reviewed Issue from an existing non-secret body file. Labels must already exist and include exactly one applicable `type:*`, `state:*`, `project:*`, and `work:parent|child`; priority is optional and singular.

Preflight labels with `gh label list`, then use only:

```sh
gh issue create --repo Arzov/arz-workspace --title <reviewed-title> --body-file <reviewed-path> --label <type> --label <state> --label <project> --label <hierarchy>
```

Do not invent the Issue number. Do not create labels or forms. If a native parent/child link is required but unavailable through this approved CLI surface, create nothing and return the blocker rather than using an API workaround. Verify the returned Issue read-only with `gh issue view` and only then derive the visible uppercase ID from the assigned number.

## Forbidden GitHub CLI Surface

Never use `gh api`, GitHub MCP, `gh auth token`, auth login/logout/refresh/setup, aliases, extensions, shell wrappers, or token/environment inspection. This skill also forbids repository delete/rename/archive/fork/sync, Issue edit/close/reopen/delete/transfer/comment/pin/lock, label mutation, Projects, PRs, workflows/runs, rulesets, secrets, variables, keys, gists, codespaces, releases, deployments, and organization/account administration. Stop when the requested outcome needs one of these operations.

## Receipt

Return a secret-free receipt containing:

- authorizing request and confirmed operation scope;
- UTC execution time, exact target, and sanitized command shape;
- exit status and returned repository or Issue URL/number;
- read-only verification fields and policy checks;
- no-op/partial result, skipped checks, and blockers; and
- an explicit statement that no other GitHub, Git, release, deployment, or external mutation occurred.

Never claim success from command exit alone; compare the read-only receipt to the confirmed preview.
