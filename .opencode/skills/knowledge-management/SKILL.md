---
name: knowledge-management
description: "Manual knowledge ingest, concern-routed wiki query, and Markdown knowledge lint for .opencode/knowledge roots. Use when adding a cited source manifest, synthesizing or retrieving scoped wiki context, checking provenance/frontmatter/links/scope/sensitivity, or assessing staleness and contradictions."
---

# Knowledge Management

Use this skill only for the small, derived knowledge layer at:

- `.opencode/knowledge/` for `ORG`
- `projects/arzov/.opencode/knowledge/` for `ARZ`
- `projects/streeling/.opencode/knowledge/` for `STG`

The wiki is never authoritative. It helps discover and synthesize sources; it cannot replace policy, operational records, approved decisions, or executable behavior.

## Concern Routing

Route the question before reading or writing synthesis:

| Concern | Canonical destination |
|---|---|
| Current state, owner, blockers, evidence, approvals, or Target Date | Applicable canonical central Issue |
| Procedure or workflow | Applicable active skill |
| Approved decision | Approved specification or ADR |
| Executable behavior | Relevant code and tests |
| Cross-source synthesis | Correctly scoped wiki page, with citations |

Answer from the canonical destination when the question asks for action or authoritative state. A wiki answer must identify itself as derived, cite its sources, and direct action back to them.

## Manual Ingest

1. **Choose one scope and root.** Determine whether the source is ORG, ARZ, or STG. Do not ingest one project's synthesis into another project root. An ORG boundary map may link both projects only to explain company/project boundaries.
2. **Pre-screen access and sensitivity.** Read only sources allowed by the current role and work envelope. Reject credentials, secrets, PII, environment values, signing material, protected artifacts, live operational snapshots, or content whose sensitivity is uncertain. A `restricted` label does not grant access.
3. **Identify provenance.** Record the workspace-relative canonical path, a stable named section, exact SHA-256 fingerprint of the source bytes, source scope, and sensitivity in the root's `raw/` manifest. Store references, not copied source bodies.
4. **Check existing synthesis.** Find every page citing the source. Compare fingerprints and inspect whether the source adds context, supersedes a claim, or contradicts another source.
5. **Draft the smallest useful change.** Create or update concise synthesis with valid frontmatter, `normative: false`, exact root scope, `status: draft`, declared sensitivity, and non-empty sources. Prominently route decisions and action to canonical sources.
6. **Disclose uncertainty and contradiction.** Do not silently reconcile competing claims. Name the conflict, cite each source, route the concern to its canonical destination, and use `stale` when prior synthesis is no longer dependable.
7. **Maintain navigation and history.** Update the applicable indexes. Append a dated log entry with source paths, affected pages, and review pending; never rewrite earlier log entries or claim Issue lifecycle state.
8. **Require human review.** Keep generated or changed synthesis at `draft` until a human reviews content and provenance. Only that review can support changing it to `reviewed`.

If provenance, scope, access, sensitivity, or canonical routing cannot be established, fail closed and make no ingest change.

## Query

1. Classify the concern using the routing table and select exactly one root from the requested scope.
2. Consult the canonical destination first when current state, procedure, decisions, or behavior are requested. Use wiki pages only for cross-source context.
3. Verify page frontmatter, source registration, fingerprint currency when available, status, and sensitivity before relying on synthesis.
4. Respect the caller's existing access boundary. Do not reveal `internal` or `restricted` content to an unauthorized audience, and never infer permission from discoverability.
5. Return a concise answer labeled derived/non-authoritative, with source paths and the canonical destination for action. Surface contradictions, stale status, missing evidence, and review state.

Fail closed when the scope is ambiguous, a source is inaccessible, a fingerprint has changed without review, sensitivity cannot be honored, or sources conflict on the requested concern. Route rather than guess.

## Lint

Perform targeted static review without adding tools or dependencies:

- Confirm every knowledge Markdown page has valid YAML frontmatter.
- For each `wiki/` page, require non-empty `title` and `sources`, exact `normative: false`, root-matching scalar `scope`, `status` in `draft|reviewed|stale`, and `sensitivity` in `public|internal|restricted`.
- Confirm each canonical source cited by wiki synthesis has a raw manifest entry with path, stable section, SHA-256 fingerprint, scope, and sensitivity; flag changed or unverifiable fingerprints.
- Resolve relative links and ensure root and wiki indexes link every page expected by the corpus.
- Confirm logs are append-only and new entries state date, source paths, affected pages, and human-review state without operational lifecycle claims.
- Check ORG/ARZ/STG isolation, company-policy precedence, and absence of another project's synthesis from a project root.
- Reject secrets, credentials, PII, environment/signing values, current Issue state, copied canonical bodies, authority claims, and sensitivity downgrades.
- Reject embeddings, RAG, qmd, semantic search, MCP, plugins, external indexes, services, generated skill promotion, and new dependencies.

Any failed invariant blocks review promotion. Report exact pages and reasons; do not repair outside the current work envelope.

## Provenance, Contradictions, and Staleness

Source paths and stable sections make claims traceable; SHA-256 fingerprints identify the source version used. A hash is evidence of byte identity, not authority or truth. When a source changes, re-read the registered section and every dependent page before accepting a new fingerprint.

Never make the wiki the tie-breaker. If sources conflict, preserve both citations, state the conflict neutrally, and route it by concern. Mark synthesis `stale` when its supporting source changed, disappeared, became inaccessible, or no longer supports the claim. Human review is required to return stale content to `reviewed`.

## Security and Scope Isolation

- `public` may be suitable for public context, `internal` is company-limited, and `restricted` requires an existing explicit access basis. Classification never grants access or authorizes publication.
- Minimize data. Prefer reference manifests and paraphrased synthesis; never copy credentials, personal data, protected source bodies, environment values, signing material, or live operational records.
- Project roots contain only their own scope. They cannot override company policy or include another project's synthesis. ORG pages may describe project boundaries but must route project detail to the project root. Field context distinguishes this company scope from the Organization department code.

## Hard Boundaries

This skill does not authorize automatic chat persistence, source watching, unattended generation, skill generation or promotion, Issue or Project mutation, authority claims, commits, branches, pull requests, publication, deployment, release, outreach, or any other Git, GitHub, product, submodule, infrastructure, or external mutation.

Do not add or use embeddings, RAG, qmd, semantic-search services, MCP, plugins, external indexes, crawlers, or new dependencies. Do not turn an allowed command, nested tool, or approval into a mutation wrapper. When the requested work needs any forbidden capability or exceeds the supplied write envelope, stop and report the blocker.
