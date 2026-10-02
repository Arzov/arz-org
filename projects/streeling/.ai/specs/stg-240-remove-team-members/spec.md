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
- R5: Drop the retired MongoDB collection through a tested idempotent startup migration.

### Done When

- [ ] AC1: No API write path remains to `TeamMemberWriteRepository`, `TeamMemberRepositoryMongo`, or `team_members`; only the retirement migration may name the collection.
- [ ] AC2: Existing membership flows retain their authoritative writes and tests pass.
- [ ] AC3: Workflow configuration contains 16 allowed collections and no `team_members` or `raw_team_members` entry.
- [ ] AC4: Terraform format and validation succeed for affected stacks, or a truthful blocker is recorded.
- [ ] AC5: The startup migration deletes `team_members` when present and is a no-op when absent.
- [ ] AC6: A human-authorized operator verifies ingestion is stopped, removes Terraform state ownership, manually deletes only `raw_team_members`, and records provider receipts.

### Not Included

- Rewriting authoritative membership storage or public API behavior.
- Terraform apply/destroy, Terraform state mutation, BigQuery deletion, deployment, or release.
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
| Startup migration deployment | DEV and PRD provider | Authorized by `fjbarrientosg` on 2026-10-02; deployment waits for completed-code closure and release receipts |
| Pause ingestion, state removal, BigQuery deletion | DEV or PRD provider | Exact human authorization required; no BigQuery authorization was granted |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| API adapter also synchronizes user devices | Preserve explicit `UserDeviceWriteRepository` calls in each membership service. |
| `deletion_protection` blocks BigQuery destroy | Human removes only `google_bigquery_table.raw["raw_team_members"]` from state before manual table deletion. |
| Startup migration is destructive | Run only from the approved release in DEV and PRD; its absent-collection path is a no-op. |
| Environment project, region, and target are unknown locally | Human supplies exact DEV or PRD target before provider action. |
| Shared central merge target | Merge child PRs before serialized central gitlink fan-in and final PR. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1, AC2, AC5 | Static search, migration unit test, focused and full API tests | `Arzov/stg-api` | V2 |
| E2 | AC3, AC4 | Static search, `terraform fmt -check -recursive`, `terraform init -backend=false`, `terraform validate` | `Arzov/stg-infra/infra/stg-api/{bigquery,workflows}` | V2 |
| E3 | AC6 | Human-authorized provider receipts | BigQuery, Terraform state, Workflow/Dataflow | Human gate |

### Technology Tests

Executable applicability: yes

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | regression compilation fixture | `src/test/kotlin/com/arzov/streeling/app/team/{CreateTeamServiceTest,DropMemberServiceTest,LeaveTeamServiceTest}.kt` | Constructor/fake references fail after port removal until fixtures are updated. | Existing in-memory fakes only. |
| TT2 | regression compilation fixture | `src/test/kotlin/com/arzov/streeling/app/user/DeleteAccountServiceTest.kt` | Obsolete backup-delete fake/assertion fails after port removal until removed. | Existing in-memory fakes only. |
| TT3 | migration | `src/test/kotlin/com/arzov/streeling/infra/team/mongo/TeamMembersRetirementMigrationMongoTest.kt` | The new helper is unresolved until production implementation exists. | Closure fake; no live MongoDB. |

No new behavioral test is required: the task removes an unobserved backup write while existing membership behavior tests remain the regression contract.

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO | Planning Gate | API removal, frozen regression-fixture edits, and startup retirement migration in `Arzov/stg-api` | `API implementation` |
| W2 | org-worker | Planning Gate | Declarative BigQuery/Workflow removal in `Arzov/stg-infra` | `Infrastructure implementation` |
| W3 | CEO + human | W2 merged and deployed | Provider stop/state/delete receipt | `External deletion` |
| W4 | CEO | W1, W2 | Serialized child fan-in, central gitlink/spec commit, final evidence | `Central fan-in` |

## Planning Decision

Planning Gate amended on 2026-10-02. `fjbarrientosg` authorized the policy change and idempotent `team_members` deletion migration in DEV and PRD. Deployment remains blocked on completed-code closure and release receipts. BigQuery state/table mutation remains a separate human action.
