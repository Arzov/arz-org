# Plan — Simple LLM Wiki V1

Status: approved · Owner: CTO · Date: 2026-07-19

Work item: `ORG-LLM-WIKI-V1` (local versioned artifacts; no central Issue, Project, Git-history, or external mutation)

## Findings

- No company or project `.opencode/knowledge/` root currently exists.
- Root `.opencode/skills/` is the default OpenCode discovery location, so a correctly formed global `knowledge-management/SKILL.md` needs no runtime configuration change.
- Company policy, work lifecycle, agent graph, SDD roots, and ORG/ARZ/STG boundaries already have canonical sources. The wiki must route to those sources rather than restating them as policy.
- ARZ and STG have separate project READMEs suitable for a small first project overview; no ARZ product repositories exist, while STG product repositories are protected submodules and need not be read or changed.
- All five agent entrypoints and five role playbooks already load capabilities on demand and can point to one global skill with a single non-duplicating instruction.
- The worktree and protected submodule pointers were clean at investigation time.

## Source-of-Truth Boundary

| Concern | Canonical destination | Wiki role |
|---|---|---|
| Current operational state, owner, blockers, evidence, Target Date | Central `Arzov/arz-workspace` Issue | Route only; never snapshot live state |
| Procedure | Applicable active skill | Summarize discovery context and link |
| Approved decision | Approved spec or ADR | Cross-link and disclose conflicts |
| Executable behavior | Code and tests | Explain at a high level; defer verification |
| Cross-source synthesis | Scoped wiki page | Derived, cited, non-normative context |

## Approach

1. Materialize the approved company spec, this plan, and an atomized task graph before implementation.
2. Create symmetrical company, ARZ, and STG knowledge roots with `raw/`, `schema/`, and `wiki/` layers.
3. Keep raw content to source manifests containing workspace-relative paths, stable sections, and SHA-256 fingerprints; do not copy sensitive source bodies.
4. Bootstrap only two company synthesis pages and one overview per ordinary project, plus indexes and append-only logs.
5. Define one Markdown-first schema and repeat the minimum project-local schema needed to lint a root in isolation without creating executable dependencies.
6. Add one discoverable global skill that performs manual ingest, concern-routed query, and targeted lint, while failing closed on provenance, contradictions, scope, or sensitivity.
7. Point agents, role playbooks, README, and skill documentation to the global skill without copying its workflow.
8. Keep all shared indexes, logs, and the checklist under one implementation owner, then perform CTO fan-in and FAST V1 checks once.

## Dependency Graph

```text
N0 approved spec + CTO plan/tasks
└── N1 single-writer implementation package
    ├── company knowledge root
    ├── ARZ knowledge root
    ├── STG knowledge root
    ├── knowledge-management skill
    └── thin agent/playbook/docs references
N1 -> N2 CTO fan-in, checklist reconciliation, and FAST V1 validation
```

One implementation package is intentional: indexes, logs, source routing, and references form a shared consistency surface, so splitting them would add merge and stale-link risk without saving meaningful time.

## Affected Areas

| Area | Changes |
|---|---|
| Company SDD | Approved spec, plan, tasks, evidence reconciliation |
| Company knowledge | Root index; raw source register; page schema; source-of-truth and organization/project maps; wiki index/log |
| ARZ knowledge | Isolated root/raw/schema/wiki indexes, log, concise overview |
| STG knowledge | Isolated root/raw/schema/wiki indexes, log, concise overview |
| Global skill | Discoverable `knowledge-management` ingest/query/lint workflow |
| Runtime guidance | Thin references from agents and role playbooks; no permission or graph changes |
| Documentation | Skill catalog and workspace navigation links |

## Frozen Contracts

- Wiki content is derived and never authoritative. Canonical Issues, skills, approved specs/ADRs, code, and tests win by concern.
- Company and project knowledge stay isolated. Project pages use only their registered scope and cannot override global policy or another project.
- Raw defaults to immutable reference manifests with path, section, and hash, not copied sensitive content.
- Every initial wiki page declares `normative: false`, one of `ORG|ARZ|STG`, `draft|reviewed|stale`, `public|internal|restricted`, and non-empty sources.
- Human review is required before a draft is marked reviewed; chat is never persisted automatically.
- Contradictions are recorded and routed to canonical sources rather than silently resolved.
- No embeddings, RAG, qmd, semantic search, MCP, plugin, external index, service, or new dependency.
- No automatic skill promotion, Issue/Project mutation, commit, publication, authority claim, product/submodule write, or external mutation.
- All technical and operational documentation is English-only.

## Adversarial Assessment

Assessment: ✅ Safe if the corpus remains small and validation fails closed.

- **HIGH — authority drift:** polished summaries can be mistaken for policy. Mitigation: mandatory `normative: false`, prominent page notices, concern routing, and canonical links.
- **HIGH — sensitive duplication:** ingestion could copy credentials or personal data. Mitigation: manifests by default, sensitivity classification, protected-path denylist, and secret/PII lint before acceptance.
- **MEDIUM — scope leakage:** company and project content could blur. Mitigation: separate roots, exact scope frontmatter, source-prefix lint, and no cross-project synthesis in project roots.
- **MEDIUM — stale synthesis:** source changes can invalidate a page. Mitigation: source fingerprints, `stale` status, contradiction records, and append-only ingest log.
- **LOW — tool sprawl:** a wiki could invite indexing infrastructure. Mitigation: Markdown-only V1 and explicit exclusions.

## Validation Strategy

Validation level: FAST V1.

- Run `opencode debug config` and `opencode debug skill` once in one OpenCode diagnostic invocation; verify `knowledge-management` discovery and unchanged agent graph/permissions.
- Run one small targeted local checker for frontmatter fields/values, non-empty sources, scope/path isolation, index coverage, relative links, thin references, bootstrap log entries, and forbidden semantic-search/runtime additions.
- Scan changed knowledge and skill content for common credential/PII patterns and forbidden protected-path references.
- Run `git diff --check` and compare protected submodule status with the investigation baseline.
- Do not run product builds, full suites, coverage, or any external command.

## Human Review Gate

Initial pages remain `status: draft`. FAST V1 proves structure and safety only. A human must review content and provenance before changing a page to `reviewed`; this implementation does not infer that acceptance or mutate any work lifecycle.
