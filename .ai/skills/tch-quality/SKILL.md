---
name: tch-quality
description: "Test-first TDD and engineering quality gates. Use when implementing or reviewing code, tests, coverage, lint/compiler evidence, duplication, dead code, or V2/V3 validation."
---
# Technology Quality

Canonical procedure: `.ai/skills/tch-quality/references/quality-gates.md`. Validation levels: `.ai/skills/tch-cto-playbook/references/engineering-standards.md`.

## TDD Ownership

- CTO selects and writes executable acceptance/regression/characterization tests before production implementation.
- Purely declarative Terraform/HCL, YAML/JSON manifests, declarative SQL, policy, and configuration receive no separate executable tests; use applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence. Embedded imperative code is not exempt.
- CTO records the test/evidence contract in SDD §3 or the lightweight Issue.
- Developer production envelopes freeze CTO-owned test paths. A defective test returns to CTO replanning; production work never weakens it.
- Developer implements the smallest Green change, removes duplication/dead code, and refactors only after Green evidence.

## External Boundary

- Automated tests exercise code only. Databases, networks, cloud APIs, payment gateways, devices, clocks, and external services use mocks or in-memory fakes at their ports.
- Mocked tests prove local domain/orchestration behavior, never real transactions, locking, indexes, TTL, drivers, provider behavior, or network compatibility.
- Record unproven integration guarantees as residual risk and name the evidence that would prove them.

## Execution

- Any agent may run README-owned tests, builds, compilers, coverage, linters/typechecks, apps, Docker, simulators/devices, or Terraform commands when its envelope requires them and the runtime permits them.
- Technology implementation runs applicable tests/builds/compiles by default; if the user says not to run → write the code and report missing evidence truthfully.
- `V2`/`V3` may use fresh agent-, human-, or CI-executed output. Never claim Red, Green, coverage, warnings, or integration behavior not observed for the reported code.

## Quality

- No dead code, abandoned implementation, commented-out replacement, unused symbol/import, obsolete test, speculative flag, or accepted new duplication.
- Clean ≥95% for each repository-configured line/branch/function metric is a gate only when fresh output exists; unsupported metrics are reported, not invented.
- Evidence never independently accepts, merges, closes, deploys, or publishes work.
