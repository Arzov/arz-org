# Spec — Simple LLM Wiki V1

Slug: `org-llm-wiki` · Status: approved · Date: 2026-07-19

Work item: `ORG-LLM-WIKI-V1` (user-approved local execution; no central Issue or Project mutation)

## Problem

Arzov's canonical knowledge is distributed across Issues, skills, specifications and ADRs, code and tests, project READMEs, and governance documentation. Agents need a small, navigable synthesis layer that accelerates context discovery without becoming a second authority, copying sensitive material, or adding semantic-search infrastructure.

## Decision Filter (≥2/3 required)

Entertain: indirect · Connect: ✅ · Transcend: ✅

## Approved Decisions

- Company knowledge lives at `.opencode/knowledge/`; ordinary project knowledge lives at `projects/{project}/.opencode/knowledge/`.
- Each knowledge root has three layers: `raw/` for immutable source manifests, `wiki/` for reviewed synthesis, and `schema/` for local structure and validation contracts.
- Every knowledge root has a navigable `index.md`; each `wiki/` has an `index.md` and append-only `log.md`.
- One global `knowledge-management` skill owns manual ingest, query, and lint workflows.
- Query routing is concern-specific: current state → canonical Issue; procedure → skill; decision → approved spec or ADR; executable behavior → code and tests; cross-source synthesis → wiki.
- Every generated wiki page is non-normative, uses scope `ORG`, `ARZ`, or `STG`, cites sources, and declares sensitivity.
- The initial corpus remains deliberately small and useful.

## Requirements

### R1 — Isolated Knowledge Roots

- Create one company root at `.opencode/knowledge/` and separate ARZ and STG roots at `projects/arzov/.opencode/knowledge/` and `projects/streeling/.opencode/knowledge/`.
- Company synthesis may map project boundaries but must not absorb project-only knowledge.
- Project wiki content cannot override company policy or content from another project.

### R2 — Layer Contracts

- `raw/` stores source registers and immutable reference manifests. It defaults to paths, stable sections, and content hashes rather than copied source bodies, especially for sensitive material.
- `wiki/` stores concise derived synthesis only. It is never authoritative and must link readers to the canonical source for decisions or action.
- `schema/` documents required frontmatter and lint rules without adding a dependency or executable service.
- Indexes link every initial page; append-only logs record bootstrap and future accepted ingests without rewriting prior entries.

### R3 — Provenance and Safety

- Every wiki page frontmatter includes `title`, `normative: false`, one registered `scope`, `status`, `sensitivity`, and non-empty `sources`.
- Allowed statuses and sensitivity classes are defined by the local schema.
- No page may include secrets, credentials, PII, copied environment values, signing material, or current Issue state.
- Contradictions are disclosed and routed to canonical sources; the wiki never resolves them by claiming authority.
- Durable acceptance requires human review. Chat content is not persisted automatically.

### R4 — Knowledge Management Skill

- Add one discoverable global skill at `.opencode/skills/knowledge-management/SKILL.md`.
- Define explicit `ingest`, `query`, and `lint` workflows, including provenance, scope isolation, contradiction handling, security checks, and concern-based routing.
- The skill must not promote skills, mutate Issues or Projects, commit, publish, or claim authority.
- Agents and playbooks link to the skill without duplicating its workflow.

### R5 — Simple V1 Boundary

- Use Markdown and existing OpenCode discovery only.
- Do not add embeddings, RAG, qmd, MCP, plugins, external indexes, services, or dependencies.
- Do not automatically persist chat content or generate/promote skills.
- Do not mutate GitHub, Git history, product repositories, submodule pointers, or external state.

## Acceptance Criteria

- [x] AC1: Approved `spec.md`, CTO-owned `plan.md`, and `tasks.md` exist under `.opencode/specs/org-llm-wiki/`.
- [x] AC2: Global knowledge contains a raw source register, schemas, wiki index/log, a source-of-truth map, and an organization/project map.
- [x] AC3: ARZ and STG each contain isolated `raw/`, `schema/`, and `wiki/` indexes, an append-only wiki log, and a concise project overview.
- [x] AC4: `knowledge-management` is discoverable and defines ingest, query, lint, provenance, contradiction, security, and query-routing behavior.
- [x] AC5: Global agents and role playbooks point to the skill without copying its workflow.
- [x] AC6: Every initial wiki page has valid frontmatter with `normative: false`, registered scope, status, sensitivity, and sources.
- [x] AC7: Knowledge indexes link every initial page and each wiki log records the bootstrap.
- [x] AC8: The corpus contains no secrets, PII, current Issue state, or duplicated skill/spec bodies.
- [x] AC9: No semantic-search dependency, external index, MCP, or plugin is introduced.
- [x] AC10: FAST V1 checks pass and protected paths and submodule pointers remain unchanged.

These checkboxes record CTO-verified implementation evidence only. The spec remains `approved`; initial wiki pages remain `draft` pending human content/provenance review, and no Issue lifecycle or terminal acceptance is inferred.

## Out of Scope

- Embeddings, vector databases, RAG, qmd, semantic search, MCP, plugins, crawlers, and external indexing.
- Automatic chat persistence, source watching, scheduled ingestion, or unattended page generation.
- Automatic skill generation or promotion.
- Creating, updating, transitioning, or closing Issues or Project items.
- Commits, pushes, pull requests, releases, deployments, publication, outreach, or other external mutation.
- Copying canonical skills, specifications, ADRs, source code, tests, sensitive source bodies, or live operational state into the wiki.
