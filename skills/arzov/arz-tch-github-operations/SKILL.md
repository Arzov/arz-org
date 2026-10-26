---
name: arz-tch-github-operations
key: arzov/arz-tch-github-operations
description: "Conventions for authorized GitHub repository, branch, label, commit, pull request, and protection operations. Use for the configured GitHub connector or gh fallback; Arzov Control Tasks own lifecycle and evidence."
---
# GitHub Operations

| Concern | Canonical source |
|---|---|
| Task lifecycle, evidence, human gates | `skills/arzov/arz-str-work-management/references/task-policy.md`; no GitHub Issue/Project task automation |
| Branches, preflight, PRs, merge, cleanup | `skills/arzov/arz-tch-technology/references/gitflow-guide.md` |
| Commit authorization | `skills/arzov/arz-tch-commit/SKILL.md`; no default commit/push |
| Secret hygiene and runtime authority | `skills/arzov/arz-str-core/references/standards.md` |
| PR body | [`references/pull-request-template.md`](references/pull-request-template.md) via `gh pr create --body-file`; `arz-org` has no `.github/` directory |
| CI/CD in `arz-org` | None: no GitHub Actions workflows; validation runs locally and evidence goes to the Task. Project repositories keep their own declared workflows |

## Authority model

- Prefer the configured authorized GitHub connector; use existing user `gh` fallback when unavailable/insufficient, record actual executor and limitation. Availability is not authorization.
- Execute only exact bounded approved operations; no per-command reconfirmation for covered safe operations. Arzov Control owns task intent, plan, progress, acceptance, closure, cancellation, and reopen.
- GitHub enforces provider permission; workers never broaden scope, make lifecycle decisions, or infer merge/external-action authority.
- Explicit user request or approved envelope must name commits/pushes; task start, passing checks, and completion grant neither.
- Missing `gh`, failed authentication, wrong target, conflicting scope, or provider denial → stop/report; never invent permission or success.

| Operation | Native check / boundary |
|---|---|
| Authentication | `gh --version`; `gh auth status --hostname github.com`; never print/request/retrieve/store/pass tokens or run `gh auth login`, `logout`, `refresh` |
| Repeated bounded mutations | Batch one logical operation; no repeated single-target calls when native multi-target operation exists |
| Mutation receipt | Read back actual provider state, record sanitized command, target, URL/ID, before/after, no-op/partial result/blocker in Arzov Control |
| Destructive/wide-blast | Exact warning/confirmation for delete/rename/transfer, force, ruleset/security changes, bulk operations, admin bypass outside approved closure |
| Provider denial | Report exact response; no silent identity switch or credential request |

## Completed-code closure

1. Require explicit human-approved completed-code merge envelope; CEO fan-in verifies repository, PR head/base/current SHA, mergeability, checks, labels/body, dependencies, and acceptance evidence.
2. Ready participating drafts and attempt dependency-ordered `gh pr merge --admin --match-head-commit` only within that boundary; no approving review fabrication or preemptive missing-review block.
3. Bypass provider-bypassable rules only; conflict, wrong/stale SHA, invalid route, unresolved dependency, network failure, or denial blocks the affected path.
4. Read merged SHAs back and record in Arzov Control; merge never closes a Task automatically. No GitHub Issue repair-close or Project synchronization.
5. No merge-time branch deletion; cleanup only under exact authorized disposition after accepted Task receipts. Preserve permanent `main`/`dev`, signing branches, dirty and unrelated work.

Closure never authorizes deployment, publication, spend, outreach, unrelated changes, or bypass for other work. Cancellation never merges abandoned work.

## Labels

- Inspect target repository's existing labels and applicable declared taxonomy before an authorized label change; labels never own Task state or metadata.
- Exact name/color/description tuple → no-op; conflicting tuple → surface conflict, never silently `--force` overwrite.
- New user-requested label need not pre-exist; update a repository taxonomy only when its path is explicitly allowed, never skills/agents incidentally.

```sh
gh label list --repo Arzov/<repo> --limit 100 --json name,color,description
gh label create '<name>' --repo Arzov/<repo> --color '<color>' --description '<description>'
```

## Repositories

| Concern | Contract |
|---|---|
| Naming | `Arzov/{repository-prefix}-{layer}`; `arz` or `stg`, independent of work scope; never `org-` |
| Defaults | Private; Issues disabled because Arzov Control owns tasks; wiki disabled |
| Initialization | Verify actual `defaultBranchRef=main`, permanent `main`/`dev`; null/non-`main` → incomplete, repair only within approved creation scope |
| Local resolution | `arz-tch-project-context`; expected remote/Git identity, exact clone at verified unused target; no overwrite, submodules, gitlinks, or recursive clone |
| Provisioning | `skills/arzov/arz-tch-repository-provisioning/SKILL.md` |

```sh
gh repo create Arzov/<repository-prefix>-<layer> --private --disable-issues --disable-wiki --description <description>
gh repo view Arzov/<repository-prefix>-<layer> --json nameWithOwner,url,visibility,isPrivate,hasIssuesEnabled,hasWikiEnabled,defaultBranchRef
gh api orgs/Arzov --jq '{login,default_repository_branch}'
```

Organization `default_repository_branch=main` applies to future repositories, never renames/creates existing branches or replaces per-repository verification. The supported public API exposes the setting but does not update it; organization owner changes Repository defaults in GitHub UI, agent records before/after read-only receipts. No token refresh, script, or inferred API mutation workaround. Record exact `main` receipt before dependent provisioning proceeds.

## Organization rulesets

| Trigger | Required handling |
|---|---|
| Administration | Separate wide-blast approval: exact organization, ruleset, replacement payload, affected refs/repos, rollback |
| Protected refs | `main`/`dev`: deletion/non-fast-forward denial, reviewed PRs, applicable build/lint/test/clean coverage checks, branch scope validated against approved Arzov Control Task/plan metadata |
| Validation contexts | Use exact emitted successful non-mutating check context, never guessed display name; conditional start/cleanup/reconciliation jobs not ordinary required checks |
| Scope mismatch | Missing, duplicate, unknown, branch-mismatched identity fails closed; no GitHub Issue/Project metadata dependency |
| Protection changes | Preserve existing protection unless exact human-approved governance change replaces it; never add automation bypass merely for cleanup |
| Reusable workflow | Private access only to required repos; callers pin approved immutable revision; no central tracking token or Issues permission requirement |
| Credentials | Minimum approved permissions; restricted provider secret only; never expose in inputs, logs, variables, files, caches, artifacts, tests |

### Capability and scope preflight

1. Check authentication without token output; `gh api user --jq .login` identifies current user.
2. Inspect `gh api orgs/Arzov/memberships/<login>`; require active owner/admin capability for requested operation. Classic `admin:org` or fine-grained organization-rules permission is advisory; API response remains authoritative.
3. Inspect `gh api --paginate orgs/Arzov/rulesets`, each `gh api orgs/Arzov/rulesets/<id>`, and affected `gh api 'repos/Arzov/<repo>/rulesets?includes_parents=true'`; verify sources, target, enforcement, conditions, rules.
4. `403`/`404` or absent capability → blocker, not proof no ruleset exists; preserve receipts and route exact limitation to CEO/human. Never weaken repository rules or request tokens.

### No-unprotected-window replacement

1. Capture old full receipt and secret-free validated desired payload: target, active enforcement, repo/ref conditions, exact checks, no unintended bypass actors.
2. Create uniquely named **active** replacement while old remains active: `gh api --method POST orgs/Arzov/rulesets --input <validated-replacement.json>`.
3. Read replacement and every affected repository's effective parent rules; require protection on all intended permanent refs before proceeding.
4. Only then delete old: `gh api --method DELETE orgs/Arzov/rulesets/<old-id>`. Failure leaves both active; report partial result, never weaken either.
5. Verify old absence/new effectiveness; if needed restore canonical name via `gh api --method PUT orgs/Arzov/rulesets/<new-id> --input <validated-full-update.json>`, then read back.

Every mutation needs immediate and final effective-state receipts; failed verification stops with protection preserved. Repair/rollback requires same approved administration scope; never claim provider success from local declarations or exit code alone.
