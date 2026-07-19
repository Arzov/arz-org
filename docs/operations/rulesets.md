# Rulesets — Future Defense-in-Depth Contract

This is policy for a later authorized GitHub administration slice. It does not inspect, create, modify, export, bypass, or claim the current state of any ruleset, workflow access setting, secret, label, Issue, branch, or repository permission.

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

If a future central reusable workflow is approved, private access is restricted to the exact Arzov repositories that need it. Callers pin an approved immutable revision. A dedicated fine-grained central token, if needed, receives only the minimum Issues/Contents read permissions for `Arzov/arz-workspace`, is stored as a restricted Actions secret, and never appears in inputs, logs, variables, repository files, caches, artifacts, or tests.

## Administrator Runbook Boundary

A separately authorized administrator must record the pre-change protection, validate workflow/check identities, apply only reviewed strengthening changes, verify no bypass actor was introduced, and record failures without weakening protection. Agent implementation and validation sessions do not perform these mutations.
