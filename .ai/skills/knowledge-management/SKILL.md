---
name: knowledge-management
description: "Manual knowledge ingest, concern-routed wiki query, and Markdown knowledge lint for .ai/knowledge roots. Use when adding a cited source manifest, synthesizing or retrieving scoped wiki context, checking provenance/frontmatter/links/scope/sensitivity, or assessing staleness and contradictions."
---

# Knowledge Management

Use this skill only for the small, derived knowledge layer at these roots:

```
.ai/knowledge/                        # ORG
projects/arzov/.ai/knowledge/         # ARZ
projects/streeling/.ai/knowledge/     # STG
```

- The wiki is never authoritative.
- The wiki helps discover and synthesize sources.
- The wiki cannot replace policy, operational records, approved decisions, or executable behavior.

## Concern Routing

Every agent routes the question before reading or writing synthesis.

| Concern | Canonical destination |
|---|---|
| Current state, owner, blockers, evidence, approvals, or Target Date | Applicable canonical central Issue |
| Procedure or workflow | Applicable active skill |
| Approved decision | Approved specification or ADR |
| Executable behavior | Relevant code and tests |
| Cross-source synthesis | Correctly scoped wiki page, with citations |

- Answer from the canonical destination when the question asks for action or authoritative state.
- A wiki answer identifies itself as derived.
- A wiki answer cites its sources.
- A wiki answer directs action back to the canonical destination.

## Manual Ingest

1. **Choose one scope and root.** Determine whether the source is ORG, ARZ, or STG.
2. **Pre-screen access and sensitivity.** Read only sources allowed by the current role and work envelope.
3. **Identify provenance.** Record the workspace-relative canonical path, a stable named section, the exact SHA-256 fingerprint of the source bytes, the source scope, and the sensitivity in the root's `raw/` manifest.
4. **Check existing synthesis.** Find every page citing the source, compare fingerprints, and inspect whether the source adds context, supersedes a claim, or contradicts another source.
5. **Draft the smallest useful change.** Create or update concise synthesis with valid frontmatter, `normative: false`, exact root scope, `status: draft`, declared sensitivity, and non-empty sources.
6. **Disclose uncertainty and contradiction.** Name the conflict, cite each source, and route the concern to its canonical destination.
7. **Maintain navigation and history.** Update the applicable indexes and append a dated log entry with source paths, affected pages, and review pending.
8. **Require human review.** Keep generated or changed synthesis at `draft` until a human reviews content and provenance.

Constraints attached to those steps:

- Do not ingest one project's synthesis into another project root.
- An ORG boundary map may link both projects only to explain company/project boundaries.
- Reject credentials, secrets, PII, environment values, signing material, protected artifacts, live operational snapshots, and content whose sensitivity is uncertain.
- A `restricted` label does not grant access.
- Store references, not copied source bodies.
- Prominently route decisions and action to canonical sources.
- Do not silently reconcile competing claims.
- Use `stale` when prior synthesis is no longer dependable.
- Never rewrite an earlier log entry.
- Never claim Issue lifecycle state in a log entry.
- Only a human review supports changing `draft` to `reviewed`.
- if provenance, scope, access, sensitivity, or canonical routing cannot be established → fail closed and make no ingest change.

## Query

1. Classify the concern using the routing table and select exactly one root from the requested scope.
2. Consult the canonical destination first when current state, procedure, decisions, or behavior are requested.
3. Verify page frontmatter, source registration, fingerprint currency when available, status, and sensitivity before relying on synthesis.
4. Return a concise answer labeled derived and non-authoritative, with source paths and the canonical destination for action.
5. Surface contradictions, stale status, missing evidence, and review state.

- Use wiki pages only for cross-source context.
- Respect the caller's existing access boundary.
- Do not reveal `internal` or `restricted` content to an unauthorized audience.
- Never infer permission from discoverability.
- Route rather than guess.
- if the scope is ambiguous → fail closed.
- if a source is inaccessible → fail closed.
- if a fingerprint changed without review → fail closed.
- if sensitivity cannot be honored → fail closed.
- if sources conflict on the requested concern → fail closed.

## Lint

Perform targeted static review without adding tools or dependencies.

| Check | Invariant |
|---|---|
| Frontmatter | Every knowledge Markdown page has valid YAML frontmatter |
| `wiki/` page fields | Non-empty `title` and `sources`, exact `normative: false`, root-matching scalar `scope`, `status` in `draft\|reviewed\|stale`, `sensitivity` in `public\|internal\|restricted` |
| Source manifest | Every canonical source cited by wiki synthesis has a raw manifest entry with path, stable section, SHA-256 fingerprint, scope, and sensitivity; flag changed or unverifiable fingerprints |
| Links and indexes | Relative links resolve, and root and wiki indexes link every page expected by the corpus |
| Logs | Append-only, and each new entry states date, source paths, affected pages, and human-review state without operational lifecycle claims |
| Isolation | ORG/ARZ/STG isolation, company-policy precedence, and absence of another project's synthesis from a project root |
| Content rejects | Secrets, credentials, PII, environment/signing values, current Issue state, copied canonical bodies, authority claims, sensitivity downgrades |
| Mechanism rejects | Embeddings, RAG, qmd, semantic search, MCP, plugins, external indexes, services, generated skill promotion, new dependencies |

- Any failed invariant blocks review promotion.
- Report exact pages and reasons.
- Do not repair outside the current work envelope.

## Provenance, Contradictions, and Staleness

- Source paths and stable sections make claims traceable.
- SHA-256 fingerprints identify the source version used.
- A hash is evidence of byte identity, not of authority or truth.
- if a source changes → re-read the registered section and every dependent page before accepting a new fingerprint.
- Never make the wiki the tie-breaker.
- if sources conflict → preserve both citations, state the conflict neutrally, and route it by concern.
- Mark synthesis `stale` when its supporting source changed, disappeared, became inaccessible, or no longer supports the claim.
- Human review is required to return stale content to `reviewed`.

## Security and Scope Isolation

| Sensitivity | Meaning |
|---|---|
| `public` | May be suitable for public context |
| `internal` | Company-limited |
| `restricted` | Requires an existing explicit access basis |

- Classification never grants access.
- Classification never authorizes publication.
- Minimize data: prefer reference manifests and paraphrased synthesis.
- Never copy credentials, personal data, protected source bodies, environment values, signing material, or live operational records.
- Project roots contain only their own scope.
- A project root cannot override company policy.
- A project root cannot include another project's synthesis.
- ORG pages may describe project boundaries but route project detail to the project root.
- Field context distinguishes this company scope from the Organization department code.

## Hard Boundaries

This skill authorizes none of the following:

- Automatic chat persistence, source watching, or unattended generation.
- Skill generation or skill promotion.
- Issue or Project mutation, or any authority claim.
- Commits, branches, pull requests, publication, deployment, release, or outreach.
- Any other Git, GitHub, product, submodule, infrastructure, or external mutation.

Additional prohibitions:

- Do not add or use embeddings, RAG, qmd, semantic-search services, MCP, plugins, external indexes, crawlers, or new dependencies.
- Do not turn an allowed command, nested tool, or approval into a mutation wrapper.
- if the requested work needs a forbidden capability or exceeds the supplied write envelope → stop and report the blocker.
