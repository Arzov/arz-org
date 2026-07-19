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
| `docs/AGENTS.md` | `Exactly Three Leaders`; `SDD and Central Issues` | `d6aa6df92442982ef0ceac6f8f138c220b190ca0a8c71c5246c9c70ce1d31c33` | `ORG` | `internal` |
| `.opencode/skills/work-management/references/work-management.md` | `Records and Hierarchy`; `Evidence and Review`; `Roles and Mutation Routing` | `ce9442c8486ecab6bd7f186da2a0558f540cdf860707b0f6ee30e9dc4c616cac` | `ORG` | `internal` |
| `projects/arzov/README.md` | `Project Boundary`; `Scope`; `Repositories` | `cbc92fb988ca90a2de76cceac85dca545fea2427c05cd58a2e1499030fca56de` | `ARZ` | `public` |
| `projects/streeling/README.md` | `Project Boundary`; `Scope`; `Repositories` | `5cc58001df1e6dcd0031930be9a3fb0f9fcabfbbf394cb06fe7fa20a18791c54` | `STG` | `public` |

An ingest appends a new manifest record rather than placing canonical source content in `raw/`. A fingerprint mismatch requires revalidation and may make dependent synthesis stale.
