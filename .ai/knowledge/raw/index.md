---
title: "Company Raw Source Register"
normative: false
scope: ORG
status: draft
sensitivity: internal
sources:
  - "docs/AGENTS.md"
  - ".ai/skills/work-management/references/work-management.md"
  - "projects/arzov/README.md"
  - "projects/streeling/README.md"
---

# Company Raw Source Register

> **Reference manifest only.** This page does not copy source bodies or replace the registered sources.

Fingerprints are SHA-256 values for the approved source versions used by the bootstrap synthesis.

| Source path | Stable section(s) | SHA-256 fingerprint | Scope | Sensitivity |
|---|---|---|---|---|
| `docs/AGENTS.md` | `Exactly Three Leaders`; `SDD and Central Issues` | `46ab83322bc28d55f9657a7db8008637e5dbd5b1ffd2af047e74678caac5b8b3` | `ORG` | `internal` |
| `.ai/skills/work-management/references/work-management.md` | `Records`; `Evidence and Human Gates`; `Tool and Mutation Authority` | `67d4b3e7eab0dd652bbb23ea482fdcc08da2243cd8aa5b1862b51765688ab7a3` | `ORG` | `internal` |
| `projects/arzov/README.md` | `Project Boundary`; `Scope`; `Repositories` | `002bfe78733b7a37d6eac0b224669a85c0d5bbaebf07b0f61b58efee38fb06ae` | `ARZ` | `public` |
| `projects/streeling/README.md` | `Project Boundary`; `Scope`; `Repositories` | `1b5459d7f87ab529445f888fb0d5cae12927677f37ccf73098b7b53bfc65eb31` | `STG` | `public` |

An ingest appends a new manifest record rather than placing canonical source content in `raw/`. A fingerprint mismatch requires revalidation and may make dependent synthesis stale.
