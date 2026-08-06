# Engineering Quality Gates

## Applicability

- Apply these gates to executable behavior and its tests. Do not mechanically create tests for Markdown, operational policy, campaign plans or drafts, non-executable Markdown or CSV tables, localized copy, or static evidence; review non-executable artifacts statically at the appropriate validation level without pretending that document TDD occurred.
- Agents author code and tests but never execute project tests, coverage, builds, compilers, linters/typechecks, application or server launch commands, Docker service startup, simulator/device commands, or Terraform `validate`, `plan`, or `apply`. Agent-static review uses only `Read`, `Grep`, `Glob`, and available non-executable diff review; each executable repository README owns the exact human commands, and agent prompts cite it instead of guessing or embedding commands.

## Behavior Test Selection

- **New behavior:** start with an acceptance test at the observable boundary, then add focused unit tests for decisions, edge cases, and failure paths.
- **Defect:** add a regression test that fails because of the reported defect and passes after the fix.
- **Untested legacy behavior:** add characterization tests that capture the current contract before changing it, and identify the assertion that the new requirement changes.
- **Pure refactor:** use the existing behavior suite as the contract; add characterization coverage first where the affected contract is not protected.

Tests assert observable behavior rather than implementation trivia. Every acceptance criterion has direct test evidence or, for non-executable criteria, explicit review evidence.

## Test-First Human-in-the-Loop Red-Green-Refactor

1. **Red intent (agent):** write the smallest selected test first and state the expected behavioral failure and why it should fail before production changes.
2. **Red evidence (human):** a human runs the exact README command and returns fresh output. The agent distinguishes the expected behavioral failure from setup or environment errors.
3. **Green intent (agent):** implement the smallest production change expected to satisfy the behavior and state the expected passing result.
4. **Green evidence (human):** the human reruns the README command and returns fresh output. The agent treats the behavior as Green only when that supplied output demonstrates it.
5. **Refactor (agent):** improve names and boundaries, remove duplication, and delete superseded code based on supplied Green evidence; then request another human run to establish that the focused suite remains Green.
6. Repeat for each behavior, then request the human-executed commands required by the work package's validation level.

If Red or Green output is not supplied, record that limitation exactly and keep the phase unverified. Do not claim observed TDD from expected intent, a test written after implementation, an unrelated failure, or an agent-authored command recipe.

## Clean Coverage

- The human or CI removes prior coverage output before measuring so stale data cannot pass a gate.
- The human or CI runs the full relevant test suite under coverage at `V3`.
- Require at least 95% lines, branches, and functions and no regression from the repository baseline. A repository may add a statement threshold at the same or higher level.
- Treat subprocesses and merged reports consistently; do not omit a failing package or platform.
- Report each supplied metric, its human/CI provenance, the baseline comparison, and the exact clean command from the repository README. Rounded summaries, cached reports, or tests without coverage are not coverage evidence.

Exclusions must live in reviewed repository configuration and be justified. Appropriate exclusions are generated code, vendored third-party code, build output, platform boilerplate with no decisions, and unreachable defensive branches only when the tool supports an explicit audited ignore. Never exclude hard-to-test business logic, adapters, errors, changed files, or an entire package merely to meet the threshold.

## Acceptance, Static, and Design Gates

- Applicable lint, formatting, type, and compiler checks pass when fresh human or CI output demonstrates them. Do not relabel an accepted or pre-existing warning as a clean pass.
- Code, identifiers, comments, tests, and engineering evidence are English; localized user-facing resources follow the declared locale policy.
- The change introduces no duplicated production logic or fixtures. Extract only a coherent shared abstraction; do not hide duplication behind indirection without a stable concept.
- The change introduces no dead code. Remove unreachable branches, unused symbols/imports, abandoned flags, obsolete tests, commented-out implementations, and speculative code made obsolete or introduced by the change.
- Preserve architecture boundaries and avoid weakening security or permissions for test convenience.

## Truthful Evidence

Evidence must match the selected validation level:

- **V0:** report agent diff review, `Agent-executed commands: None`, and why executable evidence was unnecessary.
- **V1:** report agent diff review plus targeted `Read`/`Grep`/`Glob` findings; `Agent-executed commands: None`.
- **V2:** cite the smallest relevant command from the repository README, request human execution, report targeted agent-static findings, and attribute any supplied output. Without that output, report `V2 unverified`.
- **V3:** cite the README's clean full relevant test/build/lint/coverage recipe, request human or CI execution, and attribute exact supplied results and metrics. Without complete output, report `V3 unverified`.

- Every report identifies the validation level, agent-static checks, exact README commands requested, human/CI-supplied results and provenance, relevant file paths, coverage baseline and metrics when supplied, missing or skipped checks with a risk-based reason, and blockers. Never claim that an agent ran a test, lint, compile, build, app, service, Docker, simulator/device, Terraform, discovery, or coverage command; a stale result or a result from different code is not evidence.
- Missing or failed human output leaves `V2`/`V3` unverified. A human may explicitly waive missing executable evidence at closure with the omitted checks and residual risk recorded; the waiver is not a pass.

## Per-Work TDD Record

A per-execution Red-Green-Refactor record lives alongside each spec and persists the loop across work sessions. It is the per-execution record; SDD `spec.md` §3 remains the per-feature intent.

- **Artifact path:**
  - Company/ORG: `.ai/tests/org-{central-issue-number}-{shortname}.md`
  - Ordinary project: `projects/{project}/.ai/tests/{scope-code}-{central-issue-number}-{shortname}.md`
  - One file per executable central child that uses TDD; sibling to the spec folder.
- **Relationship to SDD §3 (NON-DUPLICATION):** §3 is the per-feature intent (which tests cover which AC, IDs, levels), authored once at planning. The `.ai/tests/` file is the per-execution record of the Red-Green-Refactor loop; it references §3 test IDs and never redefines the acceptance mapping or the validation ladder, never adds a test ID, and never changes the level.
- **Owners:** the CTO authors the file (seeds test IDs, expected Red/Green intent, and README command recipes); the Developer fills only the evidence cells (README command invoked, human/CI output reference, result). Created at work start; updated through fan-in; archived in place under the spec folder (no `history/` subfolder) after closure.
- **Truthfulness:** missing human/CI output keeps the phase at `red-intent`/`green-intent` and is unverified, using the same veracity strings (`V2 unverified`, `V3 unverified`, `NOT PERFORMED`, `Agent-executed commands: None`).

### Template

````markdown
# TDD Record — {work shortname}

Work ID: `{scope-code}/{central-issue-number}` · Repo: `{repo}` · Spec: `{spec path}` · Validation level: V{0-3}
Test-contract source: spec.md §3 (per-feature intent — do not redefine here)

| TT id (from §3) | Phase | Expected | README command | Human/CI output ref | Result |
|---|---|---|---|---|---|
| TT1 | red-intent | {failing assertion} | {exact README cmd} | {Issue comment / run id} | unverified |
````