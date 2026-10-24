---
name: arz-tch-engineering-quality
key: arzov/arz-tch-engineering-quality
description: "Test-first engineering quality for Arzov. Use for executable behavior, tests, mocks or fakes, coverage, lint, compilers, duplication, dead code, and V2/V3 evidence."
---
# Engineering Quality

Canonical procedure: `references/quality-gates.md`. Levels: `skills/arzov/arz-tch-technology/references/engineering-standards.md`.

- Select the validation level before implementation.
- The CEO maps acceptance to executable behavior tests and writes those tests before production code.
- Mock or fake external databases, networks, cloud APIs, payment gateways, devices, and services in automated tests.
- Freeze test paths before delegating production implementation; a contract defect returns to CEO replanning and never justifies weakening a test.
- Implement the smallest Green change, then remove duplication, dead code, unused symbols, and warnings.
- Run applicable README commands by default unless the user says to skip them.
- Report exact commands, executor, observed output, coverage when measured, skipped checks, and blockers. Missing required output leaves `V2`/`V3` unverified.
