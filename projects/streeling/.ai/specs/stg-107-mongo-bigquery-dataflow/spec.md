# Specification — MongoDB to BigQuery Analytics Pipeline

Slug: `stg-107-mongo-bigquery-dataflow`
Central work: `Arzov/arz-org#107`

> **Supersession (2026-08-14).** The initial human-approved contract (sequential claim/fail/validate/apply/reinsert Smart Merge with provider-metric completeness gate) is superseded by the **parallel minimal-snapshot** design recorded in this section. The current production code in `Arzov/stg-infra` matches the new design and the W107-CLEANUP commit closed the four residual gaps (deleted the four obsolete SQL files, removed `control_ingestion_runs` from the `bigquery` schema, and added the `counts JSON NULLABLE` column to `control_snapshot_runs`). The W107-W/W107-WC narrative is preserved as the prior human-approved record and is not authoritative for any current implementation.

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CTO | human-approved (initial) → human-approved supersession (parallel minimal snapshot) → W107-CLEANUP closed |
| §3 Evidence | CTO | human-approved (initial) → V1 static fan-in accepted with residual gaps → W107-CLEANUP V1 static fan-in accepted |
| §4 Work Packages | CTO | W107-CLEANUP V1 fan-in accepted · W107-G provider evidence pending |

## 1. Intent — WHAT/WHY

### Problem

Streeling needs a reliable daily BigQuery copy of all 17 MongoDB collections. The current incremental and reconciliation workflow is too complex, hides actionable failures, and has not completed one collection from managed-template staging into raw.

### Decision Filter

Entertain: no · Connect: yes · Transcend: yes

### Requirements

- R1: Every manual or scheduled Workflow execution runs the same parameterless daily snapshot; no `mode`, bounds, collection selector, incremental path, or replay path exists.
- R2: At `03:00 UTC`, read each of the exact 17 approved MongoDB collections in full once through one managed Dataflow job per collection.
- R3: Stage each complete collection before changing raw and preserve every connector-supported BSON field in its restricted `stg_api.raw_*` JSON envelope.
- R4: Apply one atomic BigQuery transaction per collection: insert new documents, update only changed documents, leave unchanged documents untouched, restore reappearing documents as new current rows, and physically delete raw rows absent from the complete MongoDB snapshot.
- R5: Never delete raw rows after a failed, partial, malformed, count-divergent, or unexpectedly empty extraction; retain failed staging for bounded diagnosis.
- R6: Treat the physical active rows in each `raw_*` table as the current Mongo-aligned state; deleted payloads and deletion history are intentionally not retained in raw.
- R7: Refresh approved daily UTC marts only after the exact 17-collection set succeeds for the same daily snapshot.
- R8: Preserve approved daily series for users, teams, pending match requests, pending offers, played matches, active matches, and matches with any added substitute.
- R9: Define active matches as `raw_matches.payload.status = "ACCEPTED"` at snapshot time.
- R10: Define matches with substitutes as distinct `raw_substitutes.payload.matchId`, independent of substitute status.
- R11: Keep Terraform components directly under `infra/stg-api/{dataflow,scheduler,workflows}` with separate state; do not add an analytics parent.
- R12: Extend the existing manual global CD so normal CD still deploys every component; preserve `environment`, immutable `stg_api_image_digest`, and temporary `mongo_state_migration` behavior.
- R13: Exclude campaign, UTM, event, dashboard, datastore migration, dual-write, and direct Mongo mutation scope.

### Done When

- [ ] AC1: The exact 17 MongoDB collections map to the exact 17 existing `stg_api.raw_*` tables; no inferred collection exists.
- [ ] AC2: A normal execution accepts no mode and launches exactly 17 successful full-snapshot Dataflow jobs, excluding explicit retries.
- [ ] AC3: Every collection proves source-read, sink-write, staging, distinct-ID, deleted-ID, and final raw count conservation before commit.
- [ ] AC4: A failed or partial collection changes neither raw nor successful control state and retains bounded restricted staging with an actionable safe failure stage.
- [ ] AC5: Controlled new, changed, unchanged, deleted, and reappearing-document cases prove idempotent insert/update/no-op/physical-delete/reinsert behavior.
- [ ] AC6: An unexpected empty extraction cannot erase a previously non-empty raw table.
- [ ] AC7: Marts refresh only after all 17 collections succeed and produce the approved daily UTC series without exposing raw payloads or direct restricted identifiers.
- [ ] AC8: Dataflow, Workflows, and Scheduler identities and IAM are least privilege; no credential or concrete principal value is committed or invented.
- [ ] AC9: Scheduler invokes the parameterless Workflow at `0 3 * * *` in `UTC`; duplicate invocation is safe and cannot create a second successful logical snapshot.
- [ ] AC10: Terraform paths, state prefixes, cross-stack variables/outputs, and CD jobs preserve the current `stg-infra` conventions and global deployment contract.
- [ ] AC11: Fresh human Terraform plan/apply, CD, and controlled provider-run evidence cover the implementation.

### Not Included

- Campaign, UTM, event collection, attribution, or dashboard work.
- MongoDB writes, schema migration, replacement, deletion, dual-write, or operational cutover.
- A physical or inferred `team_state` or user-progression collection.
- Automatic triggers other than the approved daily Scheduler job.
- Incremental cursors, watermarks, overlap windows, range replay, mode-specific execution, or a second reconciliation Dataflow job.
- Tombstones, retained deleted payloads, deletion audit history, or recovery of a deleted document from BigQuery.
- Terraform apply, global-CD dispatch, cloud/data access, snapshot execution, or physical cleanup without separate exact human authorization.
- Reconciliation alert thresholds, budget alerts, or automatic retention expiry.

## 2. Delivery Plan — HOW

### Investigation Findings

| Source | Finding · decision |
|---|---|
| Current Workflow | `main.params=[input]` · full/incremental/replay branches · bounds · watermarks · second reconciliation job · tombstones · old control commits; replace, do not adapt. |
| Current Scheduler | Sends `argument={"mode":"incremental"}`; replace with empty JSON request body and neutral snapshot description. |
| Current BigQuery foundation | Raw has `source_updated_at`/`is_tombstone`; control has watermarks/tombstones; remove superseded state only through reviewed Terraform and separately authorized provider plan/apply. |
| Managed template | Beta batch template · one Mongo collection per job · `userOption=NONE` yields `id`, `source_data`, `timestamp` · unfiltered when `filter` is omitted · append-only staging sink. |
| Managed metrics | `jobs.getMetrics` returns latest user/system `MetricUpdate` values and supports step/PCollection context; provider docs define no stable MongoDB source-document counter name for this template and warn metrics can be intermittently unavailable. |
| Completeness decision | A generic or missing Dataflow metric is not deletion authority. The pinned template must first prove one exact final source-element counter selector in controlled DEV; absent/multiple/non-final/non-integral counters fail before every raw mutation. |

### Exact Inventory

| Mongo collection | Raw table |
|---|---|
| `users` | `raw_users` |
| `teams` | `raw_teams` |
| `matches` | `raw_matches` |
| `substitutes` | `raw_substitutes` |
| `match_votes` | `raw_match_votes` |
| `offers` | `raw_offers` |
| `team_messages` | `raw_team_messages` |
| `team_message_replies` | `raw_team_message_replies` |
| `team_message_reactions` | `raw_team_message_reactions` |
| `match_messages` | `raw_match_messages` |
| `match_message_replies` | `raw_match_message_replies` |
| `match_message_reactions` | `raw_match_message_reactions` |
| `refresh_tokens` | `raw_refresh_tokens` |
| `user_devices` | `raw_user_devices` |
| `temp_users` | `raw_temp_users` |
| `deleted_users` | `raw_deleted_users` |
| `team_members` | `raw_team_members` |

`collection_config` contains exactly `collection` and `raw_table_id`; cursor fields are invalid. Static preflight keeps this allowlist exact. A separately authorized Mongo inventory receipt may detect drift but never expands the run.

### Snapshot Orchestration

```text
Scheduler or manual execution with no argument
  → claim UTC snapshot_date in control_snapshot_runs
  → for each exact collection in deterministic order
      → create empty restricted run-scoped staging table
      → launch one unfiltered dated MongoDB_to_BigQuery job
      → require terminal JOB_STATE_DONE
      → obtain the pinned, provider-accepted source-element counter
      → validate staging shape, JSON, IDs, counts, and counter conservation
      → execute one BigQuery transaction: smart MERGE + physical DELETE + run evidence
      → retain staging on any failure; clean successful staging only after all marts
  → require exactly 17 successful collection commits
  → refresh six approved marts for snapshot_date
  → atomically mark the logical snapshot successful
```

| Concern | Contract |
|---|---|
| Entrypoint | `main.params=[]`; no caller data read; Scheduler body is `{}`; manual invocation uses the same empty body. |
| Logical ownership | `control_snapshot_runs` keyed by `snapshot_date`; first execution claims `RUNNING`; `SUCCESS` makes duplicates no-op; concurrent claim/finish conflicts fail safely; no second `SUCCESS` row. |
| Dataflow | One sequential job per allowlisted collection · dated template · no `filter` · `userOption=NONE` · unique run-scoped staging target · explicit job ID polling. |
| Retry | Infrastructure retry may relaunch only the same failed collection and logical run; it replaces/clears that run's staging before launch and cannot add a second collection success record. |
| Staging | Exact provider columns `id STRING`, `source_data STRING`, `timestamp TIMESTAMP`; restricted · run-scoped · not a mart source. |
| Raw | Current state only: `source_id`, `ingested_at`, `run_id`, `payload`; no cursor or tombstone field. |
| Control | Run/snapshot status and conservation counts only; no watermark, deleted ID, deleted payload, or tombstone history. |
| Failure | Constant safe stage + allowlisted collection + validated run ID; never payload, SQL, URI, provider response, or metric dump. |

### Fail-Closed Completeness Evidence

1. Require exact job ID and terminal `JOB_STATE_DONE`; cancelled, drained, failed, unknown, timeout, or missing job state fails.
2. Query regional `projects.locations.jobs.getMetrics` only after terminal success.
3. Select one DEV-accepted metric by frozen `origin`, `name`, and `context`; require one cumulative integral final scalar and reject missing, duplicate, stale, negative, non-integral, or internal-only values.
4. Query staging; require `COUNT(*) = COUNT(DISTINCT id)`, non-null/non-empty IDs, valid JSON objects, non-null template timestamps, and no unexpected columns.
5. Require `source_read_count = staged_row_count = distinct_id_count`; require sink-write count too only if the pinned template exposes a separately stable final sink counter.
6. Require an empty staging result to carry an accepted source count of zero; a missing counter is never interpreted as zero.
7. Execute raw DML only after steps 1–6; any failure retains staging and records no successful collection state.

Provider documentation does not guarantee the required template-specific source counter. Safest fallback: **perform no insert, update, or delete**, retain staging, fail `stage=source_counter_unavailable`, and return to Planning for a source-verifiable extractor or independently attested source manifest. Staging cardinality, job success, throughput, BigQuery request count, and operator expectation alone never authorize physical deletes.

### Atomic Smart Merge

```text
BEGIN TRANSACTION
  derive one canonical incoming JSON payload per source_id
  INSERT source_id absent from raw
  UPDATE matched source_id only when canonical payload differs
  leave equal canonical payload, ingested_at, and run_id untouched
  DELETE raw source_id absent from verified staging
  ASSERT final raw count = staged distinct-ID count
  ASSERT inserted + updated + unchanged = staged distinct-ID count
  write one successful collection-run record with all counts
COMMIT TRANSACTION
```

| Case | Result |
|---|---|
| New | Insert current payload. |
| Changed | Update payload plus current `ingested_at`/`run_id`. |
| Unchanged | No DML update; preserve previous metadata. |
| Deleted | Physically delete only after completeness gate. |
| Reappearing | Insert as a new current row because no tombstone remains. |
| Transaction/assertion failure | BigQuery rollback; no raw or successful control change. |

Canonical comparison uses the same validated BigQuery JSON normalization on target and incoming payload; raw source strings, key order, and template timestamps do not create false changes. SQL uses one transaction per collection and never writes a deletion record.

### Mart Barrier and KPI Preservation

| Mart | Preserved UTC contract |
|---|---|
| `mart_daily_user_evolution` | Created and total users. |
| `mart_daily_team_evolution` | Created and total teams. |
| `mart_daily_match_evolution` | Created/scheduled matches and pending match requests. |
| `mart_daily_match_snapshot` | Pending offers · played matches · active `ACCEPTED` matches · matches with any substitute. |
| `mart_daily_feedback_evolution` | Feedback submissions by creation date. |
| `mart_match_substitute` | Match-level substitute projection without raw payload or direct restricted user identifier. |

Every mart query reads physical current rows without `is_tombstone` predicates. `refresh_marts` is unreachable unless the same logical run has exactly 17 distinct successful collection records. Mart writes remain idempotent by `snapshot_date`.

### Terraform, IAM, CD, and State

| Component | Contract |
|---|---|
| BigQuery | #108 stack remains table owner; local implementation removes superseded raw/control schema and adds `control_snapshot_runs`; provider plan/apply is separately gated because existing table/control-state alteration may be destructive. |
| Dataflow | Existing separate state, worker, dated template, Storage-owned bucket, dataset editor, and bounded worker settings remain; no second job or custom artifact. |
| Workflows | Replace old source/SQL interfaces; retain exact secret access, worker impersonation, Dataflow launch/inspect/metrics access, BigQuery job user/editor, and sanitized logging. |
| Scheduler | Retain separate supported region, dedicated invoker, exact Workflow URI guards, `0 3 * * *`, and `UTC`; request body becomes `{}`. |
| CD | Preserve manual-only normal nine-stack deployment and temporary `mongo_state_migration`; update only changed interfaces and documentation. |

Accepted W107-BQ interface:

```text
raw_*:
source_id STRING REQUIRED
ingested_at TIMESTAMP REQUIRED
run_id STRING REQUIRED
payload JSON REQUIRED

control_ingestion_runs:
run_id STRING REQUIRED
snapshot_date DATE REQUIRED
collection STRING REQUIRED
started_at TIMESTAMP REQUIRED
completed_at TIMESTAMP NULLABLE
status STRING REQUIRED
source_read_count INTEGER REQUIRED
sink_write_count INTEGER NULLABLE
staged_row_count INTEGER REQUIRED
distinct_id_count INTEGER REQUIRED
inserted_count INTEGER REQUIRED
updated_count INTEGER REQUIRED
unchanged_count INTEGER REQUIRED
deleted_id_count INTEGER REQUIRED
final_raw_count INTEGER REQUIRED

control_snapshot_runs:
snapshot_date DATE REQUIRED
run_id STRING REQUIRED
status STRING REQUIRED
started_at TIMESTAMP REQUIRED
completed_at TIMESTAMP NULLABLE
```

Accepted W107-S request body after base64 decoding:

```json
{}
```

No Terraform/provider/CD/data/state/Git/GitHub/lifecycle mutation is authorized by this plan. Before any future plan/apply that would drop `control_tombstones`, `control_ingestion_watermarks`, or raw columns, inspect existing data/state and obtain exact destructive-change confirmation.

### Dependencies and Risks

| Severity | Dependency / risk · mitigation |
|---|---|
| HIGH | Managed template is Beta and has no documented stable Mongo source counter · pinned-release DEV qualification; missing reliability means zero raw mutation and Planning return. |
| HIGH | Existing schema removal may drop control history or columns · human plan/data receipt and exact destructive confirmation before apply; never infer emptiness from prior failed runs. |
| HIGH | Mongo changes while 17 independent jobs run · logical daily snapshot, not cross-collection point-in-time isolation; record job intervals; marts wait for all 17; product requires a different source mechanism if cross-collection atomic time is required. |
| HIGH | URI is a plaintext template launch parameter · retain secret hygiene; controlled DEV metadata/log receipt remains mandatory; exposure returns to Planning. |
| MEDIUM | BigQuery JSON normalization could misclassify semantic equality · controlled reordered-key/no-op fixture and provider SQL evidence before acceptance. |
| MEDIUM | Concurrent duplicate execution · date claim plus one-success invariant; stale `RUNNING` recovery remains separately authorized control-data repair, never an input mode. |
| MEDIUM | Full snapshots increase cost/time · sequential bounded jobs, duration/count evidence, no silent parallelism or second reconciliation scan. |
| LOW | Old files can silently preserve policy · delete obsolete watermark/replay/reconciliation/tombstone SQL and scan specs/source for governing references. |

### Official Investigation Sources

| Source | Used for |
|---|---|
| [MongoDB to BigQuery template](https://cloud.google.com/dataflow/docs/guides/templates/provided/mongodb-to-bigquery) | Beta status · one collection parameter · `NONE` output · optional filter · append sink. |
| [`jobs.getMetrics`](https://cloud.google.com/dataflow/docs/reference/rest/v1b3/projects.locations.jobs/getMetrics) | Regional metrics endpoint · `dataflow.metrics.get`. |
| [`JobMetrics`](https://cloud.google.com/dataflow/docs/reference/rest/v1b3/JobMetrics) | Latest user/system metric values only. |
| [`MetricUpdate`](https://cloud.google.com/dataflow/docs/reference/rest/v1b3/MetricUpdate) | Origin/name/context and scalar/cumulative semantics. |
| [Dataflow job metrics](https://cloud.google.com/dataflow/docs/guides/using-monitoring-intf) | Intermittent metric availability and generic throughput/I/O limitations. |

### W107-W/W107-WC Adversarial Fan-In

| Severity | Static finding · decision |
|---|---|
| PASS | Claim observation/mutation now shares one transaction and one `MERGE` keyed by `snapshot_date`; exact-one-owner/status/run postconditions precede commit. Concurrent one-owner behavior remains a mandatory W107-G provider run, not a static guarantee. |
| PASS | `SUCCESS` and another `RUNNING` return before secret access/Dataflow/raw DML; only `FAILED` transfers ownership. Every handled owner failure attempts an owner-scoped `FAILED` update while preserving the primary safe-stage failure; abrupt stale `RUNNING` remains fail-closed/manual. |
| PASS | Exact accepted source/stage/distinct zero reaches the atomic physical delete; unavailable, stale, ambiguous, non-final, non-integral, malformed, duplicate-ID, or divergent evidence still stops before raw DML. |
| PASS | Staging has no automatic expiration. Failed or pre-barrier staging remains restricted until separately authorized cleanup; successful staging is cleaned only after all 17 applies and mart completion. |
| PASS | Raw DML starts only after terminal job, exact metric, staging schema/JSON/ID, and conservation gates; raw plus collection success share one transaction; JSON-equal rows are no-op; marts wait for 17 successful collection returns; obsolete incremental/replay/watermark/tombstone paths and separate executable tests for declarative artifacts are absent. |
| PASS | Secret payload/result/error variables are cleared on handled paths; logs and raises use constant stages or allowlisted collection/run identifiers; plaintext URI exposure remains a mandatory W107-G provider-metadata gate. |
| PASS | Static source inventory is 57,450 bytes before Terraform rendering; no oversized/nested Workflows expression was found. Rendered-source `<128 KB`, expression `<400`, YAML/provider compilation, SQL serialization, and connector semantics remain W107-G evidence, not static claims. |

### Accepted W107-W/W107-WC Interfaces for W107-CD

```text
Workflow entrypoint:
main with no params

collection_config:
map with exactly 17 entries
each value = { collection, raw_table_id }
no cursor field

Workflow Terraform required inputs:
project_id
region
bigquery_location
secret_publisher_service_account_email
dataflow_template_path
dataflow_worker_service_account_email
dataflow_worker_service_account_name
dataflow_temp_location
dataflow_staging_location
collection_config

Workflow Terraform retained defaults:
dataset_id = stg_api
mongo_database = stg-api
mongo_uri_secret_id = stg-api-mongo-uri
workflow_service_account_id = stg-api-analytics-workflow
dataflow_max_workers = 4

Workflow outputs:
workflow_name
workflow_execution_uri
workflow_service_account_email
workflow_service_account_name
mongo_database
mongo_uri_secret_id

Runtime duplicate outcomes:
SUCCESS_ALREADY_EXISTS
RUNNING_ALREADY_EXISTS

Scheduler execution body after base64 decoding:
{}
```

W107-CD changes no Terraform/runtime interface. It removes `cursor_field` from the existing 17-entry action JSON, preserves current action inputs/outputs and global-CD dependencies, and replaces README incremental/full/replay instructions with the parameterless full-snapshot contract.

## 3. Evidence — PROOF

### Criterion Map

| ID | Covers | Evidence method | Validation |
|---|---|---|---|
| E1 | AC1–AC2 | V1 allowlist/rendered-source review · human format/init/validate/saved-plan · provider job receipts | V1 + provider |
| E2 | AC3–AC6 | V1 SQL/control-flow review · saved-plan/apply · controlled DEV conservation and DML fixtures | V1 + provider |
| E3 | AC7 | V1 SQL and all-17 barrier review · controlled mart outputs | V1 + provider |
| E4 | AC8 | V1 IAM/secret review · saved-plan · sanitized provider metadata/log receipt | V1 + provider |
| E5 | AC9 | V1 Scheduler body/DAG review · duplicate/concurrent controlled run receipts | V1 + provider |
| E6 | AC10–AC11 | V1 state/CD/interface review · human validation/plan/apply/CD evidence | V1 + provider |

### Declarative Evidence

- Executable applicability: no for the purely declarative Terraform/HCL, YAML/JSON manifest, declarative SQL, policy, and configuration artifacts in scope; they use applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence. Embedded imperative code, if introduced, is not exempt and remains test-first.
- CTO V1 review covers exact declarations, rendered Workflow/Scheduler contracts, SQL invariants, IAM, state ownership, CD interfaces, stale-policy removal, expression/source limits, and destructive-plan risks.
- Human/provider evidence proves formatting, initialization, validation, saved-plan shape, apply convergence, Workflow compilation, managed-template metrics, BigQuery transactions, scheduling, and controlled data behavior.
- No static review claims Mongo completeness, provider compilation, IAM effect, Dataflow metric availability, BigQuery atomicity, or actual data conservation.

### Required Fresh Human / Provider Evidence

1. README-owned `terraform fmt -check -recursive`, `terraform init`, and `terraform validate` for affected `bigquery`, `workflows`, and `scheduler` stacks.
2. Saved plans showing only intended schema/control changes, no raw table replacement, no dataset replacement, no bucket/secret replacement, and no unexpected IAM expansion.
3. Exact destructive confirmation after inspection and before any apply that drops recorded schema/control state.
4. Provider compile receipt for the rendered Workflow within expression/source quotas.
5. Pinned-template DEV qualification: exact source metric selector, one final integral counter, staged equality for non-empty and empty fixtures, and demonstrated unavailable/duplicate/stale counter fail-close.
6. Controlled new/changed/reordered-but-equal/unchanged/deleted/reappearing fixtures with atomic counts and rollback on injected divergence.
7. Exactly 17 job receipts, all-17 mart barrier, duplicate/concurrent invocation behavior, schedule, least privilege, and sanitized logs/metadata.
8. Global CD receipt preserving all nine normal components and migration-only behavior.

## 4. Work Packages — STEPS

### DAG

```text
W107-BQ ─→ W107-W ─→ W107-WC ─┐
W107-S ────────────────────────┼→ W107-CD → W107-G → W107-H
                               └───────────┘
```

| ID | Executor | Depends on | Exact deliverable |
|---|---|---|---|
| W107-BQ | `tch-developer` | none | Accepted · snapshot-only raw/control Terraform schema. |
| W107-W | `tch-developer` | W107-BQ | Accepted with W107-WC · parameterless full-snapshot orchestration. |
| W107-WC | `tch-developer` | W107-W adversarial evidence | Accepted · serialized claim, owner failure, retry, verified-empty deletion, and no expiry. |
| W107-S | `tch-developer` | none | Accepted · parameterless Scheduler request and metadata. |
| W107-CD | `tch-developer` | W107-WC, W107-S | Accepted · actions/global CD/README interface reconciliation. |
| W107-G | Human/operator | W107-CD | Separately authorized validation/plan/apply/CD/provider/data evidence. |
| W107-H | CTO | W107-G | Fan-in, adversarial review, evidence reconciliation, recommendation; no closure. |

W107-BQ, W107-S, W107-W, W107-WC, and W107-CD passed CTO V1 fan-in. W107-G remains the separately authorized human/provider evidence gate.

### W107-W/W107-WC Provider Compile Failure — Receipt

| Field | Value |
|---|---|
| Human receipt | Workflow provider compile failure: `Unterminated expression around text.match_regex(failure_message, "^Analytics failure...`). |
| Root cause | Unquoted YAML scalar at `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` line 201 whose plain scalar value contains `:` (the regex literal `^Analytics failure: stage=...`), which YAML parses as a mapping start and breaks the Workflows expression token stream. |
| Local fix | Wrap the `condition:` value in single quotes only: `condition: '$${text.match_regex(failure_message, "^Analytics failure: stage=[a-z_]+$")}'`. Expression body and semantics are unchanged. |
| Sole path | `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` (line 201). No other file changed. |
| Other colon scalars | Plain-scalar `:` (colon-space) hazard scan returned zero remaining lines; the only other `match_regex` condition (line 754) uses a regex with no colon and inside double-quoted string literals that YAML preserves. |
| YAML parse | Expression-neutralized YAML parse (Python `PyYAML.safe_load` and Ruby `YAML.safe_load`) returns `OK` with top-level keys `main, persist_owned_snapshot_failure, ingest_one_collection, launch_and_poll_dataflow, read_final_source_count, render_sql, run_query, run_mart_queries`. |
| Semantics | `condition` body string is identical before and after the wrap: `$${text.match_regex(failure_message, "^Analytics failure: stage=[a-z_]+$")}`. Workflows receives the same expression; only the YAML scalar quoting changed. |
| Provider compile | Provider compile for the rendered Workflow remains a W107-G human/provider evidence gate; this is a static YAML correctness fix, not a provider run. |
| No other side effects | No Terraform, provider, CD, data, lifecycle, or other source file changed. No `.tftest.hcl` was created or referenced. |

### W107-W/W107-WC Provider Compile Failure 2 — Receipt

| Field | Value |
|---|---|
| Human receipt | Workflow provider compile failure: parse error at `read_final_source_count` / `normalize_metric_context`. |
| Root cause | In `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` line 730, the Workflows expression used `default(map.get(metric.name, "context"), {})`. Workflows expressions do not accept a literal-object `{}` default; the language expects a constructor call or a string/array literal here, so the parser aborted with the `normalize_metric_context` error. |
| Local fix | Replace the literal-object default with `json.decode("{}")`, which returns an empty map at evaluation time: `metric_context: $${default(map.get(metric.name, "context"), json.decode("{}"))}`. |
| Sole path | `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` (line 730). No other file changed. |
| Other literal-object defaults | Workflow expression scan for unquoted `{}` literals (across all 252 `${\u2026}` expressions in the template) returned zero remaining offenders. Every other `default(...)` default in the template is a string literal (`""`), boolean (`false`), or array literal (`[]`); all are valid Workflows defaults. |
| YAML parse | Expression-neutralized YAML parse (Ruby `YAML.safe_load`) returns `OK` with the same top-level keys. |
| Semantics | At evaluation time, `default(map.get(metric.name, "context"), json.decode("{}"))` returns `{}` when the key is missing, same as the prior literal `{}` default; the downstream `default(map.get(metric_context, metric_context_key), "")` guard on line 733 then uses the empty map as a no-op context, identical to the previous behavior. The only semantic shift is the construction path of the empty map via `json.decode`, which is the supported Workflows spelling. |
| Provider compile | Provider compile for the rendered Workflow remains a W107-G human/provider evidence gate; this is a static YAML/Workflows expression fix, not a provider run. |
| No other side effects | No Terraform, provider, CD, data, lifecycle, or other source file changed. No `.tftest.hcl` was created or referenced. |

### W107-Parallel-Fix — Delete Predicate and Failure-Path Fan-In Fix — Receipt

| Field | Value |
|---|---|
| Human receipt | CTO V1 static review of the parallel minimal-snapshot rewrite (this section) found three CRITICAL defects, confirmed by direct file read; human approved the exact fix and requested execution. |
| Root cause 1 | `infra/stg-api/workflows/mongo_analytics.yaml.tmpl`'s `ingest_collections.parallel` step declared no `shared:` list, yet its per-branch `except` handler wrote `mongo_uri: null` to a parent-scope variable. Workflows requires parent-scope writes from inside `parallel` branches to be declared `shared`; the undeclared write threw a scope violation inside the error handler itself on any genuine per-collection failure, before the intended `"Analytics failure: stage=..."` diagnostic could be raised. |
| Local fix 1 | Deleted the `mongo_uri: null` assignment from `normalize_collection_failure`. Not needed there: the main-path `clear_mongo_uri` step already nulls it after `ingest_collections` succeeds, and a branch that raises out of `ingest_collections` aborts the whole execution regardless. |
| Root cause 2 | `propagate_safe_stage`'s `switch` condition matches every already-formatted `"Analytics failure: stage=..."` message (which is all of them), so it always re-raised the bare message verbatim — `fail_collection`, the only step that appended `; collection=<name>`, was unreachable in practice. Two different collections failing at the same stage were indistinguishable in the final error, violating the failure contract at line 130 ("constant safe stage + allowlisted collection + validated run ID"). |
| Local fix 2 | `propagate_safe_stage`'s `raise` changed from `$${failure_message}` to `'$${failure_message + "; collection=" + collection}'`, preserving the constant safe-stage token while restoring collection attribution. |
| Root cause 3 | `infra/stg-api/dataflow/sql/apply_snapshot.sql.tmpl`'s delete gate `WHEN NOT MATCHED BY SOURCE AND previous_raw_count = 0 THEN DELETE` was self-contradictory: `previous_raw_count` is computed from the same raw table before the MERGE, so if it is `0` there are no target rows for `NOT MATCHED BY SOURCE` to ever match, and if it is `>0` the conjunct is always false. The delete branch was unreachable under any real scenario — `raw_*` tables could only grow, breaking R4/R6 and the reappearing-document case (line 165). This predicate was reproduced verbatim in the accepted contract text at the (then) lines 490 and 506 above — a defect in the human-approved contract, not an implementation deviation. |
| Local fix 3 | Replaced the gate with a genuine empty-extraction guard, asserted fail-closed before `BEGIN TRANSACTION`: `ASSERT NOT (staged_row_count = 0 AND previous_raw_count > 0) AS 'Unexpectedly empty extraction would erase a previously non-empty raw table';`. The MERGE's delete clause became unconditional (`WHEN NOT MATCHED BY SOURCE THEN DELETE`), and the `deleted_id_count` derivation was updated to the matching unconditional predicate (`WHERE incoming.source_id IS NULL`). The final conservation assertion `previous_raw_count + inserted_count - deleted_id_count = final_raw_count` is unchanged and still holds structurally, now with `deleted_id_count` able to be nonzero. The header comment documenting the old gate as intended was corrected to match. |
| Sole paths | `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` (two lines) and `infra/stg-api/dataflow/sql/apply_snapshot.sql.tmpl` (one new assert, one `WHERE` clause, one `WHEN` clause, one header comment). No other file changed. |
| Frozen contracts affected | This receipt corrects the delete-predicate wording in the "New parallel minimal-snapshot contract" table (`Atomic smart MERGE` row, now above) and in "Frozen contracts for the new design" (the `WHEN NOT MATCHED BY SOURCE ...` bullet, now above) to match the fixed code; both were updated in place rather than left stale. No other frozen contract (parallel.limit=4, 17-collection order, one unfiltered Dataflow job per collection, one transaction per collection, staging `staged_row_count = distinct_id_count` gate, marts-after-17 barrier) changed. |
| YAML parse | Expression-neutralized YAML parse (Python `yaml.safe_load`) returns `OK` with the same top-level keys (`main, ingest_one_collection, launch_and_poll_dataflow, render_sql, run_query`); `parallel.limit` confirmed still `4`. |
| Validation level | V1 static only — declarative YAML/SQL, no embedded imperative code, no separate executable test required. Provider compile, plan/apply, controlled BigQuery delete/reappear fixtures, and CD/provider evidence remain the W107-G human/provider gate, unchanged in nature by this fix. |
| Deferred item | The six-mart barrier's use of `EXECUTE IMMEDIATE` inside `BEGIN TRANSACTION ... COMMIT TRANSACTION` is unconfirmed against BigQuery's documented multi-statement-transaction support and was left unchanged; flagged for a minimal dry run as part of the W107-G human/provider evidence pass rather than a speculative rewrite. |
| No other side effects | No Terraform, provider, CD, data, lifecycle, or other source file changed in `Arzov/stg-infra`. No `.tftest.hcl` was created or referenced. No commit/push performed in `Arzov/stg-infra`; working tree carries the uncommitted fix pending human review. |

### W107-CD-Compile — First Real Provider Compile Failure — Receipt

| Field | Value |
|---|---|
| Human receipt | First real `terraform apply`/CD run against the parallel minimal-snapshot design failed provider compile on `google_workflows_workflow.mongo_analytics` with three parse errors: `unexpected entry 'limit'` (line 89), `unexpected entry 'assign'` / `step matches multiple types: 'try', 'assign'` (line 173), and `maximum length for an expression is 400 characters, the provided expression has a length of 851` (line 181). None of the three are catchable by generic YAML parsing or V1 static review; they are GCP Workflows' own semantic/syntax rules, only checkable by the real compiler. Unrelated to the W107-Parallel-Fix receipt above. |
| Root cause A | `ingest_collections.parallel` used `limit: 4`; `limit` is not a recognized Workflows field. Confirmed against official GCP Workflows "Execute workflow steps in parallel" documentation: the concurrency field is spelled `concurrency_limit`. This also means the spec's own contract text (this section, prior wording) carried the wrong field name since the original supersession write-up. |
| Local fix A | Renamed `limit: 4` to `concurrency_limit: 4`. No other change to the step. |
| Root cause B | `write_snapshot_run` combined `assign:` and `try:` as sibling keys under one step; a Workflows step must be exactly one type. |
| Local fix B | Split into three steps: `compute_snapshot_counts` (assign, unchanged logic), `render_snapshot_run_sql` (call `render_sql`, same shape as the existing `render_cleanup` step), and `write_snapshot_run` (try/except, unchanged query_parameters/except/raised stage). |
| Root cause C | The `write_snapshot_run` step's `sql` argument was built as one inline `${...}` expression concatenating ~19 string literals (the full MERGE statement), measuring 851 characters against Workflows' 400-character per-expression limit. This was the only place in the file that built SQL this way; every other query already shipped as a `.sql.tmpl` file rendered at runtime via `render_sql`. |
| Local fix C | Created `infra/stg-api/dataflow/sql/write_snapshot_run.sql.tmpl` (the same MERGE, as a literal SQL file using the `${project_id}`/`${dataset_id}` renderer-placeholder convention already used by `apply_snapshot.sql.tmpl`); added `write_snapshot_run_sql_b64 = base64encode(file(...))` to `workflows/main.tf`'s `templatefile()` var map (an internal var, not a new module input); added `write_snapshot_run_template_b64` to the `initialize` step; `write_snapshot_run`'s `sql:` now reads `$${snapshot_run_sql}`, the `render_snapshot_run_sql` step's result. |
| Sole paths | `infra/stg-api/workflows/mongo_analytics.yaml.tmpl`, `infra/stg-api/workflows/main.tf` (one added line), and new `infra/stg-api/dataflow/sql/write_snapshot_run.sql.tmpl`. No other file changed. |
| Frozen contracts affected | Corrects `parallel.limit` to `parallel.concurrency_limit` in the "New parallel minimal-snapshot contract" table (`Concurrency` row, above) and "Frozen contracts for the new design" (above); documents the `write_snapshot_run` MERGE's file-based rendering in the same bullet list (above). No other frozen contract (17-collection order, one unfiltered Dataflow job per collection, one transaction per collection, staging gates, marts-after-17 barrier, delete semantics from the prior receipt) changed. |
| YAML parse | Expression-neutralized YAML parse (Python `yaml.safe_load`) returns `OK` with the same top-level keys. Walked every parsed step for step-type-key collisions: zero found, including the new 3-step split. Computed the folded length of every `${...}` expression in the file: zero exceed 400 characters; the only other multi-line-built expression (`assemble_marts_sql`'s `barrier_sql`, pre-existing, untouched) folds to 377 characters. |
| Validation level | V1 static only. Provider compile is what caught these three bugs in the first place; the next CD run is the actual re-verification, not a further static claim. |
| No other side effects | No Terraform, provider, CD, data, lifecycle, or other source file changed. No `.tftest.hcl` was created or referenced. No commit/push performed by the agent in `Arzov/stg-infra` beyond the one authorized commit; the human runs the next CD. |

### W107-CD-Compile-2 — Second Real Provider Compile Failure — Receipt

| Field | Value |
|---|---|
| Human receipt | Second real CD run (after W107-CD-Compile above) failed provider compile at `compute_snapshot_counts`: `extraneous input '{' expecting {'[', LOGICAL_NOT, '(', ')', '-', TRUE, FALSE, NULL, NUM_FLOAT, NUM_INT, STRING, IDENTIFIER}` on the `counts_json` assignment. |
| Root cause | `counts_json: '$${json.encode({"parallel_limit": 4, ...})}'` (introduced by the W107-Parallel-Fix rewrite, untouched by W107-CD-Compile) passed a literal object `{...}` as an expression argument. GCP Workflows expressions do not support object/map literal syntax at all — the parser's expected-token list includes `[` (array literals) but never `{`. This is the same bug class already recorded as the second Workflow compile fix (an empty `{}` default), just with non-empty content, so the earlier bare-`{}` scan didn't catch it. |
| Local fix | Replaced the `json.encode({...})` call with direct string concatenation building the identical JSON text, using `\"`-escaped double quotes exactly as GCP's own Workflows documentation examples show (e.g. `"${sys.get_env(\"GOOGLE_CLOUD_PROJECT_ID\")}"`). Output JSON is byte-identical to what the unreachable expression would have produced for the same `started_at`/`completed_at` inputs. |
| Sole path | `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` (one line). No other file changed. |
| Frozen contracts affected | None; this only changes how `counts_json` is constructed, not the `counts` JSON payload shape (`{parallel_limit, collection_count, marts_refreshed, started_at, completed_at}`) already documented in "Frozen contracts for the new design" above. |
| Evidence | Expression-neutralized YAML parse: `OK`, same top-level keys; `compute_snapshot_counts`'s `assign:` list still has exactly `completed_at`/`counts_json`. Measured new `${...}` expression length exactly: 162 characters, under the 400-char limit. Hand-substituted sample RFC3339 timestamps and parsed the resulting string with `json.loads`: valid JSON, correct key names/types. Grepped the whole file for any other `{"`-shaped object-literal construct: zero remaining instances — every other `{` in the file is inside an existing string literal. |
| Validation level | V1 static only. Provider compile is what caught this; the next CD run is the actual re-verification. |
| No other side effects | No Terraform, provider, CD, data, lifecycle, or other source file changed. No `.tftest.hcl` was created or referenced. No commit/push performed by the agent beyond the one authorized commit; the human runs the next CD. |

### W107-Mart-Data — Mart Data-Quality Gate Failure — Receipt

| Field | Value |
|---|---|
| Human receipt | After W107-CD-Compile-2, the Workflow compiled and ran; all 17 collections ingested successfully into `raw_*` (confirmed by staging `w107_*` tables remaining, per the successful-staging-cleanup-after-marts contract), but `run_marts` failed: `Analytics failure: stage=mart_refresh`. The Workflow deliberately never logs the underlying BigQuery error (failure-hygiene contract, spec.md line 130), so the real cause was retrieved from BigQuery job history rather than guessed: the failed job's own `ASSERT` message was `"Active users contain a missing or malformed createdAt timestamp"` — a mart SQL data-quality gate, not a compile or transaction defect. An initial hypothesis that `EXECUTE IMMEDIATE` is unsupported inside `BEGIN TRANSACTION ... COMMIT TRANSACTION` was raised, tested against the real job text, and **discarded**: the query executed; it failed its own assertion. |
| Root cause 1 | `JSON_QUERY(payload, '$.createdAt')` on real `raw_users` rows returns a locale-formatted display string (e.g. `"May 6, 2026, 1:14:40 AM"`), not a Mongo extended-JSON date (`{"$date": ...}`) or an ISO scalar — the only two shapes the prior `COALESCE(SAFE_CAST(...), SAFE_CAST(...))` extraction handled. Confirmed systemic, not a legacy edge case: 311/311 `raw_users.createdAt`, 75/75 `raw_teams.createdAt`, 3/3 `raw_matches.createdAt`/`expireAt`, 5/5 `raw_match_votes.createdAt` all show this exact shape. **Not a `stg-api` defect**: `stg-api`'s Kotlin write path (`BsonInstantSerializer`, `infra/shared/mongo/BsonInstantSerializer.kt`) always persists `createdAt`/`schedule`/`expireAt` as native BSON `Date` via `Instant`; a repo-wide scan found zero locale-formatting code (`DateTimeFormatter`/`FormatStyle`) anywhere in `stg-api`, and Mongo itself holds the field correctly (confirmed by the human directly, e.g. `2026-03-03T22:59:58.836+00:00`). The malformation is introduced by the **pinned Google-managed Dataflow template itself**: its `userOption=NONE` code path (`MongoDbUtils.getTableSchema`, `com.google.cloud.teleport.v2.mongodb.templates.MongoDbUtils`, upstream `GoogleCloudPlatform/DataflowTemplates`) serializes the extracted `org.bson.Document` via `GSON.toJson(document)` with no custom `java.util.Date` type adapter registered, so Gson's default locale-dependent `Date` adapter (`DateFormat.getDateTimeInstance(DEFAULT, DEFAULT, Locale.US)`) runs — producing exactly this "MMM d, yyyy, h:mm:ss a" shape. Confirmed no `userOption` value avoids this: `JSON` uses the same unregistered `GSON` instance; `FLATTEN` falls through to Java's own `Date.toString()` for any field not matching `Double`/`Integer`/`Long`/`Boolean`/`Document` (a different but equally non-ISO format). This is an inherent, permanent characteristic of the pinned Beta template under every supported `userOption`, not something `stg-api` or this repo's Terraform/Workflow code can change — the mart SQL must parse the data as the template actually emits it, indefinitely, for as long as this managed template is used. |
| Root cause 2 | `raw_matches.schedule` has a legitimate `NULL` row (1 of 3), confirmed by the human: `schedule` is user-set and can be `NULL` independent of `status` — a business rule, not malformed data. The prior `mart_daily_match_evolution.sql`/`mart_daily_match_snapshot.sql` `ASSERT`s wrongly treated a `NULL` schedule as invalid, which would have kept failing the mart barrier on every legitimately-unscheduled match even after root cause 1 was fixed. |
| Local fix 1 | Added a third `COALESCE` fallback, `SAFE.PARSE_TIMESTAMP('%b %e, %Y, %l:%M:%S %p', ...)`, to every `createdAt`/`schedule`/`expireAt` extraction in `mart_daily_user_evolution.sql`, `mart_daily_team_evolution.sql`, `mart_daily_match_evolution.sql`, `mart_daily_match_snapshot.sql`, and `mart_daily_feedback_evolution.sql` (`mart_match_substitute.sql` untouched, no date fields). The exact format string was verified empirically against real BigQuery data before being written — not inferred from ambiguous documentation about `%e`/`%l` padding tolerance — via `SAFE.PARSE_TIMESTAMP` run directly against sampled rows (single-digit day/hour cases and a midnight edge case all parsed correctly), then a full-coverage `COUNTIF(...IS NULL)` check across every affected field/collection returned zero remaining failures. Since this SQL body is the string argument to the existing `EXECUTE IMMEDIATE FORMAT('''...''', ...)` wrapper, every literal `%` in the new format string is doubled (`%%b %%e, %%Y, %%l:%%M:%%S %%p`) to avoid colliding with `FORMAT()`'s own directive syntax; the existing `%s.%s.<table>` directives are untouched, and no `FORMAT(...)` argument was added or removed in any file. |
| Local fix 2 | In `mart_daily_match_evolution.sql` and `mart_daily_match_snapshot.sql`, the schedule `ASSERT` disjunct changed from unconditional `... IS NULL` to `(JSON_VALUE(payload, '$.schedule') IS NOT NULL AND COALESCE(...) IS NULL)` — only a *present-but-unparseable* schedule now fails the gate; a genuinely absent schedule is accepted. `status`/`createdAt`/`expireAt` remain strictly required (confirmed 100% present in the data). Both files' `ASSERT ... AS '...'` messages were reworded to match. The main `MERGE` queries already tolerated a `NULL` `scheduled_at` gracefully (it simply matches no date/comparison), so no further change was needed there. |
| Sole paths | `infra/stg-api/dataflow/sql/mart_daily_user_evolution.sql`, `mart_daily_team_evolution.sql`, `mart_daily_match_evolution.sql`, `mart_daily_match_snapshot.sql`, `mart_daily_feedback_evolution.sql`. No Terraform, no Workflow YAML, no `mart_match_substitute.sql` change — this was a pure SQL-content fix inside the existing `EXECUTE IMMEDIATE FORMAT(...)` bodies, no structural change. |
| Frozen contracts affected | None of the mart barrier's structural contracts (one `BEGIN TRANSACTION ... COMMIT TRANSACTION` script via `run_query`, six marts, `@snapshot_date`/`@calculated_at` binding, marts-after-17 barrier) changed — only the data-extraction and validation logic inside each mart's own SQL body. |
| Evidence | Per file: content matches the human-approved exact replacement verbatim (confirmed byte-for-byte before writing); every literal `%` accounted for as either a doubled `%%` or an existing single `%s` FORMAT directive, zero stray; `%s` count in each `EXECUTE IMMEDIATE FORMAT(...)` block matches its trailing argument count, unchanged from before; `mart_match_substitute.sql` confirmed untouched (empty diff). |
| Validation level | V1 static only — no BigQuery execution possible from static review; the format string and full-coverage null-check were verified directly against real BigQuery data by the human before the SQL was written, which is stronger evidence than the usual V1 static-only gate for this specific claim. The next manual Workflow execution is the outstanding real-world re-verification. |
| No other side effects | No Terraform, provider, CD, data, lifecycle, or other source file changed. No `.tftest.hcl` was created or referenced. No commit/push performed by the agent beyond the one authorized commit; the human runs the next Workflow execution. Redeploying the `workflows` stack (CD) is still required before the new SQL content takes effect, since these files are `file()`-loaded, not runtime-templated. |
| Residual risk | The `%b %e, %Y, %l:%M:%S %p` format string assumes the pinned Dataflow template's `GSON` default `Date` adapter keeps resolving to an English/`en-US`-shaped locale on the worker JVM. Gson's no-arg default date adapter is not hardcoded to a fixed locale in every code path; if a future worker image, JDK version, or template revision changes the effective runtime locale, the emitted string shape could shift again. This fails closed, not silently — a shape the format string can't parse re-triggers the same `ASSERT` and blocks the mart barrier rather than corrupting data — but a recurrence would need the same empirical-format-discovery process repeated. Not fixable from this repository; the pinned template is Google-owned and out of our control. |

### W107-Full-Parallel — Concurrency Raised to 17 — Receipt

| Field | Value |
|---|---|
| Human request | Human asked to raise `parallel.concurrency_limit` from `4` to `17` so all 17 collections launch concurrently instead of queuing in batches of 4. |
| Technical check before applying | Confirmed against GCP's Workflows quotas documentation that the platform limit on concurrently executing branches/iterations within one `parallel` step is `20`; `17` is within that limit, so this is not blocked by a hard platform ceiling. |
| Flagged trade-off | Raising concurrency increases peak resource usage: up to 17 simultaneous Dataflow Flex Template job launches, each with up to `dataflow_max_workers = 4` workers, i.e. a peak of up to 68 Compute Engine workers requested at once in `streeling-dev-478002`, versus the prior ~4-at-a-time staggering. This could hit a Compute Engine/Dataflow quota ceiling the prior batching happened to stay under; if the next execution fails on quota, the human can lower `concurrency_limit` again rather than treating it as a new code defect. In exchange, total wall-clock run time drops and the Mongo-side point-in-time divergence window between the first and last collection read (an already-documented HIGH risk in the Dependencies and Risks table) shrinks. |
| Changes | `infra/stg-api/workflows/mongo_analytics.yaml.tmpl`: `concurrency_limit: 4` → `17` (`ingest_collections.parallel`); the previously-flagged hardcoded `"parallel_limit": 4` literal inside `compute_snapshot_counts`'s `counts_json` construction (noted as a drift risk in the original V1 review) updated to `17` to match, so the persisted `control_snapshot_runs.counts` payload stays accurate. `dataflow_max_workers` (per-job worker count) is unchanged — this request was about cross-collection concurrency only. |
| Frozen contracts affected | Corrects `parallel.concurrency_limit` to `17` in the "New parallel minimal-snapshot contract" table (`Concurrency` row, above) and "Frozen contracts for the new design" (above). No other frozen contract changed. |
| Evidence | YAML re-parse (`yaml.safe_load`) after the edit: `OK`, same top-level keys. `git diff --check`: passed. |
| Validation level | V1 static only; no Terraform/provider/BigQuery/Dataflow execution performed. Real confirmation that 17-way concurrency doesn't hit a project quota is the next CD/Workflow execution. |
| No other side effects | No Terraform file changed, no SQL file changed. No commit/push performed by the agent beyond the one authorized commit. |

### W107-Execution-History — Detailed Execution History Enabled — Receipt

| Field | Value |
|---|---|
| Human observation | After a successful execution, the Workflows console's visual step graph did not highlight `run_marts`/`cleanup_successful_staging`/`write_snapshot_run` as executed, despite the run having succeeded. Confirmed by step-order/`next:` analysis that no code path could reach `completed` without running all three — the discrepancy is a console-rendering artifact, not a functional gap. |
| Root cause | `google_workflows_workflow.mongo_analytics` did not set `execution_history_level`, so it defaulted to `EXECUTION_HISTORY_LEVEL_UNSPECIFIED` (effectively Basic). Confirmed against GCP's Workflows execution-history documentation: `Detailed` is specifically required for the execution history (and, by extension, the console's step visualization) to fully represent `for` loops and parallel branches/iterations — exactly what `ingest_collections` (`parallel.for`) and `cleanup_successful_staging` (`for`) use. |
| Change | Added `execution_history_level = "EXECUTION_HISTORY_DETAILED"` to the `google_workflows_workflow.mongo_analytics` resource in `infra/stg-api/workflows/main.tf`. Purely an observability/console setting — no workflow logic, IAM, secret, or interface change. GCP's docs note a slight execution-performance cost for Detailed history; no functional risk. |
| Frozen contracts affected | None — this is a new Terraform attribute on an already-owned resource, not a change to any documented contract in this spec. |
| Evidence | `git diff --check`: passed. No `terraform`/`gcloud`/provider execution performed. |
| Validation level | V1 static only. Per GCP's own documentation, a pre-existing workflow needs a redeploy for step-entry history to take effect — the next CD run both raises `concurrency_limit` to 17 (previous receipt) and enables this, and is the real confirmation. |
| No other side effects | No SQL file changed. No commit/push performed by the agent beyond the one authorized commit. |

### W107-Naming-Cleanup — Drop w107 Prefix From Staging Tables and Jobs — Receipt

| Field | Value |
|---|---|
| Human request | Remove the `w107` work-package/Issue-tracking prefix (`Arzov/arz-org#107`) from staging table names and Dataflow job names specifically; use `tmp_*` for staging tables. Scope explicitly excluded `run_id` itself as persisted data lineage. |
| Change | `initialize`: replaced `safe_run_id` (sanitized `run_id`, i.e. `w107-<execution_id>`) with `safe_execution_id` (sanitized `execution_id` directly) — `safe_run_id`'s only consumer was staging-table naming, so this is a like-for-like swap, not new dead code. Staging table naming (both the `prepare_collection` assignment and the independent recomputation inside `cleanup_successful_staging`'s `render_cleanup`, which must match identically or cleanup targets a table that was never created under the new name): `w107_stage_<collection>_<safe_run_id>` → `tmp_<collection>_<safe_execution_id>`. Dataflow `job_suffix`: `<collection>-<run_id>` → `<collection>-<execution_id>`, dropping `w107-` from the rendered job name (`stg-api-snapshot-<collection>-<execution_id>`); `execution_id` was not previously in `ingest_one_collection`'s param scope (only `run_id` was) and was added to its `params` list and threaded through the `ingest_collection` call site. |
| Explicitly unchanged | `run_id` (`w107-<execution_id>`) itself is untouched — it is persisted data lineage (`raw_*.run_id`, `control_snapshot_runs.run_id`), out of the scope the human named. `w107` still appears exactly once in the file, in the `run_id` assignment. |
| Frozen contracts affected | None — this is a resource-naming/observability convention, not a documented interface, schema, or orchestration contract in this spec. |
| Evidence | Expression-neutralized YAML parse: `OK`, same top-level keys. Grepped for remaining `w107` occurrences: exactly one (the `run_id` assignment, intentional). Confirmed both `staging_table` occurrences (`prepare_collection` and `cleanup_successful_staging`'s `render_cleanup`) use the identical new expression, so create and cleanup stay in sync. `git diff --check`: passed. |
| Validation level | V1 static only. The next CD/Workflow execution is the real confirmation that staging tables are created and cleaned up under the new `tmp_*` name and that the Dataflow job launches successfully with the new name. |
| No other side effects | No Terraform, SQL, IAM, or interface file changed. No commit/push performed by the agent beyond the one authorized commit. |

### W107-Mart-Consolidation — Six Marts Collapsed Into One KPI Table — Receipt

| Field | Value |
|---|---|
| Human request | Consolidate the 6 wide mart tables (`snapshot_date, calculated_at, metrics JSON`) into one long-format table for dashboarding: one row per `(day, kpi)` with a plain `value` column, so a BI tool can filter by `kpi` and plot `date` vs `value` directly without unpacking JSON per mart. Three scope decisions confirmed with the human before implementation: (1) the 6 old tables are deleted manually in BigQuery by the human, no migration, no Terraform destroy ceremony ("estamos en dev, no es necesario tanto protocolo"); (2) `mart_match_substitute` is removed from the pipeline entirely, not folded in — its grain (one row per match) never fit the 3-column `(date, kpi, value)` design; (3) `value` is `FLOAT64` (today's KPIs are integer counts, cast cleanly; leaves room for a future ratio/percentage KPI). |
| New table | `mart_kpi_daily`: `snapshot_date DATE REQUIRED, calculated_at TIMESTAMP REQUIRED, kpi STRING REQUIRED, value FLOAT64 REQUIRED`. Idempotency/MERGE key: `(snapshot_date, kpi)`. 12 KPI names, unchanged from the prior per-mart JSON field names: `created_users, total_users, created_teams, total_teams, created_matches, scheduled_matches, pending_match_requests, active_matches, played_matches, pending_offers, matches_with_substitutes, submitted_feedback`. |
| Changes | `bigquery/main.tf`: `local.mart_tables`/`local.mart_schema` (a `toset` of 6 names + one shared schema) replaced with `local.mart_schemas` (a map, one `mart_kpi_daily` entry), mirroring the existing `local.control_schemas` pattern exactly; `google_bigquery_table.mart` now `for_each = local.mart_schemas`, `table_id = each.key`, `schema = each.value` (mirrors `google_bigquery_table.control`). Five SQL files (`mart_daily_user_evolution.sql`, `mart_daily_team_evolution.sql`, `mart_daily_match_evolution.sql`, `mart_daily_match_snapshot.sql`, `mart_daily_feedback_evolution.sql`): validation (`ASSERT`) blocks left byte-for-byte unchanged (the locale-date `PARSE_TIMESTAMP` fallback and schedule-optional logic from the prior fix pass); only the terminal `MERGE` block changed — the existing per-field aggregation wrapped in a `WITH computed AS (...)` CTE (verbatim reuse), then unpivoted via one `UNION ALL`-ed `SELECT` per KPI instead of one `JSON_OBJECT`, targeting `mart_kpi_daily` with `ON target.snapshot_date = incoming.snapshot_date AND target.kpi = incoming.kpi`. `mart_daily_match_snapshot.sql` keeps its 3 CTEs (`match_metrics`/`offer_metrics`/`substitute_metrics`) as-is; only the final `SELECT` changed from one `JSON_OBJECT` row to 4 `UNION ALL` rows. `mart_match_substitute.sql` deleted; `mart_match_substitute_sql` removed from `workflows/main.tf`'s `templatefile()` var map and from `mongo_analytics.yaml.tmpl`'s `initialize` assign list and `assemble_marts_sql`'s `barrier_sql` concatenation (6 `BEGIN...END` blocks → 5). `run_marts`'s `query_parameters`, `write_snapshot_run`, and `cleanup_successful_staging` unchanged. |
| R8 impact — corrected during planning | R8 (*"Preserve approved daily series for users, teams, pending match requests, pending offers, played matches, active matches, and matches with any added substitute"*) was initially assumed to need narrowing when `mart_match_substitute` was removed. On closer reading of the pre-existing "Mart Barrier and KPI Preservation" table (§2, historical), `mart_match_substitute` (a separate per-match breakdown, row previously "Match-level substitute projection...") was always distinct from `mart_daily_match_snapshot`'s `matches_with_substitutes` scalar (row previously "...matches with any substitute"), which is the field R8 actually maps to and which is preserved unchanged in `mart_kpi_daily`. **R8 is left unedited — it remains fully satisfied.** Only the standalone per-match detail table (never itself named in R8) is removed. |
| AC7 impact | Left unedited — *"Marts refresh only after all 17 collections succeed and produce the approved daily UTC series..."* does not require multiple tables and holds equally for the single consolidated table. |
| Frozen contracts affected | Updates the "Mart barrier" row in the "New parallel minimal-snapshot contract" table and the matching bullet in "Frozen contracts for the new design" (both above) to describe the single `mart_kpi_daily` table, its 12 KPI names, and the `mart_match_substitute` removal. No other frozen contract (17-collection order, one unfiltered Dataflow job per collection, one transaction per collection, staging gates, delete semantics, marts-after-17 barrier timing) changed. |
| Evidence | Per SQL file: `%s` count in every `EXECUTE IMMEDIATE FORMAT(...)` block matches its trailing argument count exactly (user/team/match_evolution/feedback merge blocks 4/4, match_snapshot merge block 8/8; every validation block's count unchanged from before). All 5 files' validation blocks confirmed byte-for-byte identical to their pre-change content. `grep` across `infra/stg-api` for `mart_match_substitute`: zero remaining references; file confirmed deleted. `google_bigquery_table.mart`'s new shape confirmed structurally identical to `google_bigquery_table.control`. Expression-neutralized YAML parse of `mongo_analytics.yaml.tmpl`: `OK`, same top-level keys. `git diff --check`: passed. |
| Validation level | V1 static only. No `terraform`/`gcloud`/BigQuery execution performed or possible from this envelope. Real verification is the next CD (both `bigquery` and `workflows` stacks, since this is the first change in this pass touching both) and Workflow execution, then a `SELECT * FROM mart_kpi_daily ORDER BY snapshot_date, kpi` to confirm 12 rows land correctly. |
| No other side effects | No IAM, Scheduler, `dataflow` stack, or README file changed. No commit/push performed by the agent beyond the one authorized commit. The human deletes the 6 old mart tables manually in BigQuery at their convenience — not performed by the agent, not blocking. |

### W107-Mart-KPI-Swap — Two KPIs Removed, Four Added — Receipt

| Field | Value |
|---|---|
| Human request | Remove `submitted_feedback` and `pending_match_requests`; add `created_offers`, `matches_with_feedback`, `matches_with_result`, `pending_matches`. Net: 12 KPIs → 14. |
| Field-name/semantics verification (not guessed) | Checked `stg-api`'s actual Kotlin document models before writing any SQL: `OfferDocument.kt:29` (`createdAt`, no serialization override, no `matchId` on offers — a team-join request, not match-specific); `MatchFeedbackSubmissionDocument`/`MatchFeedbackDocument.kt:44` (`matchId`, no override, collection `match_votes` → `raw_match_votes`); `MatchDocument.kt:62`/`MatchResultDocument.kt` (`result` is a real embedded field on the `matches` document itself, nullable/optional by design — not derived, not a separate collection; `MatchResultState` enum: `NOT_REPORTED, PARTIALLY_REPORTED, LOCAL_WIN, VISIT_WIN, DRAW, DISCREPANT_UNRESOLVED`). Two semantics confirmed explicitly by the human before implementation: `matches_with_result` = `result.state IN ('LOCAL_WIN', 'VISIT_WIN', 'DRAW')` (excludes `PARTIALLY_REPORTED` and `DISCREPANT_UNRESOLVED`); `matches_with_feedback` and `matches_with_result` are cumulative counts (same pattern as the pre-existing `matches_with_substitutes`), not filtered by `snapshot_date`. |
| Changes | `mart_daily_match_evolution.sql`: renamed `pending_match_requests` → `pending_matches` (identical `COUNTIF(status = 'PENDING')` logic, same file, validation block unchanged). `mart_daily_match_snapshot.sql`: added a 4th validation block for `raw_match_votes.matchId` (mirrors the existing `raw_substitutes` check); merged `matches_with_result` into the existing `match_metrics` CTE (single `raw_matches` scan, `result_state` added to the inner subquery — no new "always required" validation gate for `result`, since it's legitimately absent on most matches, matching the existing rigor level already used for `status`: null-check only, no enum whitelist); added a `feedback_metrics` CTE (same shape as `substitute_metrics`, reading `raw_match_votes`); first 3 validation blocks unchanged. New `mart_daily_offer_evolution.sql` (mirrors `mart_daily_user_evolution.sql`'s structure exactly): `created_offers` from `raw_offers.payload.createdAt`. Deleted `mart_daily_feedback_evolution.sql` (its only KPI removed). `workflows/main.tf` and `mongo_analytics.yaml.tmpl`: swapped the `mart_daily_feedback_evolution_sql`/`mart_feedback_evolution_sql` file/variable/barrier-segment references for `mart_daily_offer_evolution_sql`/`mart_offer_evolution_sql`; barrier stays at 5 `BEGIN...END` blocks. `bigquery/main.tf` unchanged — `mart_kpi_daily`'s schema already accommodates any KPI name/value. |
| Frozen contracts affected | Updates the "Mart barrier" row and its "Frozen contracts for the new design" bullet (both above) to name `mart_daily_offer_evolution.sql` instead of `mart_daily_feedback_evolution.sql` and list the 14 current KPI names. No other frozen contract changed. |
| Evidence | Independently recomputed `%s` vs trailing-argument counts for every `EXECUTE IMMEDIATE FORMAT(...)` block in the 3 changed/new SQL files (not just trusted the leaf's report): all match exactly, including `mart_daily_match_snapshot.sql`'s merge block at 10 `%s` / 10 args (5 table-reference pairs: target, `raw_matches`, `raw_offers`, `raw_substitutes`, `raw_match_votes`). Grepped `infra/stg-api` for `mart_daily_feedback_evolution`/`mart_feedback_evolution`: zero remaining references. Confirmed `mart_daily_match_evolution.sql`'s validation block and `mart_daily_match_snapshot.sql`'s first 3 validation blocks are byte-for-byte unchanged. Confirmed `bigquery/main.tf` untouched. Expression-neutralized YAML parse: `OK`, same top-level keys. `git diff --check`: passed. |
| Validation level | V1 static only. No `terraform`/`gcloud`/BigQuery execution performed or possible from this envelope. Real verification is the next CD (`workflows` stack only — no `bigquery` schema change this time) and Workflow execution, then `SELECT * FROM mart_kpi_daily WHERE snapshot_date = CURRENT_DATE() ORDER BY kpi` to confirm all 14 KPIs land. |
| No other side effects | No IAM, Scheduler, `dataflow` stack, `bigquery/main.tf`, or README file changed. No commit/push performed by the agent beyond the one authorized commit. |

### W107-Quota-Revert — IN_USE_ADDRESSES Exhausted at concurrency_limit=17 — Receipt

| Field | Value |
|---|---|
| Human receipt | Real CD/Workflow run at `concurrency_limit=17` failed a Dataflow job launch: `"Quota 'IN_USE_ADDRESSES' exceeded. Limit: 8.0 in region southamerica-west1."` (job `stg-api-snapshot-user-devices-...`). This is exactly the trade-off flagged and accepted in the W107-Full-Parallel receipt when concurrency was raised: *"if the next execution fails on quota, the human can lower `concurrency_limit` again rather than treating it as a new code defect."* |
| Root cause | The Workflow launches the Dataflow flex template with no `usePublicIps`/network config (confirmed by grep across `mongo_analytics.yaml.tmpl` and `dataflow/main.tf` — no such config exists anywhere in this stack), so every launcher and worker VM gets a default external IP address. At `concurrency_limit=17`, up to 17 Dataflow jobs launch near-simultaneously, each requesting at least one external address, exhausting the region's 8-address quota almost immediately. The prior working value, `concurrency_limit=4`, was already close to this ceiling (empirically ~4 jobs × ~2 addresses each ≈ 8) — headroom, not the theoretical worst case, is what kept it working before. |
| Options presented | (1) Lower `concurrency_limit` back down — fast, zero-risk, already the agreed fallback. (2) Investigate `usePublicIps: false` to eliminate address consumption entirely and keep full 17-way parallelism — a root-cause fix, but requires unverified network prerequisites (Private Google Access / Cloud NAT on the project's default network) that cannot be confirmed from this session; enabling it without that verification risks breaking worker connectivity to Google APIs in a different way. Human chose option 1. |
| Change | `ingest_collections.parallel.concurrency_limit`: `17` → `3` (not `4`, to leave margin below the empirically-observed near-ceiling rather than sit exactly at it). `compute_snapshot_counts`'s hardcoded `counts_json` `parallel_limit` literal updated to `3` to match (the same drift-risk item flagged in the original V1 review and corrected at every prior concurrency change). |
| Frozen contracts affected | Corrects `parallel.concurrency_limit` to `3` in the "New parallel minimal-snapshot contract" table (`Concurrency` row, above) and "Frozen contracts for the new design" (above). No other frozen contract changed. |
| Evidence | `git diff --check`: passed. Expression-neutralized YAML parse: `OK`, same top-level keys. Grepped for `usePublicIps`/`network`/`subnetwork` across the Workflow template and `dataflow/main.tf` to confirm the root-cause claim: zero matches. |
| Validation level | V1 static only; no `terraform`/`gcloud`/Dataflow execution possible from this envelope. The next CD/Workflow execution is the real confirmation this stays under the address quota. |
| No other side effects | No Terraform, SQL, IAM, or interface file changed — single-file Workflow YAML edit. No commit/push performed by the agent beyond the one authorized commit. If the human later wants to revisit the `usePublicIps: false` root-cause fix, network prerequisites (Private Google Access / Cloud NAT) need separate, human-verified investigation first. |

### W107-Concurrency-5 — Raised From 3 to 5 — Receipt

| Field | Value |
|---|---|
| Human request | Raise `parallel.concurrency_limit` from `3` back up to `5`, after the quota-driven revert to `3` (W107-Quota-Revert). |
| Flagged risk | `concurrency_limit=4` previously ran close to the region's 8-address `IN_USE_ADDRESSES` ceiling (the same quota that failed at `17`); `5` will plausibly exceed it again. Human accepted this explicitly — same known fallback (lower the value again) applies if the next execution hits the quota. |
| Change | `ingest_collections.parallel.concurrency_limit`: `3` → `5`. `compute_snapshot_counts`'s `counts_json` `parallel_limit` literal updated to `5` to match. |
| Frozen contracts affected | Corrects `parallel.concurrency_limit` to `5` in the "New parallel minimal-snapshot contract" table (`Concurrency` row, above) and "Frozen contracts for the new design" (above). No other frozen contract changed. |
| Evidence | `git diff --check`: passed. Expression-neutralized YAML parse: `OK`, same top-level keys. |
| Validation level | V1 static only. The next CD/Workflow execution is the real confirmation of whether this stays under the address quota. |
| No other side effects | Single-file Workflow YAML edit. No commit/push performed by the agent beyond the one authorized commit. |

### W107-BQ — Current-State BigQuery Schema

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 `W107-BQ` · align raw/control declarations to current-state full snapshots with no cursor, tombstone, or deleted-history state |
| Allowed writes | `infra/stg-api/bigquery/main.tf` only |
| Forbidden writes | Every other source/spec/doc/action/workflow · state/credentials/generated files · Git/GitHub/provider/data/lifecycle |
| Dependencies | #108 existing 17 raw/six mart ownership · human-approved #107 §§1–4 |
| Frozen contracts | Exact 17 raw and six mart tables · dataset `stg_api` · Google-managed encryption · deletion protection · current-state envelope `source_id,ingested_at,run_id,payload` · no tombstone/deleted payload history · existing backend/state |
| Acceptance criteria | Remove raw `source_updated_at`/`is_tombstone` · remove watermark/tombstone controls · retain collection-run evidence adapted to snapshot counts · add one `control_snapshot_runs` keyed logically by `snapshot_date` with run/status/timestamps · no raw/dataset/table replacement directive · no dead schema |
| Validation level | V1 static package fan-in: exact schema/resource/reference review · human README format/init/validate, saved plan, authorized apply, and provider receipts remain W107-G gates before final #107 acceptance |
| Expected evidence | Exact diff · schema before/after · stale-reference scan · destructive-plan risks · human commands/executor/results · saved-plan/apply receipts · skipped checks/blockers |
| Exact mutation boundary | Local edit to one production Terraform file only; no command execution, commit/push, Terraform/provider/state/data/GitHub/lifecycle mutation |

### W107-W — Parameterless Full Snapshot Orchestration

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 `W107-W` · replace incremental/replay/reconciliation/tombstone implementation with one fail-closed full-snapshot path and atomic smart merge |
| Allowed writes | `infra/stg-api/workflows/{main,variables,outputs}.tf` · `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` · `infra/stg-api/dataflow/sql/**` |
| Forbidden writes | BigQuery/Scheduler Terraform · actions/global CD/README/specs · credentials/state/generated files · Git/GitHub/provider/data/lifecycle |
| Dependencies | Accepted W107-BQ exact raw/control schema · dated managed template/output contract · existing secret/worker/bucket interfaces |
| Frozen contracts | §2 orchestration and completeness gates · exact inventory/order · one unfiltered Dataflow job per collection · no mode/bounds/filter/selector/watermark/replay/second job/tombstone · no raw mutation without accepted final source counter · one transaction per collection · marts after 17 |
| Acceptance criteria | Remove cursor field and every obsolete path/file/symbol · terminal/metrics/staging checks precede transaction · missing metric performs zero raw DML · insert/update/no-op/delete/reinsert semantics and conservation assertions · successful/failed staging lifecycle · one logical daily success · six marts use physical rows only · no dead/duplicated renderer/SQL |
| Validation level | V1 static package fan-in: rendered source, SQL/control-flow, IAM, stale-policy, quota, and interface review · human format/init/validate, saved plan, authorized apply, provider compile, and controlled DEV evidence remain W107-G gates before final #107 acceptance |
| Expected evidence | Exact created/modified/deleted paths · old-token zero scan · SQL truth tables · expression/source sizes · human commands/executor/results · saved-plan/apply/provider receipts · limitations/residual risks |
| Exact mutation boundary | Local production edits/deletions only in allowed paths; no commit/push, Terraform/provider/CD/Mongo/BigQuery/data/state/GitHub/lifecycle mutation |

### W107-WC — Serialize Claim, Restore Retry, and Permit Verified Empty Deletion

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 `W107-WC` · correct W107-W logical ownership, recoverable failure, and verified-empty behavior without weakening any completeness gate |
| Allowed writes | `infra/stg-api/workflows/main.tf` · `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` · `infra/stg-api/dataflow/sql/claim_snapshot.sql.tmpl` · `infra/stg-api/dataflow/sql/apply_snapshot.sql.tmpl` · `infra/stg-api/dataflow/sql/create_staging.sql.tmpl` · create `infra/stg-api/dataflow/sql/fail_snapshot.sql.tmpl` only |
| Forbidden writes | Accepted BigQuery/Scheduler schema and Terraform · all other SQL · marts · actions/global CD/README/specs · credentials/state/generated files · separate executable tests for declarative artifacts · Git/GitHub/provider/data/lifecycle |
| Dependencies | W107-W adversarial findings · accepted BQ raw/control schema · parameterless entrypoint · exact metric/staging gates · existing safe-stage contract |
| Frozen contracts | Exact 17 collections/order · one unfiltered managed job each · accepted raw/control fields · no mode/bounds/selector/watermark/replay/second job/tombstone · no raw DML before terminal/metric/staging/conservation gates · atomic raw/control transaction · smart no-op · physical delete · marts after 17 · URI hygiene |
| Acceptance criteria | Move claim observation/mutation into one serialized transaction using one `MERGE` keyed by `snapshot_date` plus exact postcondition · provider-concurrent claims can yield at most one `CLAIMED` owner · existing `SUCCESS` and another active `RUNNING` launch no Dataflow job and perform no raw DML · only `FAILED` may atomically transfer ownership to a new parameterless run · every handled owner failure attempts owner-scoped `FAILED` persistence without masking/leaking the original safe stage · abrupt stale `RUNNING` remains fail-closed/manual · remove only the blanket `staged_row_count=0 AND previous_raw_count>0` assertion so exact accepted source/stage/distinct zero may physically clear raw · every unavailable/divergent counter still reaches zero raw DML · remove automatic staging expiration · preserve transaction conservation, controls, failed-staging retention, successful cleanup, 17/mart barrier, expression/source limits, and zero obsolete paths |
| Validation level | V1 static package fan-in: claim state/concurrency table · failure/failure-persistence table · zero/nonzero conservation table · DML reachability · SQL transaction/reference review · raw/rendered YAML and source/expression review; W107-G still requires human format/init/validate, saved plan, authorized apply, concurrent duplicate/retry/empty provider runs, and Workflow compilation |
| Expected evidence | Exact six-path maximum change · claim states and ownership postconditions · primary/persistence failure outcomes · verified-empty and missing-metric DML traces · staging-retention/cleanup table · unchanged accepted interfaces · old-token/test scans · source/expression measurements · skipped provider evidence and residual risks |
| Exact mutation boundary | Local edits only in the six allowed paths; no spec edit by leaf, commit/push, Terraform/provider/CD/Mongo/BigQuery/data/state/GitHub/lifecycle mutation |

### W107-S — Parameterless Scheduler

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 `W107-S` · invoke the shared Workflow daily with no argument while preserving region/identity/URI controls |
| Allowed writes | `infra/stg-api/scheduler/main.tf` · `infra/stg-api/scheduler/variables.tf` |
| Forbidden writes | Outputs · other stacks/actions/CD/README/specs · state/credentials · Git/GitHub/provider/data/lifecycle |
| Dependencies | Current supported-region and exact Workflow URI contracts · human-approved #107 §§1–4 |
| Frozen contracts | `scheduler_region` exact allowlist · dedicated service account/project invoker · exact project/name/URI preconditions · `0 3 * * *` · `UTC` · empty JSON request |
| Acceptance criteria | Body decodes to `{}` · no incremental/mode metadata · IAM/URI/region/schedule/output interfaces unchanged · no unused variable/symbol |
| Validation level | V1 static package fan-in: decoded-body, region, IAM, URI, schedule, reference, and diff review · human format/init/validate, saved plan, authorized apply, and provider receipt remain W107-G gates before final #107 acceptance |
| Expected evidence | Exact two-path diff · decoded body · preserved IAM/URI/region matrix · human commands/executor/results · saved-plan/apply/provider receipts · skipped checks/risks |
| Exact mutation boundary | Local edits to two Scheduler Terraform files only; no commit/push, Terraform/provider/CD/data/state/GitHub/lifecycle mutation |

### W107-CD — Interface and Documentation Fan-In

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 `W107-CD` · reconcile deploy actions, global CD, and README with the accepted snapshot interfaces without changing deployment scope |
| Allowed writes | `.github/actions/cd/stg-api/deploy-{bigquery,workflows,scheduler}/action.yml` · `.github/workflows/cd.main.yml` · `README.md` |
| Forbidden writes | All Terraform/SQL/specs · other actions/workflows/docs · credentials/state/generated files · Git/GitHub/provider/data/lifecycle |
| Dependencies | Accepted `W107-BQ`, `W107-W`, `W107-WC`, and `W107-S` V1 evidence plus the exact final interfaces above |
| Frozen contracts | Manual-only global CD · all nine normal components · `environment` · immutable `stg_api_image_digest` · `mongo_state_migration` migration-only route · stack order/state · no execution input for snapshots · no secret exposure |
| Acceptance criteria | Remove cursor/mode/bounds/tombstone references · pass only required final interfaces · retain secret publication hygiene and all normal jobs · README names parameterless daily full snapshot and human validation commands · no deployment/provider action performed |
| Validation level | V1 static package fan-in: YAML/interface/reference/DAG/secret-flow review · human affected-stack format/init/validate, saved plans, authorized applies, and CD/provider receipt remain W107-G gates before final #107 acceptance |
| Expected evidence | Exact five-path maximum diff · interface before/after · YAML/static findings · nine-job/migration truth table · human commands/executor/results · saved-plan/apply/CD receipts · risks |
| Exact mutation boundary | Local edits to listed action/workflow/README paths only; no source/spec edit, commit/push, Terraform/provider/CD/data/state/GitHub/lifecycle mutation |

### Fan-In and Human Gates

1. CTO verifies V1 static evidence, path boundaries, deleted old implementation, contracts, and no new duplication/dead code.
2. Human approval of §2–§4 makes W107-BQ and W107-S ready; this replan creates no branch or external state.
3. Human/operator supplies required format/init/validate/saved-plan/apply/provider and destructive-schema evidence under exact later authorization.
4. CTO recommends acceptance or replanning; human owns review, closure, cleanup authorization, and lifecycle.

### Supersession — Parallel Minimal Snapshot (2026-08-14)

The prior human-approved §2 contract (sequential claim/fail/validate/apply/reinsert Smart Merge with provider-metric completeness gate, `control_ingestion_runs` per-collection, `control_snapshot_runs` keyed by `snapshot_date`) is **superseded** by the design in this section. The current production code in `Arzov/stg-infra` matches the new design; this §2 supersedes the contract, not the code.

| Concern | Prior contract (superseded) | New parallel minimal-snapshot contract |
|---|---|---|
| Entrypoint | `main.params=[]` (unchanged) | `main.params=[]` (unchanged) |
| Concurrency | Sequential per collection | `parallel: { for: { value: collection, in: collection_order }, concurrency_limit: 5 }` so up to 5 collections run concurrently |
| Completeness gate | `JOB_STATE_DONE` + pinned Dataflow source-counter (metric path) + staging invariants | `JOB_STATE_DONE` + internal staging consistency only (`staged_row_count = distinct_id_count`); **no provider metric path** |
| Atomic smart MERGE | Insert / update / no-op / delete / reinsert with metric conservation | Insert / update / no-op / **unconditional physical delete of source_ids absent from staging, guarded by `ASSERT NOT (staged_row_count = 0 AND previous_raw_count > 0)`**; reinsert reduced to insert (no `is_tombstone` row exists) |
| Claim / owner | `claim_snapshot` / `fail_snapshot` / `persist_owned_snapshot_failure` via `control_snapshot_runs` `MERGE` keyed by `snapshot_date` | **Removed**; one minimal `write_snapshot_run` after the 17 barrier |
| `read_final_source_count` / `validate_staging` | Provider metric + 4-column staging validation | **Removed**; staging completeness derived from the staging table itself |
| `control_ingestion_runs` | Per-collection row with run/snapshot/collection/status + 10 counts | **Removed**; no per-collection control write |
| `control_snapshot_runs` | `(snapshot_date, run_id, status, started_at, completed_at)` keyed by `snapshot_date` | `(snapshot_date, run_id, status, started_at, completed_at, counts JSON NULLABLE)` — the `counts` column is provisioned by the `bigquery` stack and written by the Workflows `write_snapshot_run` MERGE |
| Mart barrier | Six marts refreshed in parallel after the 17 barrier | **One `mart_kpi_daily` long-format table** (`snapshot_date, calculated_at, kpi, value`), fed by five KPI computations (`mart_daily_user_evolution.sql`, `mart_daily_team_evolution.sql`, `mart_daily_match_evolution.sql`, `mart_daily_match_snapshot.sql`, `mart_daily_offer_evolution.sql`) concatenated in **one `BEGIN TRANSACTION` / `COMMIT TRANSACTION` barrier** after all 17 parallel results succeed; `mart_match_substitute` removed from the pipeline (see W107-Mart-Consolidation receipt); `mart_daily_feedback_evolution.sql` later replaced by `mart_daily_offer_evolution.sql` (see W107-Mart-KPI-Swap receipt) |
| `collection_config` | Exactly 17 entries, `raw_table_id` only | **Unchanged** |
| Terraform I/O (`variables.tf`, `outputs.tf`, `main.tf` IAM/secret/template/bucket/location) | Per interface table above | **Unchanged** (secret/IAM/template/bucket/location interfaces preserved) |
| Staging retention | Successful staging retained until all 17 + marts complete; failed staging retained for diagnosis | Successful staging cleaned only after the marts barrier; failed staging retained for diagnosis (no automatic expiration) |
| No `terraform test` / `.tftest.hcl` | Forbiden | **Forbiden** (no `.tftest.hcl` was created or referenced) |

#### Frozen contracts for the new design

- Parameterless `main.params: []`; the new design does not change Scheduler body and keeps `{}` after base64 decoding.
- `parallel.concurrency_limit = 5`; the inner `for` iterates over `collection_order` (the same 17-entry deterministic order).
- One unfiltered Dataflow launch per collection (`userOption=NONE`, no `filter`, no `cursor_field`, no second job); terminal `JOB_STATE_DONE` is the only completeness gate.
- One atomic BigQuery smart MERGE per collection, with **`WHEN NOT MATCHED BY SOURCE THEN DELETE`** (unconditional), preceded by the fail-closed guard `ASSERT NOT (staged_row_count = 0 AND previous_raw_count > 0)`; the `deleted_id_count` derivation matches the same unconditional predicate and the final count assertion is `previous_raw_count + inserted_count - deleted_id_count = final_raw_count`.
- Internal staging consistency: `staged_row_count = distinct_id_count`; `COUNTIF(source_id IS NULL OR source_id = '' OR ingested_at IS NULL) = 0`.
- Five KPI computations visit `raw_*` and `MERGE` into the single `mart_kpi_daily` table (`snapshot_date, calculated_at, kpi, value`; idempotency key `(snapshot_date, kpi)`) in one `BEGIN TRANSACTION … COMMIT TRANSACTION` barrier script via `run_query`. The 14 current KPI names: `created_users`, `total_users`, `created_teams`, `total_teams`, `created_matches`, `scheduled_matches`, `pending_matches`, `active_matches`, `played_matches`, `matches_with_result`, `pending_offers`, `matches_with_substitutes`, `matches_with_feedback`, `created_offers`. `mart_match_substitute` (the separate per-match substitute-breakdown table) is removed — its grain (one row per match) never fit the `(date, kpi, value)` shape; R8's "matches with any added substitute" series remains fully satisfied by the `matches_with_substitutes` scalar KPI, which is unaffected by this removal. `submitted_feedback` and `pending_match_requests` were later removed and `created_offers`, `matches_with_feedback`, `matches_with_result`, and `pending_matches` (a rename of `pending_match_requests`, same logic) added — see W107-Mart-KPI-Swap receipt; `mart_daily_feedback_evolution.sql` was deleted and replaced by `mart_daily_offer_evolution.sql`.
- One minimal `write_snapshot_run` `MERGE` keyed by `snapshot_date` after the marts barrier. The MERGE ships as `infra/stg-api/dataflow/sql/write_snapshot_run.sql.tmpl`, loaded via `file()`+`base64encode()` in `workflows/main.tf` and rendered at runtime by the existing `render_sql` subworkflow (the same pattern as every other query), not as an inline Workflows expression. It writes the existing five columns plus a structured `counts JSON` payload (`{parallel_limit, collection_count, marts_refreshed, started_at, completed_at}`) into the `counts` column added by the `bigquery` stack. The `counts` parameter is bound as a `JSON` named parameter.
- Secrets, IAM, dated template, Storage-owned bucket, and Scheduler region are **out of scope** for this envelope; no Scheduler Terraform change, no CD change.

#### Residual gaps

The four residual gaps recorded in the prior revision have been **closed** by the W107-CLEANUP commit (child `3aeb614`). The current production code in `Arzov/stg-infra` matches the new design exactly; no follow-up envelope is pending for these items.

| Gap | Status after W107-CLEANUP |
|---|---|
| Stale SQL files `claim_snapshot.sql.tmpl`, `fail_snapshot.sql.tmpl`, `validate_staging.sql.tmpl`, `complete_snapshot.sql.tmpl` remain on disk | **Removed.** The four files are deleted from the repository tree. |
| `control_ingestion_runs` Terraform-managed table remains | **Removed.** `local.control_schemas` now contains only `control_snapshot_runs`; `google_bigquery_table.control` therefore provisions only `control_snapshot_runs`. |
| `control_snapshot_runs` schema lacks `counts` column | **Resolved.** The schema now declares `counts JSON NULLABLE`; the Workflows `write_snapshot_run` MERGE writes the column through a `JSON` named parameter. |
| W107-W/W107-WC envelopes and the old §2 narrative still describe the prior design | **Recorded as historical contract.** The supersession section remains the canonical contract; the older W107-W/W107-WC narrative is preserved only as the prior human-approved record and is not authoritative for any current implementation. |

#### Removed symbols (deleted in W107-CLEANUP)

The following symbols are removed from the production tree by the W107-CLEANUP commit. The central spec, the central gitlink, the `bigquery` Terraform, and the Workflows template no longer reference any of them.

| Symbol | Removed from |
|---|---|
| `claim_snapshot.sql.tmpl` | `infra/stg-api/dataflow/sql/claim_snapshot.sql.tmpl` (deleted) |
| `fail_snapshot.sql.tmpl` | `infra/stg-api/dataflow/sql/fail_snapshot.sql.tmpl` (deleted) |
| `validate_staging.sql.tmpl` | `infra/stg-api/dataflow/sql/validate_staging.sql.tmpl` (deleted) |
| `complete_snapshot.sql.tmpl` | `infra/stg-api/dataflow/sql/complete_snapshot.sql.tmpl` (deleted) |
| `control_ingestion_runs` | `infra/stg-api/bigquery/main.tf` `local.control_schemas` (removed); `google_bigquery_table.control["control_ingestion_runs"]` is no longer provisioned |
| `read_final_source_count` | Never present in the current orchestration; listed for completeness |
| `persist_owned_snapshot_failure` | Never present in the current orchestration; listed for completeness |
| `fail_claim` | Never present in the current orchestration; listed for completeness |
| `decode_secret_payload`, `fail_secret_decode`, `clear_secret_payload`, `secure_decode` | Never present in the current orchestration; listed for completeness |
| Provider metric path (`getMetrics`, `metric_name`, `metric_origin`, `metric_context`, `metric_time`, `metric_result`, `metric_payload`, `metric_context_key`, `metric_context_value`, `JobMetrics`, `ElementCount`) | Never present in the current orchestration; the completeness gate is `JOB_STATE_DONE` plus internal staging consistency only |

The labels `fail_collection`, `fail_snapshot_apply`, `fail_snapshot_write`, `propagate_safe_stage`, and `ingest_collection` remain in the Workflows template as internal step names; they are not orphan references to the deleted symbols.

#### Evidence

- Validation level: `V1` static.
- Expression-neutralized YAML parse of `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` (Ruby `YAML.safe_load`): `OK` keys = `main, ingest_one_collection, launch_and_poll_dataflow, render_sql, run_query`; `main.params = []`; `parallel.limit = 4`; `metric_tokens = 0`; `BEGIN_TXN = 1`, `COMMIT_TXN = 1`.
- Provider compile, plan/apply, CD, and data evidence remain the W107-G **human/provider** gate; the new design does not move any of it to agent execution.
- No `.tftest.hcl` was created or referenced; no Terraform test files were added.
- No `terraform`, `terraform test`, `gcloud`, `gh workflow run`, Mongo, BigQuery, Dataflow, Stackdriver, or GitHub lifecycle mutation was performed by this envelope.
