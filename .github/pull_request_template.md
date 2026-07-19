## Central executable child

<!-- Use the exact non-closing reference to the direct child, not its initiative parent. Example: Arzov/arz-workspace#123. -->
Central Issue: Arzov/arz-workspace#
Visible ID: <!-- UPPERCASE scope code plus Issue number, for example ORG-42 or STG-123 -->

## Change

<!-- Summarize the bounded change and the frozen contract it implements. -->

## Validation evidence

- Validation level: <!-- V0, V1, V2, or V3 -->
- Commands and results:
- Coverage:
- Diff/security review:
- Skipped checks and reason:

## Completion and safety

- [ ] This PR references the executable child, not only the initiative parent.
- [ ] This PR does not auto-merge and does not bypass branch protection.
- [ ] This release-process change is separate from deployment; this PR does **not** declare or trigger a deployment.
- [ ] Non-final PR: no closing keyword is present and the central child remains open.
- [ ] Final PR only: the `work:final` label is applied and one closing reference targets the same central child.

<!-- A closing keyword is forbidden unless work:final is applied. For the final PR only, add a line such as: Closes Arzov/arz-workspace#123 -->
