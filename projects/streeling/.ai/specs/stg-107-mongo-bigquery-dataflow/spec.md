# Specification — MongoDB to BigQuery Analytics Pipeline

Slug: `stg-107-mongo-bigquery-dataflow`
Central work: `Arzov/arz-org#107`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CTO | in-progress |
| §3 Evidence | CTO | in-progress — test contract committed; Red not executed |
| §4 Work Packages | CTO | in-progress |

## 1. Intent — WHAT/WHY

### Problem

Streeling needs repeatable analytics from operational MongoDB without changing MongoDB authority, exposing restricted source data to marts, or depending on full daily document reloads.

### Decision Filter

Entertain: no · Connect: yes · Transcend: yes

### Requirements

- R1: Run one initial full backfill, then one daily incremental cycle at `03:00 UTC`.
- R2: Use a per-collection timestamp-plus-`_id` cursor: `(updatedAt, _id)` except append-only `refresh_tokens`, which uses `(createdAt, _id)`; reread a 24-hour overlap and idempotently `MERGE` by `source_id` into BigQuery.
- R3: Ingest every statically observed physical Mongo collection and every BSON field into its restricted `stg_api.raw_*` JSON-envelope table.
- R4: Run daily tombstone reconciliation, keep MongoDB read-only for the pipeline, and retain analytical history.
- R5: Transform raw data into approved daily UTC series for users, teams, pending match requests, pending offers, played matches, active matches, and matches with any added substitute.
- R6: Define active matches as non-tombstoned `raw_matches` with `payload.status = "ACCEPTED"` at snapshot time.
- R7: Define matches with substitutes as distinct non-tombstoned `raw_substitutes.payload.matchId`, independent of substitute status.
- R8: Keep Terraform components directly under `infra/stg-api/{dataflow,scheduler,workflows}` with separate state; do not add an analytics parent.
- R9: Extend the existing manual global CD so normal CD still deploys every component; preserve `environment`, immutable `stg_api_image_digest`, and temporary `mongo_state_migration` behavior.
- R10: Exclude campaign, UTM, event, dashboard, datastore migration, dual-write, and direct Mongo mutation scope.

### Done When

- [ ] AC1: The 17 statically observed physical collections map exactly to the 17 existing `stg_api.raw_*` tables; no inferred `team_state` or user-progression collection exists.
- [ ] AC2: Full backfill and daily incremental selection, overlap, tuple ordering, idempotent merge, watermark commit, retry, and replay behavior pass executable tests.
- [ ] AC3: Daily reconciliation detects source IDs missing from MongoDB, emits idempotent tombstones, and retains historical analytical snapshots without mutating MongoDB.
- [ ] AC4: Schema drift preserves every BSON field in raw JSON, quarantines records that cannot be encoded, blocks watermark advancement on incomplete collection runs, and does not silently drop fields.
- [ ] AC5: Mart SQL produces the approved daily UTC user, team, pending-request, pending-offer, played-match, active-match, and substitute-match series from non-tombstoned raw records.
- [ ] AC6: Dataflow, Workflows, and Scheduler identities and IAM are least privilege; no credential or concrete principal value is committed or invented.
- [ ] AC7: Scheduler invokes the workflow at `0 3 * * *` in `UTC`; the workflow sequences ingestion, reconciliation, mart transformation, and atomic control updates with observable failure state.
- [ ] AC8: Terraform paths, state prefixes, cross-stack variables/outputs, and CD jobs preserve the current `stg-infra` conventions and global deployment contract.
- [ ] AC9: Fresh human V3 validation and separately authorized controlled-run evidence cover the implementation; no mocked test claims provider, network, MongoDB, BigQuery, Dataflow, Workflow, or Scheduler integration.

### Not Included

- Campaign, UTM, event collection, attribution, or dashboard work.
- MongoDB writes, schema migration, replacement, deletion, dual-write, or operational cutover.
- A physical or inferred `team_state` or user-progression collection.
- Automatic triggers other than the approved daily Scheduler job.
- Terraform apply, global-CD dispatch, cloud/data access, backfill, or incremental execution without separate exact human authorization.
- Reconciliation alert thresholds, budget alerts, or automatic retention expiry.

## 2. Delivery Plan — HOW

### Investigated Baseline

| Source | Finding |
|---|---|
| #109 | Approved raw/control/mart boundary · `03:00 UTC` · `(updatedAt, _id)` · 24-hour overlap · tombstones · retained history · direct component paths. |
| #108 | Closed foundation · dataset `stg_api` · 17 raw tables · 3 control tables · 6 mart tables · Google-managed encryption · no #108 named data-access member. |
| `stg-infra` | One manual `.github/workflows/cd.main.yml` deploys six normal components; `mongo_state_migration=true` remains migration-only for future PRD. |
| Legacy Terraform | Useful orchestration outline only; timestamp-only watermark, project-wide editor IAM, shared responsibility, latest template reference, and single-state design are rejected. |
| `stg-api` | Repository literals and document schemas identify 17 collections; `TEAM_STATE_COLLECTION = "teams"` and `USER_PROGRESSION_COLLECTION = "users"`. |

### Exact Source Inventory and Timestamp Eligibility

This is a static code/schema inventory, not a live database enumeration. Implementation preflight compares this allowlist to a separately authorized Mongo `listCollections` result and stops on any missing or extra physical collection; it never auto-creates a raw table or infers a collection.

| Mongo collection → raw table | Observed document source | Cursor eligibility |
|---|---|---|
| `users` → `raw_users` | `UserDocument` | `updatedAt` present |
| `teams` → `raw_teams` | `TeamDocument` | `updatedAt` present |
| `matches` → `raw_matches` | `MatchDocument` | `updatedAt` present |
| `substitutes` → `raw_substitutes` | `SubstituteDocument` | `updatedAt` present |
| `match_votes` → `raw_match_votes` | `MatchFeedbackSubmissionDocument` | `updatedAt` present |
| `offers` → `raw_offers` | `OfferDocument` | `updatedAt` present |
| `team_messages` → `raw_team_messages` | `TeamMsgDocument` | `updatedAt` present |
| `team_message_replies` → `raw_team_message_replies` | `TeamMsgReplyDocument` | `updatedAt` present |
| `team_message_reactions` → `raw_team_message_reactions` | `TeamMsgReactionDocument` | `updatedAt` present |
| `match_messages` → `raw_match_messages` | `MatchMsgDocument` | `updatedAt` present |
| `match_message_replies` → `raw_match_message_replies` | `MatchMsgReplyDocument` | `updatedAt` present |
| `match_message_reactions` → `raw_match_message_reactions` | `MatchMsgReactionDocument` | `updatedAt` present |
| `refresh_tokens` → `raw_refresh_tokens` | `RefreshTokenDocument` | `(createdAt, _id)` approved append-only exception |
| `user_devices` → `raw_user_devices` | `UserDeviceDocument` | `updatedAt` present |
| `temp_users` → `raw_temp_users` | `TempUserDocument` | `updatedAt` present |
| `deleted_users` → `raw_deleted_users` | `UserDocument` archive | `updatedAt` present |
| `team_members` → `raw_team_members` | `TeamMemberDocument` | `updatedAt` present |

`refresh_tokens` is statically observed as append-only: documents have `createdAt` and no `updatedAt`; deletion is handled by daily reconciliation. Its committed cursor is therefore `(createdAt, _id)`. Every other collection uses `(updatedAt, _id)`; no `stg-api` schema change is required by #107.

### Raw Ingestion Architecture

```text
Cloud Scheduler 03:00 UTC
  → Workflows execution(mode = incremental)
  → for each exact collection in deterministic order
      → launch pinned custom Dataflow Flex Template
      → Mongo read with read-only credential
      → stage normalized envelope / quarantine
      → BigQuery MERGE into stg_api.raw_{collection}
      → full source-ID reconciliation / tombstone MERGE
      → commit run + tuple watermark only after collection success
  → run mart BigQuery SQL
  → mark orchestration success

Manual authorized execution(mode = full|replay)
  → same workflow and merge path; no separate write algorithm
```

| Concern | Contract |
|---|---|
| Template | Repository-owned, version-pinned custom Apache Beam Flex Template; never use a provider `latest` template. |
| Source read | MongoDB secondary-preferred read where supported · exact database and collection allowlist · no write privilege. |
| Connectivity | Follow the legacy direct Atlas→Dataflow connector pattern, adapted to current Atlas/GCP networking and least privilege; no proxy, API application change, or Mongo write path. |
| Secret | Mongo URI stays in Secret Manager; Terraform accepts only its secret identifier and grants the worker access to that exact secret. |
| Envelope | `source_id = canonical string(_id)` · `source_updated_at = updatedAt` · `ingested_at` · `run_id` · `is_tombstone=false` · lossless Extended JSON `payload`. |
| Merge | Stage by `run_id`; deduplicate each `source_id` to maximum `(source_updated_at, source_id)`; `MERGE` target by `source_id`; update only when incoming tuple is not older. |
| Watermark | One row per collection; maximum successfully merged `(updatedAt, _id)`; advance only after merge, reconciliation, counts, and run record complete. |
| Restriction | Raw payload includes sensitive source fields; only pipeline identities receive raw/control access. Marts never expose payload or direct identifiers. |

### Backfill, Incremental, Delete, Replay, and Drift Semantics

| Mode / event | Required behavior |
|---|---|
| Full | Read all documents ordered by `(updatedAt, _id)` · stage and merge in bounded batches · reconcile all source IDs · write initial watermark only after complete success. |
| Incremental | Let cursor field `T` be `updatedAt`, except `T=createdAt` for append-only `refresh_tokens`; with committed `(Wts, Wid)`, read from `Wts - 24h`, order `(T ASC, _id ASC)`, and safely re-merge overlap records. |
| Concurrent writes | Upper bound captured at run start; query through that bound · next run overlap recovers writes racing the boundary · tuple ordering resolves equal timestamps. |
| Retry | Same `run_id` may retry failed stages; merge and tombstone keys are idempotent · failed runs never advance watermark. |
| Replay | Operator supplies collection plus UTC lower/upper bounds and a new `run_id`; same merge path; watermark advances only if replay is contiguous and newer, otherwise remains unchanged. |
| Delete | Daily full source-ID scan anti-joins current non-tombstoned raw IDs; missing IDs merge `is_tombstone=true`, append `control_tombstones`, and never erase payload/control/mart history. Reappearance clears current raw tombstone through normal merge. |
| Count reconciliation | Record source selected, staged, merged, quarantined, current source-ID, target-active-ID, and tombstone counts; any unexplained mismatch fails the collection. No alert threshold is invented. |
| Additive drift | Lossless payload accepts new fields automatically; observed field-path/type profile is recorded for review; marts remain explicit and unchanged. |
| Incompatible drift | BSON/Extended-JSON encoding failure, missing `_id`, missing/invalid `updatedAt`, or mart-required type conflict writes a sanitized quarantine record and fails the collection; no watermark advancement. |
| Extra collection | Inventory mismatch fails closed and requires a planned raw-table/allowlist change; no inferred ingestion. |

Quarantine storage is a restricted, run-scoped GCS prefix with sanitized metadata and encrypted source payload; retention and access follow the same restricted pipeline boundary. It is not a new BigQuery collection table and is never a mart source.

### Mart SQL and KPI Logic

All mart writes use BigQuery `MERGE` keyed by `snapshot_date`; rerunning a date replaces that date's derived metrics without deleting earlier dates. `snapshot_date` is the UTC date of the completed source snapshot and `calculated_at` is the transformation timestamp.

| Destination | `metrics` JSON contract for `snapshot_date = D` |
|---|---|
| `mart_daily_user_evolution` | `created_users`: non-tombstoned users with UTC `DATE(createdAt)=D` · `total_users`: non-tombstoned users created through D. |
| `mart_daily_team_evolution` | `created_teams`: non-tombstoned teams with UTC `DATE(createdAt)=D` · `total_teams`: non-tombstoned teams created through D. |
| `mart_daily_match_evolution` | `created_matches`: UTC `DATE(createdAt)=D` · `scheduled_matches`: UTC `DATE(schedule)=D` · `pending_match_requests`: current non-tombstoned matches where `status="PENDING"`. |
| `mart_daily_match_snapshot` | `active_matches`: current matches where `status="ACCEPTED"` · `played_matches`: current matches where `status="ACCEPTED"` and (`schedule <= snapshot_at - 1 hour` or `expireAt <= snapshot_at`) · `pending_offers`: current offers where `status="PENDING"` · `matches_with_substitutes`: distinct current substitute `matchId`. |
| `mart_match_substitute` | Derived match-level projection for every distinct current substitute `matchId`; no user ID, raw payload, or direct identifier exposed beyond a pipeline-only stable pseudonymous match key. |
| `mart_daily_feedback_evolution` | Existing foundation retained; feedback submissions grouped by UTC `createdAt`; no new requested KPI changes. |

`played_matches` follows the current API's closed-match rule in `closedMatchFilter`: accepted and either `schedule + 1 hour <= snapshot_at` or `expireAt <= snapshot_at`. Active and played are therefore not mutually exclusive; active is the approved status snapshot, while played applies the observed closure condition.

### Service Identity and IAM

| Identity | Least-privilege contract |
|---|---|
| Dataflow worker | Specific Mongo URI secret accessor · dedicated temp/staging/quarantine bucket object access · Dataflow worker · table-scoped raw/control read-write and mart write · no project-wide BigQuery data editor. |
| Workflow | Launch/inspect Dataflow jobs · create BigQuery jobs · act as the exact worker service account · update only required control/run resources · logging writer. |
| Scheduler | Invoke only the exact Workflow; no Mongo, Dataflow worker, storage, secret, or BigQuery data access. |
| Terraform CD | Existing environment-scoped GCP deployment credential provisions resources; its value and concrete member are never output or committed. |
| Mongo | Read-only database user through the approved direct Atlas→Dataflow connectivity pattern; URI held in Secret Manager and represented in Terraform only by an environment-specific secret ID variable; no Atlas admin or write role. |

Implementation must verify whether the Google provider supports the required table-scoped bindings without replacing #108 tables. Any provider behavior that would authorize dataset-wide raw access or replace a protected table returns to Planning.

### Terraform Paths, State, and Cross-Stack Inputs

| Component | Path · backend prefix | Owns |
|---|---|---|
| Dataflow | `infra/stg-api/dataflow/**` · `stg-api/dataflow` | APIs · worker identity · dedicated bucket · Flex Template/job resources · secret/table IAM · variables/outputs. |
| Workflows | `infra/stg-api/workflows/**` · `stg-api/workflows` | Workflow definition · orchestration identity/IAM · schedule target outputs. |
| Scheduler | `infra/stg-api/scheduler/**` · `stg-api/scheduler` | Scheduler API/job · invoker identity/IAM · `0 3 * * *` and `UTC`. |

- Cross-stack values use explicit environment configuration and Terraform outputs copied into approved GitHub environment variables; no `terraform_remote_state` or shared state.
- Required values remain variables: project ID, region/location, dataset/table IDs, template image/spec URI, Mongo database, Mongo URI secret ID, workflow name/URI, service-account IDs, bucket name, worker limits, and collection configuration.
- No concrete secret, URI, project, service-account email, member, or credential value is invented in code or this plan.
- #108 `infra/stg-api/bigquery` remains the table owner. #107 may add compatible table IAM resources in `dataflow`; it does not move or duplicate #108 tables.

### CD Integration

1. Add one local deploy action for each component at `.github/actions/cd/stg-api/deploy-{dataflow,workflows,scheduler}/action.yml`.
2. Add normal global-CD jobs gated by `inputs.mongo_state_migration == false`.
3. Deploy Dataflow after BigQuery; deploy Workflows after Dataflow and BigQuery; deploy Scheduler after Workflows.
4. Preserve existing MongoDB, storage, BigQuery, server, Maps, and Play Store jobs and server dependencies.
5. Preserve migration-only behavior when `mongo_state_migration == true`; do not remove it while future PRD migration remains pending.
6. Require saved-plan apply in each new Terraform action and summarize only non-sensitive outputs.
7. Update `stg-infra/README.md` component, validation, DAG, configuration-name, and manual-dispatch documentation without changing the manual-only trigger.

The same Workflow is the sole orchestration entrypoint: an authorized operator invokes it manually for DEV testing with an explicit mode and bounds, while Cloud Scheduler invokes incremental mode daily at `0 3 * * *` in `UTC`. Any manual PRD Workflow execution requires separate exact human authorization naming the environment, mode, and bounds.

### Legacy Reference Disposition

| Legacy pattern | Decision |
|---|---|
| APIs for Dataflow, BigQuery, Workflows, Scheduler | Reuse only the required API-enablement intent in the owning stacks. |
| `latest/flex/MongoDB_to_BigQuery` | Reject; pin repository-owned Flex Template artifact/version. |
| Timestamp-only `_migration_watermarks` | Reject; #108 tuple control table is authoritative. |
| Project-wide `roles/bigquery.dataEditor` | Reject; table-scoped raw/control/mart bindings. |
| Workflow identity also used as Dataflow worker | Reject; separate workflow and worker identities. |
| One Terraform module/state | Reject; three direct component stacks and prefixes. |
| Scheduler `0 3 * * *`, `UTC` | Adopt; matches approved contract. |
| Manual `mode=full` workflow invocation | Adopt through the same workflow with separately authorized execution. |

### Dependencies, Risks, and Decisions

| Dependency / risk | Mitigation or decision |
|---|---|
| #109/#108 | Closed/done and frozen inputs; current 17-table foundation is reused. |
| `refresh_tokens` lacks `updatedAt` | Approved append-only `(createdAt, _id)` cursor exception; daily reconciliation detects deletions. |
| Mongo connectivity | Approved direct Atlas→Dataflow legacy pattern adapted to current least privilege/current infrastructure; provider configuration remains environment supplied. |
| Full daily ID scan | Required for exact deletes; stream IDs only, bound workers, record duration/counts, and fail without watermark movement. |
| Sensitive raw payload | Restricted identities only · no log payload · sanitized quarantine metadata · no dashboard/human raw binding. |
| BigQuery table IAM provider behavior | Validate statically and through separately authorized human plan before apply; stop on replacement or widened access. |
| Global CD blast radius | Existing contract intentionally deploys all normal components; exact dispatch remains a human gate. |
| Raw current-state merge vs history | Raw keeps current payload/tombstone; control tombstones plus append-only daily marts retain analytical history. |
| Mutable source during reconciliation | Capture run boundary; use consistent read concern where available; overlap and next reconciliation repair races; record limits as provider risk. |
| `_id` mixed types | Canonical Extended JSON string for key; preserve original BSON type/value in payload; tuple comparator must define a deterministic canonical order and test mixed IDs. |

### Human Execution Gates

| Gate | Required authorization |
|---|---|
| DEV infrastructure/data execution | Exact branch, environment, immutable image digest, migration mode, Workflow mode, and run bounds. |
| PRD infrastructure/data execution | Separate exact authorization naming PRD, branch, immutable image digest, migration mode, Workflow mode, and run bounds. |

No KPI, collection, cursor, connectivity, secret, invocation, schedule, path, CD, retention, or transformation decision remains open in Planning. Environment values and provider executions are gated inputs, not open architecture decisions.

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Validation |
|---|---|---|---|
| E1 | AC1, AC4 | Static allowlist/schema review plus separately authorized `listCollections` and field-profile receipt | V3 |
| E2 | AC2 | CTO-authored unit/acceptance tests for tuple selection, overlap, merge, watermark, retry, and replay with in-memory fakes | V3 |
| E3 | AC3 | Tombstone/reappearance/history tests plus controlled source/target reconciliation receipt | V3 |
| E4 | AC5 | BigQuery SQL fixture tests for all approved UTC KPI formulas and idempotent date merge | V3 |
| E5 | AC6 | IAM Terraform assertions/static review plus human plan showing exact non-replacing bindings | V3 |
| E6 | AC7 | Workflow/Scheduler orchestration tests with mocked Google APIs plus human provider schedule/execution receipt | V3 |
| E7 | AC8 | Terraform/CD static review and fresh human README validation for each affected stack | V3 |
| E8 | AC9 | Authorized DEV full run, repeated replay, incremental overlap, deletion/reappearance, drift-failure, and mart receipts; PRD remains separately gated | V3 |

### CTO-Owned Executable Tests — Write Before Production

External MongoDB, BigQuery, GCS, Secret Manager, Dataflow, Workflows, Scheduler, IAM, clocks, and networks use mocks or in-memory fakes. Production packages freeze these paths; a test-contract defect returns to CTO replanning.

| Test path | Type | Required Red behavior · fake boundary |
|---|---|---|
| `infra/stg-api/dataflow/src/test/java/com/arzov/streeling/analytics/CursorSelectionTest.java` | Acceptance | Tuple ordering, equal timestamps, 24-hour lower bound, run upper bound, mixed `_id`, missing/invalid timestamps, and `refresh_tokens` `(createdAt, _id)` exception · fake Mongo documents/clock. |
| `infra/stg-api/dataflow/src/test/java/com/arzov/streeling/analytics/RawMergeTest.java` | Acceptance | Duplicate overlap and replay yield one current row; older record cannot overwrite newer; reappearance clears tombstone · in-memory BigQuery port. |
| `infra/stg-api/dataflow/src/test/java/com/arzov/streeling/analytics/ReconciliationTest.java` | Acceptance | Missing ID creates one tombstone; repeat is idempotent; unexplained count/quarantine blocks watermark · fake Mongo/BigQuery. |
| `infra/stg-api/dataflow/src/test/java/com/arzov/streeling/analytics/SchemaDriftTest.java` | Regression | Additive nested BSON survives Extended JSON; unsupported/missing key/timestamp quarantines and fails · no live database/storage. |
| `infra/stg-api/dataflow/src/test/java/com/arzov/streeling/analytics/MartSqlTest.java` | Acceptance | UTC fixtures prove users, teams, pending requests/offers, played, active, and substitute metrics plus rerun stability · local SQL test harness/fake tables. |
| `infra/stg-api/workflows/tests/orchestration.tftest.hcl` | Acceptance | Full/incremental/replay order, fail-stop, no premature watermark, mart-after-reconciliation · mocked provider/config inputs. |
| `infra/stg-api/scheduler/tests/schedule.tftest.hcl` | Regression | Exactly `0 3 * * *`, `UTC`, workflow-only invocation, migration mode untouched · mocked provider/config inputs. |

### Required Human / Provider Evidence

1. For each affected Terraform stack: README-owned `terraform fmt -check -recursive`, `terraform init`, and `terraform validate` output.
2. Saved human `terraform plan` for `dataflow`, `workflows`, and `scheduler`: no protected-table replacement, no project-wide data editor, no secret value, expected state prefix.
3. Controlled DEV full run: exact collection counts, zero unexplained quarantine, raw merge counts, tombstones, committed watermarks, mart date/counts.
4. Repeat the same full/replay bounds: unchanged current raw cardinality and mart result.
5. Incremental fixtures/controlled records around equal timestamps and the 24-hour overlap: no loss or duplicate current rows.
6. Authorized deletion and reappearance scenario: one tombstone, retained previous daily mart, later active raw restoration.
7. Scheduler and Workflow provider receipt: `03:00 UTC`, exact identity, ordered jobs, failure visibility.
8. Global CD receipt: all normal components deploy when migration is false; migration-only behavior remains when true.

Terraform plan/apply, global CD, Mongo/BigQuery/Dataflow execution, and data inspection are not validation commands an agent may run under this Planning envelope.

## 4. Work Packages — STEPS

### DAG

```text
W107-0 tests
  → W107-B Dataflow ingestion/template
       → W107-C Dataflow Terraform/IAM
            → W107-D Workflows
                 → W107-E Scheduler
                      → W107-F CD + README
                           → W107-G human validation/provider execution
                                → W107-H CTO fan-in/human review
```

| ID | Executor | Depends on | Deliverable or exact paths |
|---|---|---|---|
| W107-0 | CTO | approved Planning/work start | Create all CTO-owned test paths listed in §3 before production. |
| W107-B | Developer | W107-0 Red | `infra/stg-api/dataflow/src/**`, template metadata/build config, SQL assets; frozen dataflow tests. |
| W107-C | CTO | W107-B Green | `infra/stg-api/dataflow/{main,variables,outputs}.tf`; IAM, APIs, bucket, pinned template bindings. |
| W107-D | CTO | W107-C | `infra/stg-api/workflows/{main,variables,outputs}.tf`, workflow template, frozen orchestration tests. |
| W107-E | CTO | W107-D | `infra/stg-api/scheduler/{main,variables,outputs}.tf`, frozen schedule tests. |
| W107-F | CTO | W107-C, W107-D, W107-E | Three local deploy actions · `.github/workflows/cd.main.yml` · `README.md`. |
| W107-G | Human/operator | W107-F | Fresh Terraform validation/plans and separately authorized DEV provider/data receipts. |
| W107-H | CTO | W107-G | Diff, test, IAM, provider, KPI, no-mutation reconciliation; recommendation to human approver. |

### Implementation Envelopes

#### W107-B — Dataflow Production

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-B · implement custom raw ingestion, reconciliation, replay, drift, and mart transformation |
| Allowed writes | `infra/stg-api/dataflow/src/**` · pinned template/build metadata · SQL assets · frozen §3 test paths excluded from writes |
| Forbidden writes | Terraform stacks · workflows/CD · #108 tables · frozen tests · credentials/state · provider/data execution · GitHub/lifecycle mutation |
| Dependencies | W107-0 Red |
| Frozen contracts | Exact 17 collections · `(updatedAt, _id)` with append-only `refresh_tokens` `(createdAt, _id)` exception · full then daily cursor · 24-hour overlap · idempotent merge · tombstones/history · KPI SQL · mocked external seams |
| Acceptance criteria | All frozen tests Green · deterministic/replay-safe · no payload logging · no dead code/duplication · pinned dependencies/artifacts |
| Validation level | V3 · full local unit/build/lint/coverage command defined in updated README; provider integration separate |
| Expected evidence | Paths/diff · Red/Green commands/output · coverage · artifact digest/version · residual integration risks |
| Exact mutation boundary | Listed local source/assets only; no cloud, Mongo, BigQuery, Terraform, GitHub, branch, commit, or credential mutation without separate authorization |

#### W107-C/D/E/F — Infrastructure and CD

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-C/D/E/F · provision three component stacks and integrate them into current global CD |
| Allowed writes | `infra/stg-api/{dataflow,workflows,scheduler}/**` · `.github/actions/cd/stg-api/deploy-{dataflow,workflows,scheduler}/action.yml` · `.github/workflows/cd.main.yml` · `README.md` |
| Forbidden writes | Existing component Terraform except explicit table IAM input compatibility after replanning · state/.terraform/.tfvars · credentials · frozen tests · provider/data execution · GitHub/lifecycle mutation |
| Dependencies | W107-B Green · predecessor order C → D → E → F |
| Frozen contracts | Separate prefixes · explicit variables/outputs · least privilege · manual global CD · all normal components · temporary migration-only mode preserved |
| Acceptance criteria | Static DAG/IAM/state review passes · saved-plan actions · no secrets/principal literals · README exact validation/config contract |
| Validation level | V3 · frozen mocked tests plus fresh human Terraform validation/plan for all three stacks; provider receipts separate |
| Expected evidence | Exact paths/diff · test/static results · human Terraform outputs · plan/IAM summary · skipped provider actions/blockers |
| Exact mutation boundary | Listed local files only; Terraform, cloud, data, CD dispatch, GitHub, branch, commit, and credentials require separate exact authorization |

#### W107-G — Controlled Provider Evidence

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra`, selected GitHub environment, approved DEV providers |
| Task IDs and objective | #107 W107-G · obtain V3 infrastructure and controlled data-pipeline evidence |
| Allowed writes | Provider resources and data effects named by the exact human execution approval; Issue evidence receipt only if separately authorized |
| Forbidden writes | PRD unless explicitly named · Mongo writes · credential exposure · unrelated resources/data · source-code changes · lifecycle closure |
| Dependencies | W107-F accepted static/test fan-in · human network/secret/config decisions · exact dispatch/run authorization |
| Frozen contracts | Exact branch/environment/image digest/migration mode · Mongo read-only · approved run mode/bounds · sanitized receipts |
| Acceptance criteria | §3 human/provider evidence complete · no unexplained mismatch/quarantine · rollback/retry evidence recorded |
| Validation level | V3 · real provider evidence; mocked tests do not substitute |
| Expected evidence | Dispatch URL/run IDs · sanitized plans/results/counts/watermarks/tombstones/marts · provider denials/blockers |
| Exact mutation boundary | Only the exact separately human-authorized Terraform/CD/data operations; no inferred follow-up, cleanup, PRD, closure, or credential readout |

### Planning Mutation Statement

Planning created only this specification. Human-authorized work start later created the central and child routes, draft PRs, lifecycle synchronization, and the frozen test-contract commit. No production implementation, Terraform command, CD dispatch, cloud/data access, MongoDB/BigQuery/Dataflow operation, or credential access was performed.

### Work-Start Evidence — 2026-08-12

| Artifact | Receipt |
|---|---|
| Central route | `stg/107-mongo-bigquery-dataflow` from `main` to `main`; draft final PR; `work:final`; closing reference `Closes #107`. |
| Child route | `feat/stg-107-mongo-bigquery-dataflow` from `dev` to `dev`; draft intermediate PR `Arzov/stg-infra#9`; non-closing `Arzov/arz-org#107`. |
| Test contract | Child commits `bf47830` and `5e531ba` after kickoff `56591c7`; five `.tftest.hcl` files under the frozen Dataflow, Workflows, and Scheduler test paths. |
| Static validation | `git diff --cached --check` passed; secret-pattern static search returned no matches. |
| Executable validation | Terraform tests not run because `stg-infra/README.md` reserves every Terraform command for humans. `V3 unverified`. |
| External boundary | Terraform/CD/cloud/data/credential execution `NOT PERFORMED`. |

Human Red commands after production files exist, before implementation proceeds to Green:

```bash
cd infra/stg-api/dataflow && terraform test
cd ../workflows && terraform test
cd ../scheduler && terraform test
```

Expected Red: unresolved planned variables, locals, resources, and outputs referenced by the frozen tests. The human returns complete command output; agents do not run these commands under the repository README restriction.
