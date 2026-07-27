# Rulesets — Future Defense-in-Depth Contract

This is policy for a later authorized GitHub administration slice. It does not inspect, create, modify, export, bypass, or claim the current state of any ruleset, workflow access setting, secret, label, Issue, branch, or repository permission. The canonical executable conventions are in [`.ai/skills/github-operations/SKILL.md`](../../.ai/skills/github-operations/SKILL.md).

## Required Protection

Future organization/repository rulesets must protect permanent `main` and `dev` branches with:

- deletion and non-fast-forward denial;
- reviewed pull requests;
- applicable repository build, lint, test, and clean coverage checks;
- the future exact GitFlow/central-child validation check, including a complete branch scope code (`org`, `arz`, or `stg`) and exactly one matching central `scope:org|arz|stg` label; and
- no automation bypass added merely to make cleanup or reconciliation succeed.

Conditional start, cleanup, and reconciliation jobs must not be required on ordinary PRs. Administrators select the exact check context emitted by a successful non-mutating validation run, not a guessed display name. Existing protections and checks remain in place unless a separately approved change explicitly strengthens them.

Scope and department are separate contracts. `ORG`, `ARZ`, and `STG` identify scope; `ORG`, `TCH`, and `GRW` identify department. The repeated `ORG` value is interpreted only through its field/context: `scope:org` and branch token `org` mean company scope, while `Department=ORG` means the Organization department. Missing, duplicate, unknown, or branch-mismatched scope identity fails closed. Company work must not be classified as ARZ merely because it lives in the workspace repository.

## Future Reusable Workflow and Token Policy

If a future central reusable workflow is approved, private access is restricted to the exact Arzov repositories that need it. Callers pin an approved immutable revision. A dedicated fine-grained central token, if needed, receives only the minimum Issues/Contents read permissions for `Arzov/arz-org`, is stored as a restricted Actions secret, and never appears in inputs, logs, variables, repository files, caches, artifacts, or tests.

## Administrator Runbook Boundary

A separately authorized organization administrator must record the pre-change protection, validate workflow/check identities, apply only reviewed changes, verify no unintended bypass actor was introduced, and record failures without weakening protection. Agent implementation and validation sessions do not perform these mutations.

Before mutation, use read-only `gh api` calls to identify the authenticated login, verify active organization-owner/admin capability, inspect every organization ruleset and target ruleset detail, and query effective repository rulesets with `includes_parents=true`. A missing classic-token `admin:org` scope, missing fine-grained organization-rules permission, inactive/non-owner membership, or `403`/`404` response blocks the operation. Agents do not refresh authentication, request tokens, downgrade to repository-only protection, or interpret an inaccessible endpoint as “no ruleset.”

Replacement must preserve continuous protection: create a uniquely named active replacement while the old organization ruleset remains active; read it back; prove it is effective for every intended repository and permanent ref; only then delete the old ID. If deletion fails, leave both active and report the partial result. Verify old-ID absence and replacement effectiveness after deletion, and rename the already-active replacement afterward only if the canonical name is required. Never disable/delete first. Every mutation has an immediate read-only receipt and the sequence ends with effective-source receipts.

The same administration boundary owns Arzov organization `default_repository_branch=main`. Read it before and after any approved patch. This setting selects the initial branch name for future repositories only; it does not change existing repositories or create a branch in an empty repository, so repository creation must still initialize and verify `defaultBranchRef=main`.
