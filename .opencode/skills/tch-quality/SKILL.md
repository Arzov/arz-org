---
name: tch-quality
description: "Executable-behavior TDD and engineering quality gates. Use ONLY when implementing or reviewing code, tests, coverage, lint, compiler warnings, duplication, dead code, or V2/V3 technical validation; do not trigger to mechanically test documents or Growth content."
---
# Technology Quality

Use `.opencode/skills/tch-quality/references/quality-gates.md` as the canonical Red-Green-Refactor and evidence procedure. The validation-level definitions remain canonical in `.opencode/skills/tch-cto-playbook/references/engineering-standards.md`.

Submit validation as truthful review evidence under `.opencode/skills/work-management/references/work-management.md`. Quality gates determine evidence sufficiency; they never accept, close, cancel, reopen, merge, publish, or otherwise change lifecycle state.

For executable behavior, select the required acceptance, regression, or characterization test, observe Red for the expected reason, make the smallest Green change, and Refactor while green. Use targeted `V2` feedback during implementation and clean `V3` verification when the risk or work package requires it. Enforce clean ≥95% line, branch, and function coverage without regression, warning-free lint/compile, English code and comments, and no new duplication or dead code.

Do not manufacture tests for Markdown, policy text, campaign plans or drafts, non-executable Markdown or CSV tables, copy-only changes, or other non-executable artifacts. Validate those artifacts through the appropriate review/static procedure, normally `V0` or `V1`, unless the work package explicitly requires broader validation. Project skills may strengthen these gates but never weaken them.

Reports must be truthful: identify the exact work/task IDs, selected validation level, exact clean commands and observed results, coverage metrics when required, relevant static findings, skipped checks with reasons, and blockers. A command that did not run, a stale report, or a result from different code is not passing evidence. Passing evidence never implies human acceptance or Issue closure.
