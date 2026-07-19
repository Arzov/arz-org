# Tasks — Repository Identity Migration

Status: done · Executor: CTO direct · Validation: FAST V1 · External mutation: none

- [x] T01 CREATE `.opencode/specs/org-repository-identity-migration/spec.md` — record the approved ORG decision, exception, requirements, and acceptance.
- [x] T02 CREATE `.opencode/specs/org-repository-identity-migration/plan.md` — record findings, dependency graph, risks, validation, and external follow-up.
- [x] T03 MODIFY active `.opencode/agents/**` and `.opencode/skills/**` — target the future central repository and encode the exception/pause.
- [x] T04 MODIFY `.github/issue-taxonomy.json`, `.github/gitflow/contract.json`, workflows, forms/templates, scripts, and tests — migrate the machine identity surface.
- [x] T05 MODIFY `README.md`, `docs/**`, and project READMEs — migrate active guidance and explain company/ARZ boundaries.
- [x] T06 MODIFY `.opencode/knowledge/**` and active spec references — update canonical routing and source records.
- [x] T07 CREATE `docs/operations/repository-identity-migration.md` — provide exact human commands, pause, verification, resume, and rollback.
- [x] T08 MODIFY `.github/scripts/artifact-contracts.test.mjs` — add the targeted identity/exception/runbook contract.
- [x] T09 VERIFY FAST V1 — availability, OpenCode, scans, parse, targeted test, Actions, links, diff, and protected submodules.
- [x] T10 MODIFY this checklist and the spec acceptance mapping — record verified evidence without claiming external completion.

## Evidence

- Name availability: `gh repo view Arzov/arz-org --json nameWithOwner,url,visibility,isPrivate,hasIssuesEnabled,hasWikiEnabled,defaultBranchRef` returned “Could not resolve to a Repository”; the name appeared unoccupied to the authenticated read-only check and was not reserved.
- OpenCode: `opencode debug config && opencode debug skill` ran once after edits and exited 0; the resolved skills included the updated central reference examples.
- Parsing: 3 JSON and 11 root `.github` YAML files parsed successfully.
- Targeted contract: `node --test --test-name-pattern='repository identity migration targets' .github/scripts/artifact-contracts.test.mjs` passed 1/1.
- Identity scan: active root contracts contain no pre-rename GitHub identity outside the explicit human migration source/rollback runbook; completed specs and the labeled historical Project preview retain dated evidence only.
- Actions scan: all root central repository references use `Arzov/arz-org`; protected Streeling workflow scans found no old or new cross-repository reference to migrate locally.
- Links: local links in 30 changed Markdown files resolved.
- Safety: `git diff --check` passed; `origin` remained at the pre-rename URL recorded in the human runbook; protected submodule pointers remained `75940cea397c16c60f02de84201616a1fa98d5c9`, `00b1105b445eb5db6b186fc544d8d326895a13ef`, `6afa90b0495a6845417944ac1f05bd76d5345b21`, and `d5a1028ebfc9c9f43d2b7178057bcf49f63ac091`.
- Skipped by FAST V1: full suites, coverage, product builds, and external execution. No repository rename, remote change, GitHub mutation, commit, push, PR, release, deployment, credential write, product write, or submodule-pointer mutation occurred.
