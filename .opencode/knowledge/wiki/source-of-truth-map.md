---
title: "Source-of-Truth Map"
normative: false
scope: ORG
status: draft
sensitivity: internal
sources:
  - "docs/AGENTS.md"
  - ".opencode/skills/work-management/references/work-management.md"
---

# Source-of-Truth Map

> **Derived and non-authoritative.** Resolve questions and take action only in the cited canonical destination.

| Concern | Canonical destination | Wiki use |
|---|---|---|
| Current operational state, owner, dependencies, blockers, evidence, approvals, or Target Date | The applicable central `Arzov/arz-workspace` Issue | Route only; never snapshot live state. |
| Procedure or operating workflow | The applicable active skill | Help discover the skill; do not duplicate or change its procedure. |
| Approved product, company, or architecture decision | The approved specification or ADR | Connect related decisions and disclose any conflict. |
| Executable behavior | The relevant code and tests | Provide high-level context only; verify behavior at the executable source. |
| Cross-source synthesis | The correctly scoped wiki page | Offer concise, cited, non-normative context. |

If sources disagree, are missing, or cannot be verified, do not choose a winner in the wiki. Disclose the conflict, route the reader to the canonical sources for the concern, and treat affected synthesis as untrusted or stale pending review.
