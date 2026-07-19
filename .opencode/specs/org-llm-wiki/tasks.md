# Tasks — Simple LLM Wiki V1

Status: done · Executor: Technology Developer with CTO fan-in

Work item: `ORG-LLM-WIKI-V1` · Validation: FAST V1 · External mutation: none

The CTO owns this checklist and final fan-in. The implementation package reports completed IDs but does not edit this file.

## N1 — Company Knowledge Root

- [x] T01 CREATE `.opencode/knowledge/index.md` — navigate the three layers and state the non-authoritative boundary.
- [x] T02 CREATE `.opencode/knowledge/raw/index.md` — register the initial canonical company sources by path, stable section, SHA-256 fingerprint, scope, and sensitivity without copying bodies.
- [x] T03 CREATE `.opencode/knowledge/schema/index.md` — define layer responsibilities, status/sensitivity enums, required frontmatter, and lint invariants.
- [x] T04 CREATE `.opencode/knowledge/wiki/index.md` — index every initial company wiki page and route canonical concerns.
- [x] T05 CREATE `.opencode/knowledge/wiki/log.md` — initialize the append-only company ingest log with one bootstrap entry.
- [x] T06 CREATE `.opencode/knowledge/wiki/source-of-truth-map.md` — synthesize concern-based routing to Issues, skills, specs/ADRs, code/tests, and wiki.
- [x] T07 CREATE `.opencode/knowledge/wiki/organization-project-map.md` — synthesize the ORG/ARZ/STG boundary and peer-project model.

## N2 — ARZ Knowledge Root

- [x] T08 CREATE `projects/arzov/.opencode/knowledge/index.md` — navigate isolated ARZ raw/schema/wiki layers.
- [x] T09 CREATE `projects/arzov/.opencode/knowledge/raw/index.md` — register the ARZ README source by section and SHA-256 fingerprint.
- [x] T10 CREATE `projects/arzov/.opencode/knowledge/schema/index.md` — define the isolated ARZ page contract and company-policy precedence.
- [x] T11 CREATE `projects/arzov/.opencode/knowledge/wiki/index.md` — index every initial ARZ wiki page.
- [x] T12 CREATE `projects/arzov/.opencode/knowledge/wiki/log.md` — initialize the append-only ARZ ingest log.
- [x] T13 CREATE `projects/arzov/.opencode/knowledge/wiki/project-overview.md` — summarize the ordinary ARZ project boundary and current documented repository posture.

## N3 — STG Knowledge Root

- [x] T14 CREATE `projects/streeling/.opencode/knowledge/index.md` — navigate isolated STG raw/schema/wiki layers.
- [x] T15 CREATE `projects/streeling/.opencode/knowledge/raw/index.md` — register the STG README source by section and SHA-256 fingerprint.
- [x] T16 CREATE `projects/streeling/.opencode/knowledge/schema/index.md` — define the isolated STG page contract and company-policy precedence.
- [x] T17 CREATE `projects/streeling/.opencode/knowledge/wiki/index.md` — index every initial STG wiki page.
- [x] T18 CREATE `projects/streeling/.opencode/knowledge/wiki/log.md` — initialize the append-only STG ingest log.
- [x] T19 CREATE `projects/streeling/.opencode/knowledge/wiki/project-overview.md` — summarize Streeling's purpose, repositories, and source-of-truth boundary without reading product submodules.

## N4 — Global Knowledge Management Skill

- [x] T20 CREATE `.opencode/skills/knowledge-management/SKILL.md` — define triggers and non-triggers plus ingest, query, lint, provenance, contradiction, security, scope-isolation, human-review, and mutation boundaries.
- [x] T21 MODIFY `.opencode/agents/org-ceo.md` — point knowledge ingest/query/lint requests to `knowledge-management` without copying workflow or broadening permissions.
- [x] T22 MODIFY `.opencode/agents/tch-cto.md` — add the same thin knowledge-skill routing without changing GitHub or delegation policy.
- [x] T23 MODIFY `.opencode/agents/tch-developer.md` — add evidence-only knowledge-skill routing within delegated envelopes.
- [x] T24 MODIFY `.opencode/agents/grw-cgo.md` — add the same thin knowledge-skill routing without publication authority.
- [x] T25 MODIFY `.opencode/agents/grw-social-acquisition.md` — add the same thin knowledge-skill routing within delegated envelopes.
- [x] T26 MODIFY `.opencode/skills/org-ceo-playbook/SKILL.md` — link to `knowledge-management` for knowledge-layer work only.
- [x] T27 MODIFY `.opencode/skills/tch-cto-playbook/SKILL.md` — link to `knowledge-management` for knowledge-layer work only.
- [x] T28 MODIFY `.opencode/skills/tch-developer-playbook/SKILL.md` — link to `knowledge-management` for delegated knowledge-layer work only.
- [x] T29 MODIFY `.opencode/skills/grw-cgo-playbook/SKILL.md` — link to `knowledge-management` for knowledge-layer work only.
- [x] T30 MODIFY `.opencode/skills/grw-social-acquisition-playbook/SKILL.md` — link to `knowledge-management` for knowledge-layer work only.
- [x] T31 MODIFY `.opencode/skills/core/references/standards.md` — add one canonical pointer to the knowledge-layer boundary and skill.
- [x] T32 MODIFY `docs/SKILLS.md` — register the skill purpose/trigger and agent loading rule.
- [x] T33 MODIFY `README.md` — add concise knowledge-root and skill navigation.

## N5 — CTO Fan-In and FAST V1 Evidence

- [x] T34 VERIFY OpenCode configuration and skill discovery once; confirm `knowledge-management` is discovered and no runtime permission/agent graph change occurred.
- [x] T35 VERIFY targeted frontmatter, enum, source, index, link, reference, scope-isolation, bootstrap-log, and no-semantic-search checks.
- [x] T36 VERIFY sensitive-pattern and protected-path scans over the bounded changed content.
- [x] T37 VERIFY `git diff --check` and unchanged protected submodule pointers; run no product build.
- [x] T38 RECONCILE this checklist and map AC1–AC10 only from verified evidence; retain initial wiki pages as drafts pending human review.

## FAST V1 Evidence

- OpenCode: `opencode debug config && opencode debug skill` completed successfully once. The resolved runtime retained `org-ceo`, `subagent_depth: 2`, and the existing delegation graph; `knowledge-management` was discovered at `.opencode/skills/knowledge-management/SKILL.md`.
- Targeted static validation: the corrected inline checker passed for all 19 knowledge pages, exact trees, frontmatter fields/enums, non-empty sources, root/wiki index coverage, relative links, bootstrap logs, source fingerprints, project scope isolation, all five agent and five playbook references, skill workflow sections, and sensitive/live-state patterns. The first inline-checker invocation had a quoting-related Python syntax error and produced no validation result; the corrected rerun passed.
- Safety: `git diff --check` passed. `opencode.json`, `.github/**`, package manifests/lockfile, credential/product submodules, and protected paths had no diff. Protected submodule pointers remained `75940cea397c16c60f02de84201616a1fa98d5c9`, `00b1105b445eb5db6b186fc544d8d326895a13ef`, `6afa90b0495a6845417944ac1f05bd76d5345b21`, and `d5a1028ebfc9c9f43d2b7178057bcf49f63ac091`.
- Skipped by approved FAST V1: product builds, full test suites, coverage, semantic-search tooling, and external checks. No commit, push, PR, release, deploy, publication, Issue/Project mutation, or external operation ran.
- Review boundary: AC1–AC10 have implementation evidence, but all wiki pages remain `status: draft` pending human content/provenance review. No Issue lifecycle or closure state was changed or inferred.
