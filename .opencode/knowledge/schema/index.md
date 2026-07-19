---
title: "Company Knowledge Schema"
normative: false
scope: ORG
status: draft
sensitivity: internal
sources:
  - ".opencode/specs/org-llm-wiki/spec.md"
  - ".opencode/specs/org-llm-wiki/plan.md"
---

# Company Knowledge Schema

> **Derived and non-authoritative.** The approved specification and canonical sources govern action.

## Layer Responsibilities

- `raw/` contains append-only source reference manifests: workspace-relative path, stable section, SHA-256 fingerprint, scope, and sensitivity. It does not copy source bodies.
- `schema/` documents this root's Markdown and lint contract without executable dependencies.
- `wiki/` contains concise, cited synthesis plus an append-only ingest log. It never becomes policy or an operational record.

## Wiki Frontmatter

Every Markdown page under `wiki/` must have valid YAML frontmatter with:

| Field | Contract |
|---|---|
| `title` | Non-empty string. |
| `normative` | Exactly `false`. |
| `scope` | Exact scalar `ORG` in this root. |
| `status` | One of `draft`, `reviewed`, or `stale`. |
| `sensitivity` | One of `public`, `internal`, or `restricted`. |
| `sources` | Non-empty YAML list of canonical workspace-relative source paths. |

Human review is required before `status: reviewed`. Bootstrap pages remain `draft`.

## Static Lint Invariants

- Every knowledge Markdown page has valid YAML frontmatter; every wiki page satisfies the exact field contract above.
- Every canonical source cited by wiki synthesis is registered with a stable section and SHA-256 fingerprint, and every relative link resolves inside the intended workspace boundary.
- Root and wiki indexes cover all initial pages; logs remain append-only and record source paths, created pages, and review state.
- ORG synthesis may explain project boundaries, but project synthesis cannot be absorbed here or used to override project sources. `scope: ORG` is distinct from the Organization department code by field/context.
- Reject secrets, credentials, PII, environment values, signing material, live Issue state, copied canonical bodies, unsupported authority claims, and cross-scope leakage.
- Reject embeddings, RAG, qmd, semantic-search infrastructure, MCP, plugins, external indexes, services, and new dependencies.
- A contradiction, missing source, unreadable source, fingerprint mismatch, or uncertain sensitivity fails closed; mark affected synthesis `stale` when appropriate and route to the canonical source.
