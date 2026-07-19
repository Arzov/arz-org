---
title: "ARZ Knowledge Schema"
normative: false
scope: ARZ
status: draft
sensitivity: internal
sources:
  - ".opencode/specs/org-llm-wiki/spec.md"
  - "projects/arzov/README.md"
---

# ARZ Knowledge Schema

> **Derived and non-authoritative.** Company policy and cited ARZ sources govern action.

- `raw/` stores source path, stable section, SHA-256 fingerprint, scope, and sensitivity, not copied source bodies.
- `wiki/` stores concise ARZ-only synthesis and an append-only log.
- Every wiki page requires non-empty `title` and `sources`, `normative: false`, exact scalar `scope: ARZ`, `status: draft|reviewed|stale`, and `sensitivity: public|internal|restricted`.
- Human review is required before `reviewed`; bootstrap pages remain `draft`.
- Root and wiki indexes must cover all pages, relative links must resolve, source fingerprints must match, and log history must not be rewritten.
- Reject secrets, PII, environment or signing values, live Issue state, copied canonical bodies, company-policy overrides, STG synthesis, and unsupported authority claims.
- Missing or contradictory provenance, a fingerprint mismatch, uncertain sensitivity, or cross-scope content fails closed and is routed to the canonical source.
