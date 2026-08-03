---
name: tch-quality
description: "Test-first human-in-the-loop TDD and engineering quality gates. Use ONLY when implementing or reviewing code, tests, human/CI coverage, lint or compiler evidence, duplication, dead code, or V2/V3 technical validation; do not trigger to mechanically test documents or Growth content."
---
# Technology Quality

Use `.ai/skills/tch-quality/references/quality-gates.md` as the canonical Red-Green-Refactor and evidence procedure. The validation-level definitions remain canonical in `.ai/skills/tch-cto-playbook/references/engineering-standards.md`.

Submit validation as truthful review evidence under `.ai/skills/work-management/references/work-management.md`. Quality gates determine evidence sufficiency; they never accept, close, cancel, reopen, merge, publish, or otherwise change lifecycle state.

For executable behavior, use **test-first human-in-the-loop TDD**. The agent selects and writes the required acceptance, regression, or characterization test first and states the expected Red reason. A human runs the exact repository README command and returns its output. The agent makes the smallest intended Green change, states the expected passing behavior, and waits for fresh human output before treating Green as evidence. Refactor only from supplied Green evidence, then request the relevant human command again. Agents never claim to have observed Red, Green, coverage, or warning-free output unless a human or CI supplied that output for the reported code.

Agents never execute project tests, coverage, builds, compilers, linters/typechecks, application or server launch commands, Docker service startup, simulator/device commands, or Terraform `validate`, `plan`, or `apply`. Agent-side validation is limited to static `Read`, `Grep`, `Glob`, and available non-executable diff review. For `V2`/`V3`, author the command recipe by citing the executable repository's README and request human-executed output. Clean ≥95% line, branch, and function coverage without regression and warning-free lint/compile remain gates only when fresh human or CI evidence exists.

Do not manufacture tests for Markdown, policy text, campaign plans or drafts, non-executable Markdown or CSV tables, copy-only changes, or other non-executable artifacts. Validate those artifacts through the appropriate review/static procedure, normally `V0` or `V1`, unless the work package explicitly requires broader validation. Project skills may strengthen these gates but never weaken them.

Reports must be truthful: identify the exact work/task IDs, selected validation level, agent-static findings, README command recipes requested from the human, human/CI-supplied outputs and provenance, coverage metrics when supplied, skipped or absent evidence with reasons, and blockers. `V2`/`V3` remain unverified without the required output. A human may explicitly waive missing executable evidence at closure only by recording the omitted checks and residual risk; a waiver is not a passing result. Passing evidence never implies human acceptance or Issue closure.
