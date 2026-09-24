> **Completed record — relocated and renamed 2026-08-06.** Canonical location: `.ai/specs/org-000-global-work-project/spec.md`. Prior locations: `.ai/specs/history/arz-global-work-project/spec.md` (2026-07-19) and `projects/arzov/specs/arz-global-work-project/spec.md` (original). The `history/` subfolder and the `arz-` slug were superseded 2026-08-06 by user-approved option A: completed records live flat under `.ai/specs/org-{feature}/`; the `arz-`→`org-` rename corrects the scope (company work never defaults to ARZ). Renumbered 2026-09-23 under the `org-000` historical exception; prior canonical location `.ai/specs/org-global-work-project/spec.md`. Body below preserved unchanged except for this banner.

# Spec — Global Work Project

Slug: `org-000-global-work-project` · Status: done · Date: 2026-07-18

Supersession note: On 2026-07-19, the human owner simplified the approved Project configuration to exactly one `Portfolio` view. The previously proposed `By Project`, `By Department`, and `My Work` views are no longer required.

## Problem

The local Astro Canvas duplicates a view that GitHub Projects can provide directly from the central Issue system. Maintaining local application code, credentials, cache behavior, and agent policy for Canvas adds unnecessary operational surface. Arzov instead needs one organization-level GitHub Project that indexes central Issues and groups them by product/project while keeping GitHub Issues as the source of truth.

## Decision Filter (≥2/3 required)

Entertain: indirect · Connect: ✅ · Transcend: ✅

## Approved Decisions

- Remove the local Canvas application and all active Canvas instructions from agents, skills, runtime configuration, and operational documentation.
- Keep historical specs as decision history, but mark the former Canvas direction as superseded where needed.
- Keep all operational Issues in `Arzov/arz-workspace`.
- Use one private organization-level GitHub Project as an index/view over those Issues; the Project does not replace Issue bodies, ownership, or lifecycle history.
- Use GitHub CLI through the narrow `github-operations` skill. Do not enable generic `gh api`, GitHub MCP, or broad shell mutation.
- GitHub Project creation, field creation, and item mutation require an exact preview, explicit user confirmation, and runtime `ask` approval.
- Leaves remain unable to mutate GitHub. CEO and CGO route authorized operations to CTO.
- Product repositories and submodule pointers remain read-only in this work.

## Requirements

### R1 — Remove Canvas

- Delete `apps/canvas/` and any Canvas-specific root workflow/config artifact owned by this workspace.
- Remove Canvas from active agent prompts, playbooks, skills, runtime watcher rules, README/docs, and current operations policy.
- Remove obsolete Canvas-only dependencies and commands without affecting other agent/runtime capabilities.
- Preserve unrelated files and all protected product repositories.

### R2 — Global Project Policy

- Update central-work policy so Issues remain canonical and one organization-level GitHub Project provides portfolio views.
- Group work by registered project code, with initial support for `ARZ` and `STG`.
- Keep exactly one initiative level with direct executable children.
- Avoid duplicated status or acceptance criteria between Issues, specs, and Project fields.
- Define minimal Project fields and exactly one `Portfolio` view rather than recreating a custom application model.

### R3 — GitHub CLI Capability

- Extend `github-operations` with narrow `gh project` read/create/field/item operations.
- Keep all project mutations behind explicit user authorization, exact preview, confirmation, and runtime `ask`.
- Deny Project deletion, arbitrary GraphQL/API, credential/token commands, bulk mutation, and unrelated GitHub operations.
- Validate required GitHub CLI version/auth scopes without printing or requesting token values.
- Record a secret-free receipt after each authorized mutation.

### R4 — External Creation Gate

- Prepare an exact preview containing owner, title, visibility, fields, initial options, and intended Issue sources.
- Do not create the GitHub Project or mutate GitHub until the user confirms that exact preview.
- If required `project` authorization is absent, provide the single human-operated `gh auth refresh` step without exposing credentials.

## Proposed Minimal Project

- Owner: GitHub organization `Arzov`.
- Working title: `Arzov Work`.
- Visibility: private.
- Canonical source: Issues in `Arzov/arz-workspace`.
- Fields:
  - `Status` — GitHub native workflow status.
  - `Project` — single select, initially `ARZ` and `STG`.
  - `Department` — single select, initially `ORG`, `TCH`, and `GRW`.
  - `Priority` — single select, `P0`, `P1`, `P2`, and `P3`.
- View: exactly one table view named `Portfolio`.

## Acceptance Criteria

- [x] AC1: `apps/canvas/` and active Canvas-only operational artifacts are removed.
- [x] AC2: Active agents, skills, runtime config, and operations docs contain no Canvas behavior or requirement.
- [x] AC3: Historical decision records remain truthful and identify the Canvas direction as superseded where relevant.
- [x] AC4: Central work policy defines Issues as source of truth and the organization Project as a non-duplicating portfolio index.
- [x] AC5: `github-operations` supports only the approved narrow Project command shapes behind `ask` and explicit authorization.
- [x] AC6: Project deletion, generic API/GraphQL, credential exposure, and leaf GitHub mutation remain denied.
- [x] AC7: OpenCode config, agent permissions, and skill discovery validate after the removal/update.
- [x] AC8: Product repositories, `.git`, credentials, and submodule pointers remain unchanged.
- [x] AC9: An exact external-mutation preview is ready, but no Project is created before the user's confirmation.

## Out of Scope

- Modifying `stg-app`, `stg-api`, `stg-infra`, or `arz-credentials`.
- Creating or modifying product-repository Actions/rulesets.
- Moving Issues out of `Arzov/arz-workspace`.
- Creating more than one organization-level Project.
- Automatic bulk migration or mutation of Issues.
- Creating the external Project before exact user confirmation.
