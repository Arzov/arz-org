# Engineering Quality Gates

## Applicability

Apply these gates to executable behavior and its tests. Do not mechanically create tests for Markdown, operational policy, campaign plans or drafts, non-executable Markdown or CSV tables, localized copy, or static evidence. Review non-executable artifacts at the appropriate validation level; an explicitly required `V3` may still use full relevant parsers, discovery checks, or policy assertions without pretending that document TDD occurred.

## Behavior Test Selection

- **New behavior:** start with an acceptance test at the observable boundary, then add focused unit tests for decisions, edge cases, and failure paths.
- **Defect:** add a regression test that fails because of the reported defect and passes after the fix.
- **Untested legacy behavior:** add characterization tests that capture the current contract before changing it, and identify the assertion that the new requirement changes.
- **Pure refactor:** use the existing behavior suite as the contract; add characterization coverage first where the affected contract is not protected.

Tests assert observable behavior rather than implementation trivia. Every acceptance criterion has direct test evidence or, for non-executable criteria, explicit review evidence.

## Red-Green-Refactor

1. **Red:** write the smallest selected test for one required behavior. Run it and observe failure for the expected reason, not a setup or environment error.
2. **Green:** implement the smallest production change that satisfies the behavior. Run the narrow test and observe it pass.
3. **Refactor:** improve names and boundaries, remove duplication, and delete code superseded by the change while the focused suite stays green.
4. Repeat for each behavior, then run the work package's required validation level.

If Red cannot be observed, record that limitation exactly; do not claim TDD from a test written after the implementation or from an unrelated failure.

## Clean Coverage

- Remove prior coverage output before measuring so stale data cannot pass a gate.
- Run the full relevant test suite under coverage at `V3`.
- Require at least 95% lines, branches, and functions and no regression from the repository baseline. A repository may add a statement threshold at the same or higher level.
- Treat subprocesses and merged reports consistently; do not omit a failing package or platform.
- Report each metric, the baseline comparison, and the exact clean command. Rounded summaries, cached reports, or tests without coverage are not coverage evidence.

Exclusions must live in reviewed repository configuration and be justified. Appropriate exclusions are generated code, vendored third-party code, build output, platform boilerplate with no decisions, and unreachable defensive branches only when the tool supports an explicit audited ignore. Never exclude hard-to-test business logic, adapters, errors, changed files, or an entire package merely to meet the threshold.

## Acceptance, Static, and Design Gates

- Applicable lint, formatting, type, and compiler checks pass. Lint and compile output is warning-free; do not relabel an accepted or pre-existing warning as a clean pass.
- Code, identifiers, comments, tests, and engineering evidence are English; localized user-facing resources follow the declared locale policy.
- The change introduces no duplicated production logic or fixtures. Extract only a coherent shared abstraction; do not hide duplication behind indirection without a stable concept.
- The change introduces no dead code. Remove unreachable branches, unused symbols/imports, abandoned flags, obsolete tests, commented-out implementations, and speculative code made obsolete or introduced by the change.
- Preserve architecture boundaries and avoid weakening security or permissions for test convenience.

## Truthful Evidence

Evidence must match the selected validation level:

- **V0:** report diff review, `Commands: None`, and why no command was necessary.
- **V1:** report diff review plus targeted reads, searches, parsers, or other static findings; list every command actually run.
- **V2:** report the smallest relevant compile/test/lint command and its exit result, plus targeted static findings.
- **V3:** report clean full relevant test/build/lint/coverage or artifact-specific validation, exact exit results, and every enforced coverage metric when executable code is in scope.

Every report identifies the validation level, exact commands, observed exit results, relevant file paths, coverage baseline and metrics when required, skipped checks with a risk-based reason, and blockers. Never claim a test, lint, compile, build, review, device check, discovery check, or coverage result that was not observed for the reported code. A stale result or a result from different code is not evidence. If a tool is unavailable or a command fails, report the blocker exactly; do not relabel partial evidence as passing.
