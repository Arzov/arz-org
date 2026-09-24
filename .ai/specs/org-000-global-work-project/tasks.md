> **Completed record — relocated and renamed 2026-08-06.** Canonical location: `.ai/specs/org-000-global-work-project/tasks.md`. Prior locations: `.ai/specs/history/arz-global-work-project/tasks.md` (2026-07-19) and `projects/arzov/specs/arz-global-work-project/tasks.md` (original). The `history/` subfolder and the `arz-` slug were superseded 2026-08-06 by user-approved option A: completed records live flat under `.ai/specs/org-{feature}/`; the `arz-`→`org-` rename corrects the scope (company work never defaults to ARZ). Renumbered 2026-09-23 under the `org-000` historical exception; prior canonical location `.ai/specs/org-global-work-project/tasks.md`. Body below preserved unchanged except for this banner.

# Tasks — Global Work Project

Status: done · Executor: Technology · Fan-in owner: CTO · Amended: 2026-07-19

Supersession note: PROJECT-PORTFOLIO-10 replaces the original four-view proposal with exactly one `Portfolio` table view. References in completed N0–N4 tasks to multiple views remain historical evidence of the 2026-07-18 package and are not active requirements.

## N0 — CTO Planning

- [x] T1 CREATE `projects/arzov/specs/arz-global-work-project/plan.md` — record findings, architecture, dependency graph, frozen contracts, risk review, and V2/static validation strategy.
- [x] T2 CREATE `projects/arzov/specs/arz-global-work-project/tasks.md` — atomize the approved local implementation and reserve shared fan-in updates for the CTO.

## N1 — Canvas Removal and Dedicated Root Hooks

- [x] T3 DELETE `apps/canvas/` — remove the complete tracked application and all ignored/generated local Canvas content so the directory no longer exists.
- [x] T4 MODIFY `.github/workflows/quality.yml` — remove only the proven Canvas-dedicated job while preserving operations and YAML/action validation jobs.
- [x] T5 MODIFY `.github/scripts/artifact-contracts.test.mjs` — remove only the obsolete Canvas package contract test while preserving unrelated operations tests.
- [x] T6 MODIFY `.gitignore` — remove only the obsolete local Canvas state entries.

## N2 — Runtime and Narrow GitHub Project Surface

- [x] T7 MODIFY `opencode.json` — remove Canvas watcher rules while preserving schema, graph, discovery, and protected-path controls.
- [x] T8 MODIFY `.opencode/agents/tch-cto.md` — add only fixed `ask` Project inspection/create/private-visibility/field/item shapes after broad `gh` denial; keep generic and destructive commands denied.
- [x] T9 MODIFY `.opencode/skills/github-operations/SKILL.md` — define Project triggers, authorization/confirmation gates, exact safe command families, ID validation, private verification, forbidden commands, manual view limitation, and secret-free receipts.

## N3 — Active Policy, Operator Docs, and Historical Truth

- [x] T10 MODIFY `.opencode/skills/core/references/work-tracking.md` — make Issues canonical and exactly one private organization Project a non-duplicating portfolio index with minimal fields/views.
- [x] T11 MODIFY `.opencode/skills/core/references/standards.md` — align central-work summary with the approved Project index and unchanged external-mutation boundary.
- [x] T12 MODIFY `.opencode/skills/org-ceo-playbook/SKILL.md` — align CEO routing and source-of-truth policy with one portfolio Project.
- [x] T13 MODIFY `.opencode/skills/grw-cgo-playbook/SKILL.md` — align Growth policy while preserving Growth's GitHub mutation denial.
- [x] T14 MODIFY `.opencode/skills/grw-social-acquisition-playbook/SKILL.md` — replace the no-Project statement with non-canonical index policy and preserve leaf denial.
- [x] T15 MODIFY `.opencode/agents/org-ceo.md` — remove the active Canvas reference and allow only routing of exact authorized Project operations to the CTO.
- [x] T16 MODIFY `.opencode/agents/grw-cgo.md` — describe routing of exact authorized central-work/Project operations without granting Bash or GitHub mutation.
- [x] T17 MODIFY `projects/arzov/.opencode/skills/arz-operations/SKILL.md` — remove all active Canvas policy and specialize the one-Project portfolio contract without broadening permissions.
- [x] T18 MODIFY `README.md` — remove Canvas documentation and describe canonical Issues plus the non-canonical private organization Project.
- [x] T19 MODIFY `docs/AGENTS.md` — update exact role/permission and future-operations wording for the narrow Project surface; remove Canvas.
- [x] T20 MODIFY `docs/SKILLS.md` — document Project triggers and mutation gates in `github-operations` skill discovery/mapping.
- [x] T21 MODIFY `docs/operations/github-cli.md` — document required Project scope, exact role resolution, approved narrow Project surface, and forbidden commands.
- [x] T22 MODIFY `docs/operations/work-tracking.md` — provide the operator-facing canonical-Issues/non-canonical-Project model, fields, views, and conflict rule.
- [x] T23 DELETE `docs/operations/canvas.md` — remove the active local Canvas implementation contract.
- [x] T24 MODIFY `docs/operations/legacy-config-removal.md` — supersede the former out-of-scope Canvas disposition with truthful removal evidence and rollback impact.
- [x] T25 CREATE `docs/operations/github-project-preview.md` — record the exact no-execution preview, fixed metadata/field options, CLI steps, verification, capability/auth evidence, and manual view post-steps.
- [x] T26 MODIFY `projects/arzov/specs/arz-agentic-ops/spec.md` — add a minimal supersession notice without rewriting the completed historical decision record.

## N4 — CTO Fan-In and Evidence

- [x] T27 VERIFY active-reference removal — prove no active agent, skill, runtime config, README, or operations doc retains Canvas behavior; allow only explicitly superseded historical records.
- [x] T28 VERIFY Project policy consistency — prove Issues remain canonical, exactly one private organization Project is only an index, and fields/views/options match the approved spec.
- [x] T29 VERIFY runtime permission resolution — record exact role outcomes for approved Project shapes and forbidden generic API, GraphQL, auth/token, destructive, bulk, and leaf commands.
- [x] T30 RUN V2/static validation — OpenCode schema/config/agent/skill diagnostics, targeted YAML/tests, `gh` version/auth/help checks, deletion proof, and `git diff --check`; do not run product builds.
- [x] T31 VERIFY protected paths — compare status/diffs and submodule pointers for product/credential repositories, `.git`, and unrelated `.github/**`; preserve unrelated changes.
- [x] T32 REVIEW external preview — confirm owner `Arzov`, title `Arzov Work`, private visibility, canonical Issue source, exact fields/options/views, manual limitations, and zero external mutation.
- [x] T33 ADVERSARIALLY REVIEW AC1–AC9 — verify scope, gates, command denials, receipts/manual steps, historical truth, and remaining risks before reporting completion.

## Fan-In Evidence

- Parallel path-disjoint packages: N1 (`apps/canvas/**` plus proven dedicated root hooks), N2 (`opencode.json`, CTO permission file, `github-operations`), and N3 (active policy/docs plus one historical supersession notice). The CTO reconciled generated Canvas residue, exact mutation output flags, tasks, and final validation.
- Deletion/static: `apps/canvas/` and `docs/operations/canvas.md` are absent; active `.opencode/**`, `projects/arzov/.opencode/**`, `docs/**`, `.github/**`, `README.md`, and `opencode.json` scans return no Canvas behavior. Remaining Canvas language is confined to the approved removal spec/plan/tasks and explicitly superseded historical SDD records.
- OpenCode: version `1.18.3`; `opencode debug config` and `opencode debug agent tch-cto` resolve successfully; relevant global/project skills, including `github-operations` and `arz-operations`, are discovered; JSON and GitHub YAML parse successfully.
- CTO permission resolution: `gh --version` → `allow`; fixed authenticated Project list/view/field-list/item-list plus exact create/private edit/approved field-create/central-Issue item-add/single-select item-edit shapes → `ask`; `gh api`, `gh auth token`, agent `gh auth refresh`, Project delete/close, field-delete, item-delete/item-create, and other unlisted shapes → `deny`.
- Other roles: CEO and CGO Bash → `deny`; Technology Developer's later `*` Bash rule makes every `gh` command → `deny`; Growth leaf Bash → `deny`.
- GitHub capability: CLI `2.87.2`; redacted authentication succeeded and required `project` scope is present. Project create/edit/field/item/list/view help is available; create lacks visibility, edit supports `PRIVATE`, and no view-creation command exists. No auth scope was changed.
- Targeted tests: the five in-scope operations/config/workflow tests pass, including the preserved generic-Project-API denial contract. The complete existing artifact-contract file reports 6/8 pass; the two failures are pre-existing and outside this package (a literal leaf-prompt assertion and protected Streeling release-workflow state). No product build was run.
- Protected paths: no diff/status under `stg-app`, `stg-api`, `stg-infra`, or `arz-credentials`; submodule pointers remain `6afa90b0495a6845417944ac1f05bd76d5345b21`, `00b1105b445eb5db6b186fc544d8d326895a13ef`, `d5a1028ebfc9c9f43d2b7178057bcf49f63ac091`, and `75940cea397c16c60f02de84201616a1fa98d5c9` respectively. Only the Canvas-specific job/test changed under `.github/**`; `git diff --check` passes.
- External state: no Project, field, view, item, Issue, label, repository, auth scope, credential, Git history, PR, release, deployment, or submodule mutation occurred.

## External Mutation Boundary

No GitHub Project, field, view, item, Issue, label, repository, auth scope, credential, PR, release, deployment, Git history, branch, or submodule mutation is authorized. The preview is documentation only.

## N5 — PROJECT-PORTFOLIO-10 Portfolio Contract Amendment

- [x] T34 VERIFY current Project read-only — inspect Project #6 with the approved `gh project field-list`, `view`, and `item-list` shapes; record machine-visible fields/options, private/open state, item count, and CLI limitations without exposing private item content.
- [x] T35 MODIFY active OpenCode contracts — align the CEO, CTO, and CGO agents; shared standards/work-tracking/work-management/GitHub-operation references; and `arz-operations` project skill to exactly one `Portfolio` table view with the seven approved columns and optional temporary grouping/filtering only.
- [x] T36 MODIFY `docs/operations/github-project-preview.md` — provide complete reproducible manual private/status/date/view/workflow setup and a final human evidence checklist while preserving the original non-executed four-view preview under an explicit dated supersession boundary.
- [x] T37 MODIFY operator links and summaries — align `README.md`, `docs/AGENTS.md`, `docs/operations/work-tracking.md`, `docs/operations/github-cli.md`, and `docs/operations/way-of-working.md` with the active guide and current Project contract.
- [x] T38 VERIFY V1 fan-in — validate OpenCode config/agent/skill discovery, active discarded-view references, documentation links, work-management contracts/tests when applicable, protected paths, and `git diff --check`; run no product build.
- [x] T39 REPORT evidence boundary — distinguish machine receipts from user-supplied/manual-only view, workflow, DATE-subtype, and UI-order claims; report blockers, no external mutation, no commit, and OpenCode restart instructions.

## N5 Fan-In Evidence

- Read-only GitHub receipts: Project #6 is `Arzov Work`, organization-owned, open, private, and has zero items. `Title`, `Assignees`, `Status`, `Project`, `Department`, `Priority`, and `Target Date` are machine-visible; all expected single-select option names are present.
- Status limitation: the CLI returned `Todo`, `In Progress`, `Done`, `Ready`, `Blocked`, `Review`, `Cancelled`, not the intended UI order. The approved CLI cannot prove UI order, view count/configuration, workflows, or the generic `ProjectV2Field`-reported `Target Date` DATE subtype. No external correction is claimed; the user's report of completed manual Status/view setup remains attributed human evidence.
- Active-reference scan: every remaining `By Project`, `By Department`, or `My Work` occurrence is either an explicit supersession statement or content inside the clearly bounded 2026-07-18 historical preview/plan. Active contracts require exactly one `Portfolio` table view with the seven approved columns.
- OpenCode: `opencode debug config`, `opencode debug agent tch-cto`, `opencode debug agent org-ceo`, `opencode debug agent grw-cgo`, and `opencode debug skill` resolved successfully; the global and `arz-operations` skills remain discoverable.
- Tests/static: `node --test .github/scripts/work-management-permissions.test.mjs` passed 5/5; `git diff --check` passed. The broader artifact-contract suite passed 10/11 and retained its pre-existing protected-product failure for the Streeling reusable release-workflow caller; no in-scope assertion failed.
- Links/protected paths: modified local Markdown links resolve by path inspection. No JSON, `.github/**`, product repository, credential repository, or submodule-pointer change is present. No product build ran.
- External boundary: no Project, field, Status, view, workflow, item, Issue, label, auth, token, Git history, branch, commit, PR, release, deployment, or other external mutation occurred. Restart OpenCode to load the changed agents and skills.
