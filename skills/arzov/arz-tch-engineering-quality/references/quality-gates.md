# Engineering Quality Gates

## Applicability

- Apply TDD to executable behavior. Use static/review evidence for Markdown, policy, campaigns, copy, assets, and other non-executable deliverables.
- Every acceptance criterion has direct executable test evidence or an explicit non-executable review method.

## Test Selection

| Change | First proof |
|---|---|
| New behavior | Acceptance test at an observable boundary |
| Defect | Regression test reproducing the defect |
| Untested legacy behavior | Characterization test preserving the current contract |
| Pure refactor | Existing suite; add characterization where the contract is unprotected |

- Tests assert observable behavior, not implementation trivia.
- The CEO writes selected executable tests before production implementation.
- Purely declarative Terraform/HCL, YAML/JSON manifests, declarative SQL, policy, and configuration do not receive separate executable tests; their gates are applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence. Embedded imperative code keeps executable gates.

## Code-Only Test Boundary

| External dependency | Test replacement |
|---|---|
| Database, container, Testcontainers, embedded server | Mock or in-memory fake of the port/repository |
| Network, cloud, payment gateway, external API | Mocked client at the adapter seam |
| Device, simulator, running app, interactive UI driver | Unit tests over state/domain logic |
| Time, randomness, filesystem, process | Injected fake/controlled adapter when behavior depends on it |

- The normal test command requires no infrastructure startup or live credentials.
- Mocks may prove domain rules, orchestration, arguments, ordering, short-circuiting, error mapping, and adapter shaping.
- Mocks never prove transaction atomicity, locking/isolation, driver serialization, query/index/TTL enforcement, provider compatibility, or live network behavior.
- Never add a mocked test that appears to prove a replaced system's guarantee. Record the gap and what real evidence would prove it.

## Red-Green-Refactor

1. **Contract** — CEO maps the criterion to a test ID/path and states expected observable behavior.
2. **Red code** — CEO writes the smallest executable test before production changes.
3. **Red evidence** — CEO or delegated worker runs the focused README command when the runtime permits it; distinguish expected assertion failure from setup failure.
4. **Green code** — CEO or worker implements the smallest production change; CEO-owned tests remain frozen.
5. **Green evidence** — CEO or worker reruns the focused command and records fresh output.
6. **Refactor** — remove duplication, dead/superseded code, improve names/boundaries, then rerun applicable tests/build/compile.
7. **Full evidence** — execute the validation-level recipe required by the envelope.

- if the user says not to execute commands → continue writing only and report the omitted evidence and risk.
- if a CEO-authored test is wrong → stop production work and return to CEO replanning; never modify it inside a production package.

## Validation Ladder

| Level | Required evidence |
|---|---|
| `V0` | Diff/content review; no executable behavior |
| `V1` | Targeted static structural review |
| `V2` | Focused test/build/compile output plus static findings |
| `V3` | Full relevant test/build/lint/coverage output plus static/security review |

- Output may be agent-, human-, or CI-executed; identify who/what ran every command.
- Missing required output → `V2 unverified` or `V3 unverified`.
- A closure waiver names omitted checks and residual risk; it is never a pass.

## Coverage and Static Quality

- Remove stale coverage output before measuring when the repository recipe requires it.
- Require ≥95% for each configured line/branch/function metric and no regression from baseline; report unsupported metrics explicitly.
- Do not exclude business logic, adapters, errors, changed files, or packages merely to reach a threshold.
- Applicable formatter, lint, type, and compiler checks pass only when fresh output demonstrates them.
- Code, identifiers, comments, tests, runtime configuration, and engineering evidence are English.
- No new production/test duplication; extract only coherent stable concepts.
- Remove unreachable branches, unused symbols/imports, abandoned flags, obsolete tests, commented-out implementations, and superseded code.

## Evidence Report

| Field | Content |
|---|---|
| Work/tasks | Exact IDs |
| Paths | Created · modified · deleted |
| Validation | Selected level and acceptance mapping |
| Commands | Exact commands, executor/provenance, observed output/result |
| Coverage | Fresh metrics and baseline when required |
| Static review | Architecture · security · duplication · dead code |
| Missing/skipped | Check · reason · residual risk |
| Blockers | Exact unresolved facts |

- Emit `Agent-executed commands: None` only when no agent command ran.
- Active evidence lives in the Arzov Control Task/plan with PR links where applicable; do not create a duplicate per-execution Markdown TDD log.
