---
title: "Company Raw Source Register"
normative: false
scope: ORG
status: draft
sensitivity: internal
sources:
  - "docs/AGENTS.md"
  - ".opencode/skills/work-management/references/work-management.md"
  - "projects/arzov/README.md"
  - "projects/streeling/README.md"
---

# Company Raw Source Register

> **Reference manifest only.** This page does not copy source bodies or replace the registered sources.

Fingerprints are SHA-256 values for the approved source versions used by the bootstrap synthesis.

| Source path | Stable section(s) | SHA-256 fingerprint | Scope | Sensitivity |
|---|---|---|---|---|
| `docs/AGENTS.md` | `Exactly Three Leaders`; `SDD and Central Issues` | `4fb8ee59598ebfc5c5aa1cd5602ad580fa4470aab8e495167d4504ba66a99388` | `ORG` | `internal` |
| `.opencode/skills/work-management/references/work-management.md` | `Records and Hierarchy`; `Evidence and Review`; `Roles and Mutation Routing` | `d6e91faa767bbd8dd466622eaf52896c6ba54a615780358711f2c7c419e1d197` | `ORG` | `internal` |
| `projects/arzov/README.md` | `Project Boundary`; `Scope`; `Repositories` | `b45a5b2b855cc3c3d5293b1fcd96fc95200f29cc61b327493a947a5292205b35` | `ARZ` | `public` |
| `projects/streeling/README.md` | `Project Boundary`; `Scope`; `Repositories` | `a38c7c0e3c0c5eaac4cc34e1cb84ec8035841d34af4625613913c64dbcb05279` | `STG` | `public` |

An ingest appends a new manifest record rather than placing canonical source content in `raw/`. A fingerprint mismatch requires revalidation and may make dependent synthesis stale.
