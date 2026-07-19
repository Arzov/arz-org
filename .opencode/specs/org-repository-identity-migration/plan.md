# Plan — Repository Identity Migration

Status: approved · Owner: CTO · Date: 2026-07-19

Work item: `REPO-RENAME-PREP-2` · Execution: direct CTO, no delegation · Validation: FAST V1

## Findings

- Active policy, machine contracts, workflows, forms, tests, docs, project READMEs, and knowledge routing used the pre-rename GitHub identity.
- Repository naming normally derives from scope, so the future `arz-org` name would be misread as ordinary ARZ without an explicit one-off exception.
- The approved GitHub operation surface forbids repository rename and local remote mutation; both remain human-only.
- Historical specs and the preserved historical Project preview must retain dated source identity as evidence.
- The local folder name is a filesystem path, not a GitHub identity, and does not require migration.

## Approach

1. Record the approved identity decision and immutable boundaries in this ORG spec set.
2. Update canonical work, scope, repository-naming, agent, and GitHub-operation policy.
3. Update root machine contracts, forms/templates, workflows, scripts, and tests as one identity surface.
4. Update active operator docs, project pointers, and knowledge routing while preserving explicitly historical material.
5. Add the human-only external migration runbook and keep all external state unchanged.
6. Add a targeted contract test, perform FAST V1 fan-in, and record only observed evidence.

## Dependency Graph

```text
N0 approved identity and boundaries
├── N1 canonical policy and fixed command shapes
├── N2 machine contracts, workflows, forms, scripts, tests
├── N3 docs, project pointers, knowledge routing
└── N4 human migration runbook
N1 + N2 + N3 + N4 -> N5 FAST V1 fan-in
```

No node is delegated under the explicit no-delegation instruction. The CTO owns all shared fan-in files.

## Risks

- **HIGH — split identity:** local contracts can become active before GitHub is renamed. Mitigation: mandatory pause wording and post-rename evidence gate.
- **HIGH — scope confusion:** the `arz-` prefix can be mistaken for ARZ ownership. Mitigation: repeat the sole-exception rule at naming and central-work boundaries.
- **MEDIUM — stale workflow resolution:** Actions may still resolve an old checkout/reference. Mitigation: root workflow migration plus targeted reference scan and human cutover verification.
- **MEDIUM — history corruption:** broad replacement can rewrite evidence. Mitigation: exclude `.opencode/specs/history/` and the labeled historical Project preview section.
- **LOW — local path churn:** renaming the folder or remotes would exceed preparation scope. Mitigation: preserve filesystem paths and prohibit Git mutation.

## Validation Strategy

- Read-only exact-name availability check through the approved GitHub inspection shape.
- Run OpenCode config and skill discovery once after edits.
- Scan active roots for the pre-rename identity, with only explicit migration-source/rollback text and labeled historical records allowed.
- Parse changed JSON and YAML, run one targeted repository-identity contract test, inspect Actions/reusable-workflow references, and check local Markdown links.
- Run `git diff --check` and verify protected submodule pointers/status.
- Skip full suites, coverage, and product builds under FAST V1.

## External Follow-Up

An authorized human follows `docs/operations/repository-identity-migration.md`. Until the human supplies the rename and remote receipts, external state remains pre-rename and local central-Issue/Project-item command shapes are intentionally paused.
