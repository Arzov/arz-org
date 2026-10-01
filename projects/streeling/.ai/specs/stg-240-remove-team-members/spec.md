# Specification — Remove Team Membership Backup Collection

Slug: `stg-remove-team-members`
Central work: `Arzov/arz-org#240`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | approved |

## 1. Intent — WHAT/WHY

### Problem

`team_members` duplicates the authoritative membership embedded in `Team.members` and `User.teams`. The API only writes this MongoDB relational-backup collection; analytics copies it to `raw_team_members` without a consumer.

### Decision Filter

Entertain: no · Connect: yes · Transcend: yes

### Requirements

- R1: Remove the API write-only `team_members` model, port, Mongo adapter, wiring, callers, and obsolete test fixture.
- R2: Preserve authoritative team membership, user membership, and user-device synchronization behavior.
- R3: Stop `team_members` ingestion and remove `raw_team_members` Terraform configuration without changing any other raw collection.
- R4: Retire Terraform ownership before manual deletion of the existing BigQuery table.

### Done When

- [ ] AC1: No API production or test reference remains to `TeamMemberWriteRepository`, `TeamMemberRepositoryMongo`, or `team_members`.
- [ ] AC2: Existing membership flows retain their authoritative writes and tests pass.
- [ ] AC3: Workflow configuration contains 16 allowed collections and no `team_members` or `raw_team_members` entry.
- [ ] AC4: Terraform format and validation succeed for affected stacks, or a truthful blocker is recorded.
- [ ] AC5: A human-authorized operator verifies ingestion is stopped, removes Terraform state ownership, manually deletes only the intended cloud objects, and records provider receipts.

### Not Included

- Rewriting authoritative membership storage or public API behavior.
- Terraform apply/destroy, Terraform state mutation, MongoDB deletion, BigQuery deletion, deployment, or release.
- Changes to other raw tables, collections, analytics marts, scheduler schedules, or environment configuration.

## 2. Delivery Plan — HOW

### Approach

Remove the dead API persistence path and its compilation fixtures. Independently remove the exact collection/table from declarative BigQuery and Workflow configuration. Keep the deployed table outside Terraform state before a separately authorized manual deletion; this prevents a blocked `deletion_protection` destroy and prevents re-creation.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| API removal | `Arzov/stg-api` | `chore/stg-240-remove-team-members` → `dev` · PR #49 |
| Ingestion removal | `Arzov/stg-infra` | `chore/stg-240-remove-team-members` → `dev` · PR #22 |
| Specification and final fan-in | `Arzov/arz-org` | `stg/240-remove-team-members` → `main` · PR #241 |
| Pause ingestion, state removal, MongoDB/BigQuery deletion | DEV or PRD provider | Exact human authorization required; not authorized by this specification |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| API adapter also synchronizes user devices | Preserve explicit `UserDeviceWriteRepository` calls in each membership service. |
| `deletion_protection` blocks BigQuery destroy | Human removes only `google_bigquery_table.raw["raw_team_members"]` from state before manual table deletion. |
| Environment project, region, and target are unknown locally | Human supplies exact DEV or PRD target before provider action. |
| Shared central merge target | Merge child PRs before serialized central gitlink fan-in and final PR. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1, AC2 | Static search plus focused and full API tests | `Arzov/stg-api` | V2 |
| E2 | AC3, AC4 | Static search, `terraform fmt -check -recursive`, `terraform init -backend=false`, `terraform validate` | `Arzov/stg-infra/infra/stg-api/{bigquery,workflows}` | V2 |
| E3 | AC5 | Human-authorized provider receipts | MongoDB, BigQuery, Terraform state, Workflow/Dataflow | Human gate |

### Technology Tests

Executable applicability: yes

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | regression compilation fixture | `src/test/kotlin/com/arzov/streeling/app/team/{CreateTeamServiceTest,DropMemberServiceTest,LeaveTeamServiceTest}.kt` | Constructor/fake references fail after port removal until fixtures are updated. | Existing in-memory fakes only. |
| TT2 | regression compilation fixture | `src/test/kotlin/com/arzov/streeling/app/user/DeleteAccountServiceTest.kt` | Obsolete backup-delete fake/assertion fails after port removal until removed. | Existing in-memory fakes only. |

No new behavioral test is required: the task removes an unobserved backup write while existing membership behavior tests remain the regression contract.

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | org-worker | Planning Gate | API removal and frozen regression-fixture edits in `Arzov/stg-api` | `API implementation` |
| W2 | org-worker | Planning Gate | Declarative BigQuery/Workflow removal in `Arzov/stg-infra` | `Infrastructure implementation` |
| W3 | CEO + human | W2 merged and deployed | Provider stop/state/delete receipt | `External deletion` |
| W4 | CEO | W1, W2 | Serialized child fan-in, central gitlink/spec commit, final evidence | `Central fan-in` |

## Planning Decision

Planning Gate passed on 2026-10-01. Assumptions: `team_members` has no consumer; target environment and provider object locations require human confirmation before any external mutation. W1 and W2 are path-disjoint and may execute concurrently. W3 is blocked on exact human authorization.
