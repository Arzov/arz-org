# Specification — MongoDB to BigQuery Analytics Pipeline

Slug: `stg-107-mongo-bigquery-dataflow`
Central work: `Arzov/arz-org#107`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CTO | in-progress |
| §3 Evidence | CTO | in-progress — static and human provider evidence planned |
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
- [ ] AC2: Static source review and later human provider receipts prove full backfill and daily incremental selection, overlap, tuple ordering, idempotent merge, watermark commit, retry, and replay behavior.
- [ ] AC3: Daily reconciliation detects source IDs missing from MongoDB, emits idempotent tombstones, and retains historical analytical snapshots without mutating MongoDB.
- [ ] AC4: Schema drift preserves every BSON field in raw JSON, quarantines records that cannot be encoded, blocks watermark advancement on incomplete collection runs, and does not silently drop fields.
- [ ] AC5: Mart SQL produces the approved daily UTC user, team, pending-request, pending-offer, played-match, active-match, and substitute-match series from non-tombstoned raw records.
- [ ] AC6: Dataflow, Workflows, and Scheduler identities and IAM are least privilege; no credential or concrete principal value is committed or invented.
- [ ] AC7: Scheduler invokes the workflow at `0 3 * * *` in `UTC`; the workflow sequences ingestion, reconciliation, mart transformation, and atomic control updates with observable failure state.
- [ ] AC8: Terraform paths, state prefixes, cross-stack variables/outputs, and CD jobs preserve the current `stg-infra` conventions and global deployment contract.
- [ ] AC9: Fresh human Terraform plan/apply, CD, and controlled provider-run evidence cover the implementation.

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
      → launch dated Google-managed MongoDB→BigQuery Flex Template
      → Mongo read with read-only credential
      → append whole-document JSON to a run-scoped staging table
      → BigQuery SQL validates and MERGEs the normalized raw envelope
      → launch a second unfiltered managed-template job for full source-ID reconciliation
      → tombstone MERGE
      → commit run + tuple watermark only after collection success
  → run mart BigQuery SQL
  → mark orchestration success

Manual authorized execution(mode = full|replay)
  → same workflow and merge path; no separate write algorithm
```

| Concern | Contract |
|---|---|
| Template | Google-provided batch Flex Template at `gs://dataflow-templates-${region}/${dataflow_template_version}/flex/MongoDB_to_BigQuery`; `dataflow_template_version` is a required dated release such as the provider's `YYYY-MM-DD-NN_RCNN` form and validation rejects `latest`. |
| Template mode | One job per collection · `userOption=NONE` · required parameters `mongoDbUri`, `database`, `collection`, `outputTableSpec` · optional BSON `filter` for incremental bounds. |
| Staging | Workflow creates a run-scoped BigQuery table with managed-template output fields `id STRING`, `source_data STRING`, and `timestamp TIMESTAMP`; the template appends there, never directly to protected `raw_*`. |
| Source read | MongoDB secondary-preferred read where supported · exact database and collection allowlist · no write privilege. |
| Connectivity | Follow the legacy direct Atlas→Dataflow connector pattern, adapted to current Atlas/GCP networking and least privilege; no proxy, API application change, or Mongo write path. |
| Secret | Workflows Terraform creates Secret Manager metadata/IAM only. The existing Workflows action composes and publishes the URI after apply; Workflow resolves `versions/latest` at runtime and passes it as the required managed-template `mongoDbUri` launch parameter. Source, Terraform state/plan, outputs, summaries, artifacts, command arguments, and logs never carry the URI. |
| Envelope | Post-template SQL maps `id` to `source_id`, extracts the configured source cursor timestamp from `source_data`, uses template `timestamp` as `ingested_at`, adds `run_id` and `is_tombstone=false`, and parses lossless whole-document JSON into `payload`. |
| Merge | Stage by `run_id`; deduplicate each `source_id` to maximum `(source_updated_at, source_id)`; `MERGE` target by `source_id`; update only when incoming timestamp is newer or timestamps are equal and incoming `source_id >= target.source_id`. Use explicit scalar predicates because BigQuery does not support relational `STRUCT` tuple comparison. |
| Watermark | One row per collection; maximum successfully merged `(updatedAt, _id)`; advance only after merge, reconciliation, counts, and run record complete. |
| Restriction | Raw payload includes sensitive source fields; only pipeline identities receive raw/control access. Marts never expose payload or direct identifiers. |

### Backfill, Incremental, Delete, Replay, and Drift Semantics

| Mode / event | Required behavior |
|---|---|
| Full | Launch the managed template without a source filter into an empty run-scoped staging table · SQL validates/deduplicates `(T, _id)` and merges · reconcile all source IDs · write initial watermark only after complete success. |
| Incremental | Let cursor field `T` be `updatedAt`, except `T=createdAt` for append-only `refresh_tokens`; build an escaped BSON `filter` for the 24-hour lower bound and run upper bound, then SQL orders/deduplicates `(T ASC, _id ASC)` before merge. The managed template itself does not implement tuple watermarks. |
| Concurrent writes | Upper bound captured at run start; query through that bound · next run overlap recovers writes racing the boundary · tuple ordering resolves equal timestamps. |
| Retry | Same `run_id` may retry failed stages; merge and tombstone keys are idempotent · failed runs never advance watermark. |
| Replay | Operator supplies collection plus UTC lower/upper bounds and a new `run_id`; same merge path; watermark advances only if replay is contiguous and newer, otherwise remains unchanged. |
| Delete | Daily full source-ID scan anti-joins current non-tombstoned raw IDs; missing IDs merge `is_tombstone=true`, append `control_tombstones`, and never erase payload/control/mart history. Reappearance clears current raw tombstone through normal merge. |
| Count reconciliation | Record source selected, staged, merged, quarantined, current source-ID, target-active-ID, and tombstone counts; any unexplained mismatch fails the collection. No alert threshold is invented. |
| Additive drift | Lossless payload accepts new fields automatically; observed field-path/type profile is recorded for review; marts remain explicit and unchanged. |
| Incompatible drift | Managed-template job failure, malformed `source_data`, missing `_id`, missing/invalid configured cursor timestamp, or mart-required type conflict preserves the restricted staging table as quarantine evidence and fails the collection; no watermark advancement. |
| Extra collection | Inventory mismatch fails closed and requires a planned raw-table/allowlist change; no inferred ingestion. |

Failed staging tables remain restricted, run-scoped quarantine evidence until the authorized operational cleanup policy removes them; successful staging tables are deleted only after merge, reconciliation, mart completion, and watermark commit. They are never dashboard or mart sources.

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
| Dataflow worker | Dataflow worker · object access on the existing Storage-owned stg-api bucket · project `roles/bigquery.jobUser` · dataset `stg_api` `roles/bigquery.dataEditor` · no Secret Manager access. |
| Workflow | Access the exact Terraform-owned Mongo URI secret · launch/inspect Dataflow jobs · act as the exact worker service account · project `roles/bigquery.jobUser` · dataset `stg_api` `roles/bigquery.dataEditor` · logging writer. |
| Scheduler | Project `roles/workflows.invoker` for its dedicated service account because the configured provider rejects workflow-level IAM resource `google_workflows_workflow_iam_member`; the Scheduler job URI and retained preconditions still target the exact analytics Workflow. No Mongo, Dataflow worker, storage, secret, or BigQuery data access. Accepted DEV residual: this service account can invoke every Workflow in the DEV project. |
| Terraform CD | Existing environment-scoped GCP deployment identity provisions the secret metadata/IAM and receives exact-secret `roles/secretmanager.secretVersionAdder`; its credential and composed Mongo URI are never output, committed, summarized, or stored in Terraform state. |
| Mongo | Read-only database user through the approved direct Atlas→Dataflow connectivity pattern; username/password come from existing GitHub environment secrets, host comes from the Mongo job output, and the composed URI is published only as a Secret Manager version; no Atlas admin or write role. |

Human-approved simplification accepts broader editor access within the dedicated technical dataset `stg_api` for the two pipeline identities. It does not grant project-wide BigQuery data editing, dashboard access, or access to another dataset; #111 owns future dashboard viewer IAM.

### Terraform Paths, State, and Cross-Stack Inputs

| Component | Path · backend prefix | Owns |
|---|---|---|
| Storage | `infra/stg-api/storage/**` · `stg-api/storage` | Sole lifecycle owner of the existing stg-api bucket and authoritative `bucket_name`/`bucket_url` outputs; #107 changes no Storage Terraform resource. |
| Dataflow | `infra/stg-api/dataflow/**` · `stg-api/dataflow` | Dataflow/Storage APIs · worker identity · data-read of the Storage-owned bucket · additive worker object IAM · project BigQuery job permission · dataset `stg_api` editor member · managed-template path/version and temp/staging outputs. No bucket lifecycle or Secret Manager. |
| Workflows | `infra/stg-api/workflows/**` · `stg-api/workflows` | Secret metadata · Workflow exact-secret access · Terraform CD exact-secret version publication · Workflow definition/identity · exact worker impersonation · project BigQuery job permission · dataset `stg_api` editor member · orchestration and Scheduler outputs. Terraform owns no secret version/payload; no custom role, table IAM, or runtime IAM mutation. |
| Scheduler | `infra/stg-api/scheduler/**` · `stg-api/scheduler` | Scheduler API/job · invoker identity/IAM · `0 3 * * *` and `UTC`. |

- Cross-stack values use action/job outputs passed directly through global CD; no `terraform_remote_state`, shared state, or copied bucket environment variable.
- Required values remain variables: project ID, region, dataset/table IDs, dated managed-template version, Mongo database, Mongo URI secret ID, workflow name/URI, service-account IDs, Storage-owned bucket name, worker limits, and collection/cursor configuration.
- No concrete secret, URI, project, service-account email, member, or credential value is invented in code or this plan.
- #108 `infra/stg-api/bigquery` remains dataset/table lifecycle owner. #107 adds only two additive dataset IAM members; it does not move, duplicate, replace, or own #108 tables.
- Storage state remains the only bucket lifecycle state. Dataflow may use `data "google_storage_bucket"` to resolve the passed name and `google_storage_bucket_iam_member` for the exact worker only; it must not declare, import, move, or destroy a bucket.

### CD Integration

1. Update the existing Storage action to expose `bucket_name`; retain the three local component actions at `.github/actions/cd/stg-api/deploy-{dataflow,workflows,scheduler}/action.yml`.
2. Add normal global-CD jobs gated by `inputs.mongo_state_migration == false`.
3. Expose Storage action/job `bucket_name`; deploy Dataflow after Storage and BigQuery and pass that output as its required `storage_bucket_name` input.
4. Deploy Workflows after MongoDB, Dataflow, and BigQuery; pass Mongo username/password GitHub secrets and Mongo `mongo_host` output into the existing Workflows action, then publish the URI version inside that action after Terraform apply.
5. Keep secret publication inside `.github/actions/cd/stg-api/deploy-workflows/action.yml`; do not add a job, workflow, Terraform secret version, file artifact, or output carrying the URI.
6. Preserve Server after MongoDB and Storage; preserve existing MongoDB, Storage, BigQuery, Maps, and Play Store behavior.
7. Preserve migration-only behavior when `mongo_state_migration == true`; do not remove it while future PRD migration remains pending.
8. Require saved-plan apply in each affected Terraform action and summarize only non-sensitive outputs.
9. Update `stg-infra/README.md` component, validation, DAG, configuration-name, one-bucket/secret ownership, and manual-dispatch documentation without changing the manual-only trigger.

The same Workflow is the sole orchestration entrypoint: an authorized operator invokes it manually for DEV validation with an explicit mode and bounds, while Cloud Scheduler invokes incremental mode daily at `0 3 * * *` in `UTC`. Any manual PRD Workflow execution requires separate exact human authorization naming the environment, mode, and bounds.

### Exact Declarative Interface

| Stack | Terraform resources |
|---|---|
| Storage | Existing `google_storage_bucket.storage`; existing Terraform outputs `bucket_name` and `bucket_url`; no #107 Terraform resource change |
| Dataflow | `google_project_service.dataflow` · `google_project_service.storage` · `google_service_account.worker` · `data.google_storage_bucket.storage` · worker `roles/dataflow.worker` and project `roles/bigquery.jobUser` · `google_bigquery_dataset_iam_member.worker_data_editor` on `stg_api` · additive Storage-bucket worker member; no `google_storage_bucket` resource |
| Workflows | `google_project_service.workflows` · `google_project_service.secret_manager` · `google_secret_manager_secret.mongo_uri` · `google_service_account.workflow` · Workflow exact-secret accessor · Terraform CD exact-secret `roles/secretmanager.secretVersionAdder` · `google_workflows_workflow.mongo_analytics` with explicit `deletion_protection=false` · exact worker `roles/iam.serviceAccountUser` · Dataflow launch/inspect · project `roles/bigquery.jobUser` · `google_bigquery_dataset_iam_member.workflow_data_editor` on `stg_api` · logging IAM; no Terraform secret version/custom role/table IAM |
| Scheduler | `google_project_service.scheduler` · `google_service_account.scheduler` · additive `google_project_iam_member.workflow_invoker` with project `roles/workflows.invoker` · `google_cloud_scheduler_job.mongo_analytics` with exact URI preconditions |

| Stack | Exact variables |
|---|---|
| Dataflow | `project_id` · `region` · `dataflow_template_version` · `worker_service_account_id` · `storage_bucket_name` |
| Workflows | `project_id` · `region` · `bigquery_location` · `dataset_id` · `mongo_database` · `mongo_uri_secret_id` · `workflow_service_account_id` · `secret_publisher_service_account_email` · `dataflow_template_path` · `dataflow_worker_service_account_email` · `dataflow_worker_service_account_name` · `dataflow_temp_location` · `dataflow_staging_location` · `dataflow_max_workers` · `collection_config` |
| Scheduler | `project_id` · `scheduler_region` · `workflow_name` · `workflow_execution_uri` · `scheduler_service_account_id` · `schedule` · `time_zone` |

| Stack | Exact outputs |
|---|---|
| Storage action/job | `bucket_name` passed from existing Terraform output; `bucket_url` remains a Terraform/summary output and is not required by Dataflow |
| Dataflow | `dataflow_template_path` · `worker_service_account_email` · `worker_service_account_name` · `temp_location` · `staging_location`; no bucket lifecycle output |
| Workflows | `workflow_name` · `workflow_execution_uri` · `workflow_service_account_email` · `workflow_service_account_name` · `mongo_database` · `mongo_uri_secret_id`; database/secret ID are non-sensitive metadata consumed by the same deploy action |
| Scheduler | `scheduler_job_name` · `scheduler_service_account_email` |

| CD component | Environment configuration names |
|---|---|
| Shared | Existing `TERRAFORM_GCS_BUCKET_NAME` · existing secret `TERRAFORM_GCP_SERVICE_ACCOUNT` |
| Dataflow | `STG_API_DATAFLOW_GCP_PROJECT_ID` · `STG_API_DATAFLOW_REGION` · `STG_API_DATAFLOW_TEMPLATE_VERSION` · Storage `bucket_name` job output passed as non-secret action input |
| Workflows | `STG_API_WORKFLOWS_GCP_PROJECT_ID` · `STG_API_WORKFLOWS_REGION` · existing BigQuery variable `STG_API_BIGQUERY_GCP_LOCATION` · existing secrets `STG_API_MONGO_ATLAS_DB_USER`/`STG_API_MONGO_ATLAS_DB_PASSWORD` · Mongo `mongo_host` job output · cross-stack Dataflow outputs |
| Scheduler | `STG_API_SCHEDULER_GCP_PROJECT_ID` · `STG_API_SCHEDULER_REGION` · Workflow execution URI passed as a non-secret variable |

- `collection_config` is the exact 17-entry map from §2 inventory; each entry contains `collection`, `raw_table_id`, and `cursor_field` only.
- Defaults permitted only for `worker_service_account_id="stg-api-dataflow-worker"`, `dataset_id="stg_api"`, `mongo_database="stg-api"`, `mongo_uri_secret_id="stg-api-mongo-uri"`, `workflow_service_account_id="stg-api-analytics-workflow"`, `dataflow_max_workers=4`, `scheduler_service_account_id="stg-api-analytics-scheduler"`, `schedule="0 3 * * *"`, and `time_zone="UTC"`. Global CD does not map GitHub environment variables for the Dataflow worker ID, five Workflow defaults, or three Scheduler defaults; direct Terraform callers retain override capability. Other environment/provider identities and the dated template version have no invented concrete default.

### Mongo URI Secret Publication

| Concern | Contract |
|---|---|
| Terraform | Create `google_secret_manager_secret.mongo_uri` with `secret_id=var.mongo_uri_secret_id` and automatic replication · bind Workflow `roles/secretmanager.secretAccessor` to that resource · bind `var.secret_publisher_service_account_email` exact-secret `roles/secretmanager.secretVersionAdder` · never declare `google_secret_manager_secret_version` or a payload variable/output. |
| Publisher identity | Existing `TERRAFORM_GCP_SERVICE_ACCOUNT` JSON input; action extracts `.client_email` with `jq -er`, validates a service-account email, and passes only that non-secret email to Terraform as `secret_publisher_service_account_email`. The extraction step never prints or creates another persisted copy of the JSON; the existing auth action retains ownership of its runner-temporary credential-file lifecycle. |
| Action inputs | Required `mongo_username` · `mongo_password` · `mongo_host` in existing `deploy-workflows`; global Workflows job passes existing GitHub secrets `STG_API_MONGO_ATLAS_DB_USER`/`STG_API_MONGO_ATLAS_DB_PASSWORD` and `needs.deploy-stg-api-mongo.outputs.mongo_host`. |
| GCP CLI | Existing action authentication remains first · add `google-github-actions/setup-gcloud@v2` before publication because no setup-gcloud step currently exists · use that authenticated context after Terraform apply. |
| URI construction | Reject empty values; require DNS-label host `^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*$` with no scheme, userinfo, slash, query, port, whitespace, empty label, or leading/trailing hyphen · URL-encode username, password, and Terraform-output database independently by stdin with `printf '%s' "$value" \| jq -sRr @uri` · compose `mongodb+srv://{user}:{password}@{host}/{database}?retryWrites=true&w=majority`. |
| Secret hygiene | Run `set -euo pipefail`, never `set -x` · mask encoded username/password and full URI before use · keep values in step-local shell variables · never write URI/components to `$GITHUB_ENV`, `$GITHUB_OUTPUT`, files, artifacts, summaries, Terraform variables/state, or command arguments · publish by stdin and suppress normal stdout. |
| Version semantics | `gcloud secrets versions add "$secret_id" --project="$project_id" --data-file=- --quiet`; Secret Manager versions are immutable and every successful normal CD run appends one enabled version, which becomes `latest`. Equivalent duplicate versions on rerun are accepted; payload deduplication is rejected because it would require payload read access. |
| Failure/idempotency | Terraform apply completes metadata/IAM before publication. if publication fails → Workflows job fails; infrastructure may already converge but no success receipt is emitted. Rerun safely re-applies Terraform and appends a new version; an ambiguous post-request failure may produce an equivalent duplicate version. Never disable/destroy previous versions automatically. |

Exact publisher-principal extraction before Terraform plan:

```bash
set -euo pipefail
publisher_email="$(printf '%s' "$TERRAFORM_CREDENTIALS_JSON" | jq -er '
  .client_email
  | select(type == "string")
  | select(test("^[a-z][a-z0-9-]{4,28}[a-z0-9]@[a-z][a-z0-9-]{4,28}[a-z0-9]\\.iam\\.gserviceaccount\\.com$"))
')"
printf 'publisher_service_account_email=%s\n' "$publisher_email" >> "$GITHUB_OUTPUT"
```

- Step environment: `TERRAFORM_CREDENTIALS_JSON: ${{ inputs.terraform_gcp_service_account }}`.
- Terraform plan adds only `-var="secret_publisher_service_account_email=${{ steps.publisher_identity.outputs.publisher_service_account_email }}"`.
- The extracted email is non-sensitive; credentials JSON is never a shell command argument, output, action-created artifact, summary, or log value. The existing auth action may create its documented runner-temporary credentials file for ADC and cleans it in post-action handling.

Exact Workflows action order:

1. `google-github-actions/auth@v2`.
2. `google-github-actions/setup-gcloud@v2`.
3. Terraform setup/init.
4. Extract publisher service-account email.
5. Saved Terraform plan/apply.
6. Read `mongo_database` and `mongo_uri_secret_id` directly from non-sensitive Terraform outputs while constructing and publishing one secret version by stdin.
7. Emit the existing non-sensitive Workflow outputs to the composite-action interface.
8. Emit only existing sanitized Workflow summary fields; never summarize secret/version/credentials/host.

Exact publication step:

```bash
set -euo pipefail
set +x

test -n "$MONGO_USERNAME"
test -n "$MONGO_PASSWORD"
[[ "$MONGO_USERNAME" != *$'\n'* && "$MONGO_USERNAME" != *$'\r'* ]]
[[ "$MONGO_PASSWORD" != *$'\n'* && "$MONGO_PASSWORD" != *$'\r'* ]]
if ! [[ "$MONGO_HOST" =~ ^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$ ]]; then
  echo "MongoDB host must be a DNS hostname without a scheme, port, path, query, or user information." >&2
  exit 1
fi

echo "::add-mask::${MONGO_USERNAME}"
echo "::add-mask::${MONGO_PASSWORD}"
encoded_username="$(printf '%s' "$MONGO_USERNAME" | jq -sRr @uri)"
encoded_password="$(printf '%s' "$MONGO_PASSWORD" | jq -sRr @uri)"
encoded_database="$(terraform output -raw mongo_database | jq -sRr @uri)"
secret_id="$(terraform output -raw mongo_uri_secret_id)"
mongo_uri="mongodb+srv://${encoded_username}:${encoded_password}@${MONGO_HOST}/${encoded_database}?retryWrites=true&w=majority"

echo "::add-mask::${encoded_username}"
echo "::add-mask::${encoded_password}"
echo "::add-mask::${mongo_uri}"
printf '%s' "$mongo_uri" | gcloud secrets versions add "$secret_id" \
  --project='${{ env.STG_API_WORKFLOWS_GCP_PROJECT_ID }}' \
  --data-file=- \
  --quiet >/dev/null
unset mongo_uri encoded_username encoded_password encoded_database secret_id
```

### Declarative SQL Rendering Correction

Human provider evidence on 2026-08-13 proves that `google_workflows_workflow.mongo_analytics` does not compile: Google Workflows reports `Unterminated expression` beginning where the Terraform-injected `create_staging_sql` text starts with `-- Parameters substituted by orchestration...`. Secret metadata and IAM converged before Workflow creation failed.

| Finding | Contract |
|---|---|
| Root cause | Google Workflows limits each expression to 400 characters. Current `mongo_analytics.yaml.tmpl` embeds complete SQL strings inside deeply nested `text.replace_all(...)` expressions, so the resulting Workflows expressions exceed the documented parser limit. YAML parsing cannot detect this provider-language failure. Literal SQL `${...}` placeholders are also unsafe to expose directly in rendered Workflow source because Terraform and Workflows both use that delimiter. |
| Exact affected current sites | SQL replacement chains: lines 222 (`create_ingestion_staging`), 243 (`merge_raw`), 248 (`create_reconciliation_staging`), 269 (`reconcile_tombstones`), 279 (`commit_sql` success), 280–281 (both cleanup statements), and 507 (`failed_sql`). Other long inline SQL expressions at lines 198 (`query_watermark`), 213 (`determine_replay_contiguity`), 274 (`calculate_counts_and_cursor`), and 471 (`query_observed_counts`) must move through the same renderer rather than becoming the next compile failure. Nested run-ID normalization at lines 183 and 465 must become one bounded regex replacement or sequential assignments so no nested `text.replace_all` chain remains. Line numbers identify child commit `638dd7e7786bf6363ed1af29a1a250587f037d3a` and may shift during correction. |
| Terraform boundary | `main.tf` reads every orchestration SQL template and passes `base64encode(file(...))` values into `templatefile`. `main.initialize` stores each encoded dynamic template exactly once as static scalar data and threads only those variables through subworkflow arguments; do not duplicate long base64 literals at call sites. Base64 is source transport only: it prevents SQL `${...}` tokens from entering Terraform/Workflows source syntax and is decoded inside Workflows. Terraform still owns no runtime data or secret payload. |
| Renderer interface | Add one `render_sql` subworkflow with `params: [template_b64, replacements]`. It decodes once with bounded `text.decode(base64.decode(template_b64))`, iterates an ordered replacement list, applies exactly one bounded `text.replace_all(rendered_sql, "$" + "{" + replacement.name + "}", replacement.value)` per iteration, and returns the final string. Every replacement value is a string before the call. Use an ordered list, never map iteration, because replacement order is contractual. |
| Literal-data rule | SQL templates retain literal `${name}` placeholders. Encoded templates are static YAML data, decoded only at runtime, and are never evaluated as Workflows expressions. Replacement targets are constructed at runtime from `replacement.name`; no YAML scalar contains a standalone literal `${name}` target. Rendered SQL is passed only as `run_query.sql`, never logged, summarized, emitted, or reparsed as Workflow source. |
| Expression bound | No individual Workflows expression may exceed 400 characters. No SQL body may be concatenated or nested into an expression. Each call builds a short replacement list and calls `render_sql`; the renderer performs one replacement per loop step. Base64 does not waive provider limits: rendered source must remain ≤128 KB, each resulting SQL string ≤256 KB, and aggregate execution variables/arguments ≤512 KB. |
| SQL inventory | Existing templates: create staging, merge raw, reconcile tombstones, commit ingestion success/failure, and cleanup. Add declarative templates for watermark read, replay contiguity, counts/cursor, and failed-run observed counts so all SQL follows one transport/rendering path. Mart SQL remains parameterized static data because it is not dynamically replaced; encode/decode it too only if required to keep literal content outside expression syntax and the source-size budget remains valid. |
| Replacement safety | Preserve existing validated/allowlisted identifiers and values exactly; do not change SQL quoting, predicates, transaction order, watermark/tombstone semantics, success/failure counts, staging retention, or cleanup timing. Replacement names must match the template inventory exactly. No generic user-supplied template, placeholder name, or replacement list enters the Workflow. |
| Partial-apply convergence | Human evidence says secret metadata, Workflow accessor IAM, and Terraform-CD version-adder IAM succeeded before Workflow compilation failed. The publication action did not run because Terraform apply failed, so no secret version is evidenced. The next Workflows plan should retain those three converged resources as no-op and propose creation of `google_workflows_workflow.mongo_analytics`; it must never propose a Terraform secret version. If it proposes secret recreation/replacement or the provider returns 409, stop for state/identity reconciliation rather than applying, importing, deleting, or recreating. After a successful Workflow apply, the existing action proceeds to publish one enabled URI version by stdin; an IAM-propagation publication failure leaves infrastructure converged and is handled by a later authorized rerun under the accepted duplicate-version semantics. |
| Follow-up compiler receipt | Human-supplied provider compilation of child `13cea3664ddad95fc0501ad7da5c31dc643b010f` advanced past the original injected-SQL parser failure, then rejected the failed-pending-commit inline map expression in `list.concat(pending_commits, {"run_id":...})`. Workflow creation and URI publication still did not complete; previously converged secret metadata/IAM remain the supplied partial-success boundary. The correction defines `failed_commit` as an ordinary YAML map assignment and then evaluates only `list.concat(pending_commits, failed_commit)`. Inline map expressions are forbidden throughout the Workflow source. |
| Parameter-default compiler receipt | Human-supplied provider compilation of child `a08ed2acaef767acb185827f83c4396b0320f29f` returned exactly `default value for parameter 'query_parameters' must be a literal`. Cause: `run_query` declared the list default `query_parameters: []`, which the provider compiler does not accept as a supported parameter-default literal. Correction: make `query_parameters` required and pass it explicitly at every call; 12 non-mart calls pass `[]`, while the existing mart call retains its four named parameters. Audit every subworkflow signature and permit only the three existing scalar numeric zero defaults on failed-run counts. |
| Fallback | Base64 transport is approved because it removes delimiter ambiguity and keeps SQL out of expressions. Do not fall back to nested calls, multiline expressions, external files fetched at runtime, custom code, scripts, or provider-side runtime templating. If the rendered source exceeds 128 KB, stop and return to CTO planning rather than compressing, splitting deployment ownership, or weakening SQL behavior. |

Exact renderer shape:

```yaml
render_sql:
  params: [template_b64, replacements]
  steps:
    - decode_template:
        assign:
          - rendered_sql: $${text.decode(base64.decode(template_b64))}
    - apply_replacements:
        for:
          value: replacement
          in: $${replacements}
          steps:
            - replace_placeholder:
                assign:
                  - rendered_sql: $${text.replace_all(rendered_sql, "$" + "{" + replacement.name + "}", replacement.value)}
    - return_rendered_sql:
        return: $${rendered_sql}
```

Each SQL call follows this interface and passes the renderer result to the existing `run_query` subworkflow:

```yaml
- render_create_ingestion_staging:
    call: render_sql
    args:
      template_b64: ${jsonencode(create_staging_sql_b64)}
      replacements:
        - name: "project_id"
          value: $${project_id}
        - name: "dataset_id"
          value: $${dataset_id}
        - name: "staging_table_id"
          value: $${ingestion_table}
    result: create_ingestion_staging_sql
- create_ingestion_staging:
    call: run_query
    args:
      project_id: $${project_id}
      sql: $${create_ingestion_staging_sql}
```

Required replacement inventories:

| SQL path | Ordered replacement names |
|---|---|
| Create ingestion/reconciliation staging | `project_id`, `dataset_id`, `staging_table_id` |
| Merge raw | `project_id`, `dataset_id`, `staging_table_id`, `raw_table_id`, `cursor_field`, `run_id` |
| Reconcile tombstones | `project_id`, `dataset_id`, `reconciliation_staging_table_id`, `raw_table_id`, `collection`, `run_id`, `run_at` |
| Commit success/failure | `project_id`, `dataset_id` only; all runtime scalars are named query parameters |
| Cleanup ingestion/reconciliation | `project_id`, `dataset_id`, `staging_table_id` |
| Watermark read | `project_id`, `dataset_id`, `collection` |
| Replay contiguity | `project_id`, `dataset_id`, `collection`, `lower_bound`, `upper_bound` |
| Counts/cursor | `project_id`, `dataset_id`, `ingestion_table_id`, `raw_table_id`, `reconciliation_staging_table_id`, `run_id`, `collection` |
| Failed-run observed counts | `project_id`, `dataset_id`, `ingestion_table_id`, `raw_table_id`, `run_id`, `collection` |

Template argument flow is explicit: `main` passes the create/merge/reconcile/commit/cleanup/watermark/replay/count templates into `ingest_one_collection`; it passes the failed-count template into `observe_failed_run_counts`; and it passes the commit template through `record_failed_pending_runs` into `record_failed_run`. No subworkflow reads parent scope implicitly, embeds a duplicate template literal, or fetches SQL externally.

Commit success and failure use the same ordered typed named-parameter inventory: `run_id STRING`, `collection STRING`, `started_at TIMESTAMP`, `completed_at TIMESTAMP`, `extracted_count INT64`, `ingested_count INT64`, `tombstone_count INT64`, `error_count INT64`, `source_updated_at TIMESTAMP`, `source_id STRING`, `run_succeeded BOOL`, and `advance_watermark BOOL`. Failure binds `error_count=1`, a nullable timestamp represented by an empty `parameterValue` object, empty source ID, and both Booleans false; assertions permit that failed tuple and the constant-row guard emits no watermark source row.

Official constraints: [Workflows expressions](https://cloud.google.com/workflows/docs/reference/syntax/expressions) · [Workflows quotas and limits](https://cloud.google.com/workflows/quotas#resource_limits) · [`text.replace_all`](https://cloud.google.com/workflows/docs/reference/stdlib/text/replace_all) · [`base64.decode`](https://cloud.google.com/workflows/docs/reference/stdlib/base64/decode) · [`text.decode`](https://cloud.google.com/workflows/docs/reference/stdlib/text/decode) · [Terraform escaping for Workflows](https://cloud.google.com/workflows/docs/create-workflow-terraform#define_and_deploy_a_workflow).

### Legacy Reference Disposition

| Legacy pattern | Decision |
|---|---|
| APIs for Dataflow, BigQuery, Workflows, Scheduler | Reuse only the required API-enablement intent in the owning stacks. |
| `latest/flex/MongoDB_to_BigQuery` | Keep the Google-managed template family but reject `latest`; require `gs://dataflow-templates-${region}/${dataflow_template_version}/flex/MongoDB_to_BigQuery` with a dated version variable. |
| Timestamp-only `_migration_watermarks` | Reject; #108 tuple control table is authoritative. |
| BigQuery data editor scope | Adopt dataset `stg_api` `roles/bigquery.dataEditor` for Dataflow worker and Workflow only; reject project-wide data editor. |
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
| Managed template is Beta | Human-approved managed option; pin a dated release, capture the exact provider path in every run, and stop on incompatible provider behavior. |
| Template writes append-only native output | Never target protected `raw_*`; write `id/source_data/timestamp` to run-scoped staging and enforce envelope/idempotency in BigQuery SQL. |
| Template filter has no tuple-order guarantee | Filter only bounds the batch; post-template SQL validates, orders, and deduplicates `(T, _id)` before raw merge and watermark movement. |
| No ID-only projection | Daily deletion reconciliation requires a second unfiltered managed-template read of each collection; isolate its staging tables, retain only IDs in reconciliation SQL, and record source count/cost/duration. |
| Secret launch parameter | Workflow fetches the exact secret version at runtime; sanitize Workflow/Dataflow logs and receipts and never persist the URI in Terraform state or source. |
| Secret delivery limitation | The managed template requires `mongoDbUri` as a launch parameter and does not accept a Secret Manager identifier; human provider evidence must prove the URI is not exposed in Workflow/Dataflow execution metadata or logs. if exposure cannot be prevented → stop and return to Planning. |
| Credential encoding | Username/password may contain reserved URI characters. Encode each credential component and database independently before URI composition; do not encode the host or the entire URI. Reject empty/line-break credentials and any host containing scheme, userinfo, path, query, port, or whitespace. |
| Secret version accumulation | Every successful normal CD run appends an immutable enabled version and moves `latest`; equivalent duplicate versions are accepted to avoid granting payload read access. Version retention/disable/destroy is a separate human-approved lifecycle concern. |
| Secret metadata convergence | Expected next plan creates `stg-api-mongo-uri` metadata and exact IAM if absent. if the secret already exists outside Workflows state → apply may return 409; stop and require separately authorized import after verifying project/secret identity. Never delete/recreate the secret to resolve ownership. Prior partial apply does not prove metadata/state presence. |
| Prior Workflows secret 404 | Human evidence: prior apply reached the exact-secret IAM member while `stg-api-mongo-uri` metadata did not exist and returned 404. The corrected explicit `google_secret_manager_secret.mongo_uri` reference orders metadata before both IAM members. Next plan should create secret metadata, Workflow accessor, and CD version-adder; next apply should converge those resources before the action publishes the first version. The 404 does not prove any secret/IAM state record exists. |
| Publisher permission | Terraform CD service account needs exact-secret `secretmanager.versions.add`, delivered by `roles/secretmanager.secretVersionAdder`; Terraform apply also needs its existing ability to create secret metadata and set exact-secret IAM. No payload accessor is granted to the publisher. |
| Workflow expression parser | Workflows expressions are limited to 400 characters; ordinary YAML parsing does not compile the provider expression language. Base64-transport declarative SQL, render through one-replacement-per-step `render_sql`, statically reject nested replacement chains/oversized expressions, and require a provider compile receipt before any execution evidence. |
| Scheduler IAM scope | Provider receipt reports unsupported resource `google_workflows_workflow_iam_member`. Use additive `google_project_iam_member` with the same project, `roles/workflows.invoker`, and dedicated Scheduler service-account member. Accepted DEV residual: authorization covers all Workflows in the DEV project, not only `stg-api-mongo-analytics`; exact workflow-name/execution-URI preconditions constrain Terraform wiring but do not narrow IAM permission. PRD remains separately gated and would inherit the same project-wide scope if later applied. |
| Failed-run watermark source | Human DEV runtime receipt: after an ingestion failure, failed-run persistence returned handler HTTP 400 before the sanitized ingestion raise. `commit_ingestion_run.sql.tmpl` placed `WHERE ${run_succeeded} AND ${advance_watermark}` after a constant-only watermark `SELECT` with no `FROM`; the handler query failed and masked the original ingestion error. Add exactly one constant row `FROM (SELECT 1) AS watermark_guard` before the existing predicate. This changes no placeholder, predicate, transaction, MERGE, or truth-table behavior; the next authorized DEV run may now reveal the original upstream ingestion failure rather than prove ingestion success. |
| BigQuery tuple comparison | Follow-up human DEV runtime receipt: failed-run watermark persistence returned HTTP 400 for unsupported relational `STRUCT(...) > STRUCT(...)`; because this handler query remains before the sanitized raise, it still masked the original ingestion error. Replace it with `incoming.source_updated_at > target.source_updated_at OR (timestamps equal AND incoming.source_id > target.source_id)`. Apply the corresponding non-strict `>=` scalar predicate to latent `merge_raw.sql.tmpl`, which used unsupported `STRUCT(...) >= STRUCT(...)` even though the masked path had not yet proved whether it ran. Raw/watermark schema fields are REQUIRED; staging and advancement assertions prohibit null/empty incoming tuples, so scalar comparison has no nullable-tuple ambiguity. |
| SQL invariant coverage | Static CORR13 review found that replay cardinality, managed-template timestamps, reconciliation IDs/atomicity, count conservation, and mart-required source fields were not all fail-closed before watermark commit. Add aggregate replay logic, staging/reconciliation guards, one transaction around both tombstone MERGEs, three conservation assertions, and required-field guards before unchanged mart KPI MERGEs. Dynamic identifiers require `EXECUTE IMMEDIATE SELECT COUNTIF(...) INTO invalid_row_count`; `ASSERT` remains a static debugging statement because BigQuery documents dynamic payloads as query/DDL/DML/DCL statements, not debugging statements. Provider execution remains required to prove compilation and behavior. |
| BigQuery location and failure diagnostics | BigQuery query jobs must run and be polled in the dataset location; the Workflow previously omitted QueryRequest location and made polling depend on a response-derived location field. Thread the existing `STG_API_BIGQUERY_GCP_LOCATION` through the Workflows action/Terraform/runtime and every `run_query` call, use it in both connector locations, and never infer it from the Workflow deployment region. Connector `HttpError` maps may contain provider response bodies, so `run_query` catches request/poll failures, clears SQL/error/result payload variables, and raises constant diagnostics. Collection and mart handlers clear their primary/persistence error objects and emit only stage/result/staging plus allowlisted collection and validated run ID. |
| Commit SQL parameterization | Rendering runtime run IDs, collections, timestamps, counts, source tuples, and Booleans into SQL creates quoting and second-order replacement risk. Keep only validated project/dataset identifiers in the renderer; bind the 12 runtime scalars as typed named BigQuery parameters in identical success/failure order. A SQL `NULL` scalar keeps the required `parameterValue` map but omits its optional string `value`; empty string remains a distinct source-ID value. This preserves assertions, transaction/MERGEs, CORR11's constant row, CORR12's strict lexicographic watermark comparison, and CORR14's location/error boundary. |
| Workflow deletion protection | Human explicitly authorized `deletion_protection=false` on `google_workflows_workflow.mongo_analytics`, replacing the provider's protective default. A future authorized apply that changes the immutable Workflow region may therefore destroy and recreate the Workflow instead of being blocked. This risk is limited to the Workflow resource and in-flight availability/executions; the separately owned BigQuery dataset/tables and their data are not replacement targets. Every provider plan/apply and CD dispatch remains separately gated. |
| Scheduler and Workflow locations | Human provider evidence reports that the old Scheduler job was destroyed and replacement creation in `southamerica-west1` was rejected because that location is unsupported by Cloud Scheduler. Scheduler placement is therefore the independent required `scheduler_region`, validated against the exact 30 locations in the official [Cloud Scheduler locations](https://cloud.google.com/scheduler/docs/locations) list updated 2026-07-29. Workflow resource name and execution URI retain their own region; project/full-name/exact-URI guards permit an approved `southamerica-east1` Scheduler to invoke the `southamerica-west1` Workflow. The user must update `STG_API_SCHEDULER_REGION` before a separately authorized provider/CD rerun. |
| Full daily ID scan | Required for exact deletes; stream IDs only, bound workers, record duration/counts, and fail without watermark movement. |
| Sensitive raw payload | Restricted identities only · no log payload · sanitized quarantine metadata · no dashboard/human raw binding. |
| Dataset-wide technical access | Human accepts broader access inside dedicated `stg_api` to remove custom-role creation and runtime table-IAM mutation. Residual risk: either pipeline identity can edit every current/future table in that dataset; isolation depends on keeping non-pipeline data and dashboard principals out. |
| Prior partial Workflows apply | Next authorized plan must remove any recorded custom-role/table-IAM resources, add only the Workflow dataset editor member, retain project jobUser/Dataflow developer/logging/secret/impersonation IAM, and require no `iam.roles.create`. Destruction is expected only for #107 IAM resources actually recorded in Workflows state; protected BigQuery tables/dataset must not be destroyed or replaced. |
| Cross-state bucket IAM | `google_storage_bucket_iam_member` is additive and Dataflow-state-owned, while Storage alone owns bucket lifecycle. Static review and plan must show no authoritative bucket IAM policy/binding and no bucket create/replace/destroy. |
| Prior Dataflow apply/state | Human evidence: the prior Dataflow apply enabled APIs and created the worker/project IAM, then `google_storage_bucket.pipeline` failed with HTTP 409 because the bucket is owned by Storage. This proves the bucket resource did not create a new bucket; it does not prove whether Terraform recorded any failed/partial address. The next authorized Dataflow plan/state receipt must show no bucket create/replace/destroy. if state still contains `google_storage_bucket.pipeline`, both states claim one bucket, or another bucket exists → stop; do not apply. No import, state removal/move, or cleanup is currently justified by the supplied evidence alone. |
| Workflows identifier validation | Human plan evidence: `dataset_id="stg_api"` was rejected because RE2 does not support the `{0,1023}` repetition used by both dataset and raw-table validation. Replace each large quantifier with explicit `1..1024` length bounds plus the same first-character/allowed-character regex; preserve the exact 17-entry collection, raw-table equality, and cursor contracts. The next authorized Workflows plan must accept `stg_api` and all exact `raw_${key}` values without weakening identifier semantics. |
| Global CD blast radius | Existing contract intentionally deploys all normal components; exact dispatch remains a human gate. |
| Raw current-state merge vs history | Raw keeps current payload/tombstone; control tombstones plus append-only daily marts retain analytical history. |
| Mutable source during reconciliation | Capture run boundary; use consistent read concern where available; overlap and next reconciliation repair races; record limits as provider risk. |
| `_id` mixed types | Canonical Extended JSON string for key; preserve original BSON type/value in payload; static review verifies a deterministic canonical order and provider receipts cover observed mixed IDs. |

### Human Execution Gates

| Gate | Required authorization |
|---|---|
| DEV infrastructure/data execution | Exact branch, environment, existing API image digest, migration mode, dated managed-template version, Workflow mode, and run bounds. |
| PRD infrastructure/data execution | Separate exact authorization naming PRD, branch, existing API image digest, migration mode, dated managed-template version, Workflow mode, and run bounds. |

No KPI, collection, cursor, connectivity, secret, invocation, schedule, path, CD, retention, or transformation decision remains open in Planning. Environment values and provider executions are gated inputs, not open architecture decisions.

### Remaining Provider Verification

| Verification | Gate |
|---|---|
| Dated template release | Human supplies an available dated `${dataflow_template_version}` per environment before plan/apply; `latest` is invalid. |
| Mongo URI confidentiality | DEV launch receipt must demonstrate that the required plaintext launch parameter is not exposed in provider metadata/logs; failure returns #107 to Planning. |
| Template JSON fidelity | DEV full-run receipt must demonstrate that `userOption=NONE` preserves every BSON field in `source_data` and yields stable `id/source_data/timestamp`. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Validation |
|---|---|---|---|
| E1 | AC1, AC4 | Static allowlist/schema review plus separately authorized `listCollections` and field-profile receipt | V3 |
| E2 | AC2 | Static cursor/merge/watermark/retry/replay source review plus controlled provider-run receipts | V3 |
| E3 | AC3 | Static tombstone/reappearance/history review plus controlled source/target reconciliation receipt | V3 |
| E4 | AC5 | Static SQL/formula review plus provider mart outputs for all approved UTC KPIs and idempotent date rerun | V3 |
| E5 | AC6 | IAM/secret static review plus human plan showing Terraform-owned secret metadata, exact Workflow accessor, exact CD version-adder, the two approved dataset editor members, retained project jobUser bindings, and no protected dataset/table replacement | V3 |
| E6 | AC7 | Workflow/Scheduler source and DAG review plus human schedule/execution receipt | V3 |
| E7 | AC8 | Terraform/CD static review, generated-source expression/size audit, and fresh human plan/apply/CD evidence for each affected stack | V3 |
| E8 | AC9 | Authorized DEV full run, repeated replay, incremental overlap, deletion/reappearance, drift-failure, and mart receipts; PRD remains separately gated | V3 |

### Static Review Contract

CTO static review maps each acceptance criterion to exact production paths and verifies cursor selection, merge idempotency, reconciliation, schema drift, mart SQL, Workflow order, Scheduler configuration, IAM, secret references, state boundaries, and CD dependencies before requesting human provider evidence.

### Required Human / Provider Evidence

1. For each affected Terraform stack: README-owned `terraform fmt -check -recursive`, `terraform init`, and `terraform validate` output.
2. Saved human `terraform plan` for `dataflow`, `workflows`, and `scheduler`: dated managed-template path · Storage-owned bucket data-read and additive worker object IAM only · Workflows-owned `stg-api-mongo-uri` metadata, exact Workflow accessor, exact Terraform-CD version-adder, and no secret version/payload · base64 SQL transport with no nested/oversized Workflows expression · Scheduler additive project `roles/workflows.invoker` for only its dedicated service account with exact URI preconditions retained · Dataflow worker and Workflow additive `roles/bigquery.dataEditor` on dataset `stg_api` · both project `roles/bigquery.jobUser` retained · no custom-role create/update, table IAM, runtime IAM, project-wide data editor, protected dataset/table replacement, bucket create/replace/destroy, custom image/artifact, or secret value · expected state prefixes.
3. Controlled DEV full run: exact collection counts, zero unexplained quarantine, raw merge counts, tombstones, committed watermarks, mart date/counts.
4. Repeat the same full/replay bounds: unchanged current raw cardinality and mart result.
5. Incremental fixtures/controlled records around equal timestamps and the 24-hour overlap: no loss or duplicate current rows.
6. Authorized deletion and reappearance scenario: one tombstone, retained previous daily mart, later active raw restoration.
7. Scheduler and Workflow provider receipt: `03:00 UTC`, exact identity, ordered jobs, failure visibility.
8. Provider compile/apply receipt: `google_workflows_workflow.mongo_analytics` accepts the rendered source with no parser error before any Workflow execution is attempted. YAML parsing alone is insufficient and never satisfies this gate.
9. Global CD receipt: all normal components deploy when migration is false; Workflows depends on Mongo+Dataflow+BigQuery and publishes one enabled secret version without payload in logs/state/outputs; migration-only behavior remains when true.

Terraform plan/apply, global CD, Mongo/BigQuery/Dataflow execution, and data inspection are not validation commands an agent may run under this Planning envelope.

## 4. Work Packages — STEPS

### DAG

```text
W107-ST Storage action output ─┐
W107-D Dataflow Terraform ─────┼→ W107-CD-D Dataflow action ─┐
W107-T transformation SQL ─────┴→ W107-W Workflows ────────────┐
Mongo job output/secrets ─────────→ W107-CORR6 secret publish ─┼→ W107-S Scheduler
W107-W/CORR6 → W107-CORR7 SQL → W107-CORR8 map → W107-CORR9 params
W107-S → W107-CORR10 Scheduler project IAM ────────────────────┼→ W107-CD-S action
W107-G handler 400 → W107-CORR11 constant-row SQL ─────────────┤
W107-G STRUCT 400 → W107-CORR12 scalar tuple predicates ───────┤
W107-CORR12 → W107-CORR13 SQL invariant hardening ──────────────┤
W107-CORR13 → W107-CORR14 location/error/row guards ────────────┤
W107-CORR14 → W107-CORR15 typed commit parameters ──────────────┤
W107-CORR15 → W107-CORR16 independent Scheduler region ─────────┤
W107-CORR9…CORR16 → W107-CD + README                           ├→ W107-G provider evidence
                                                               └→ W107-G provider evidence → W107-H fan-in
```

| ID | Executor | Depends on | Deliverable or exact paths |
|---|---|---|---|
| W107-ST | Developer | architecture correction approved | `.github/actions/cd/stg-api/deploy-storage/action.yml`; expose existing `bucket_name` Terraform output. |
| W107-D | Developer | architecture correction approved | `infra/stg-api/dataflow/{main,variables,outputs}.tf`; remove bucket lifecycle and consume Storage-owned bucket name. |
| W107-T | Developer | approved work start | `infra/stg-api/dataflow/sql/**`. |
| W107-W | Developer | W107-D, W107-T | `infra/stg-api/workflows/{main,variables,outputs}.tf` · `mongo_analytics.yaml.tmpl`. |
| W107-CORR6 | Developer | W107-W · existing Mongo job output/secrets | Workflows secret metadata/IAM · Workflows action version publication · global-CD input/dependency wiring · README. |
| W107-CORR7 | Developer | provider compile failure at W107-W | Base64 SQL transport · bounded `render_sql` subworkflow · declarative templates for current inline orchestration SQL · no SQL-semantic change. |
| W107-CORR8 | Developer | provider compiler receipt after W107-CORR7 | Replace the sole failed-commit inline map expression with a YAML map variable and variable-only `list.concat`; preserve failure persistence semantics. |
| W107-CORR9 | Developer | provider compiler receipt after W107-CORR8 | Remove the unsupported list-valued `run_query` parameter default and pass `query_parameters` explicitly at all 13 calls. |
| W107-CORR10 | Developer | Scheduler provider schema receipt | Replace unsupported workflow-level IAM with additive project-level Workflow invoker IAM and record accepted DEV scope. |
| W107-CORR11 | Developer | DEV runtime handler HTTP 400 | Add a constant source row before the existing failed-run watermark predicate; preserve SQL semantics and unmask the original ingestion failure. |
| W107-CORR12 | Developer | DEV runtime unsupported `STRUCT >` receipt | Replace strict watermark and latent non-strict raw tuple comparisons with explicit lexicographic timestamp/source-ID predicates. |
| W107-CORR13 | CTO | W107-CORR12 static fan-in | Harden replay, source validation, reconciliation atomicity, count conservation, and mart-required fields across the exact 11-path SQL/renderer envelope. |
| W107-CORR14 | CTO | W107-CORR13 static fan-in | Bind every BigQuery query/poll to the existing dataset location, guard optional result rows, and preserve sanitized primary plus failure-persistence diagnostics. |
| W107-CORR15 | CTO | W107-CORR14 static fan-in | Replace commit runtime rendering with identical typed success/failure BigQuery parameter inventories and close CORR13–15 static fan-in. |
| W107-CORR16 | CTO + Developer | Human Scheduler replacement rejection | Freeze five mocked-provider region/identity/URI tests, introduce independent `scheduler_region`, and validate the exact official 30-location list. |
| W107-S | Developer | W107-W | `infra/stg-api/scheduler/{main,variables,outputs}.tf`. |
| W107-CD-D/W/S | Developer | corresponding stack; W107-CD-D also depends on W107-ST | Dataflow, Workflows, and Scheduler local deploy actions. |
| W107-CD | Developer | W107-ST, W107-CD-D, W107-CD-W, W107-CD-S | `.github/workflows/cd.main.yml` · `README.md`. |
| W107-G | Human/operator | W107-CD | Fresh Terraform plans and separately authorized DEV apply/CD/data receipts. |
| W107-H | CTO | W107-G | Diff, static contract, IAM, provider, KPI, and no-mutation reconciliation; recommendation to human approver. |

### Implementation Envelopes

#### W107-CORR16 — Decouple Scheduler and Workflow Regions

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CORR16-T1/I · test first, then decouple Scheduler placement from the target Workflow region while preserving exact identity/URI controls |
| Allowed writes | `infra/stg-api/scheduler/tests/region_contract.tftest.hcl` · `infra/stg-api/scheduler/main.tf` · `variables.tf` · `.github/actions/cd/stg-api/deploy-scheduler/action.yml` · `README.md` |
| Forbidden writes | Scheduler outputs · global CD · other stacks/actions/tests · central spec from developer package · credentials/state/provider/GitHub/lifecycle |
| Dependencies | Human receipt: old Scheduler destroyed and `southamerica-west1` replacement rejected · official Cloud Scheduler locations list updated 2026-07-29 · W107-CORR10 IAM and current Workflows output contracts |
| Frozen contracts | Input exactly `scheduler_region` · exact official 30-location membership · existing `STG_API_SCHEDULER_REGION` mapping · Workflow may use another region · same project/full regional name/exact execution URI · `0 3 * * *`, UTC, incremental body, project invoker IAM, identity, outputs, and global CD unchanged |
| Acceptance criteria | Mock Google provider · accept Scheduler `southamerica-east1` targeting Workflow `southamerica-west1` · accept `us-central1` · reject `southamerica-west1` at `var.scheduler_region` · reject wrong Workflow project and mismatched URI · provider and job use `scheduler_region` · action maps existing environment variable · README cites official source/date/list · exactly 30 official members with no extras/omissions · frozen test unchanged during production implementation |
| Validation level | V1 static fan-in now; V3 pending human Terraform format/init/validate/test and provider rerun · exact five paths · HCL/test syntax review · action YAML parse · source membership/reference/preservation scans · `git diff --check` |
| Expected evidence | Child SHA/test hash · five behavior map · exact 30 grouped membership · location/project/name/URI findings · action/docs mapping · schedule/body/IAM/outputs/global-CD preservation · supplied provider receipt · pending variable/provider steps |
| Exact mutation boundary | Five named child paths and authorized commits/pushes only; no Terraform/provider/CD/data/state, Issue/lifecycle, merge, or deployment mutation |

#### W107-CORR15 — Parameterize Ingestion Commits

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CORR15-PARAM · remove runtime scalar interpolation from success/failure commit SQL while preserving exact commit and watermark behavior |
| Allowed writes | `infra/stg-api/dataflow/sql/commit_ingestion_run.sql.tmpl` · `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` only |
| Forbidden writes | Other SQL · Terraform/actions/CD/README · credentials/state/provider/GitHub/lifecycle |
| Dependencies | W107-CORR14 child `53b1c33dcf9c69fc9be37d306413b941663b7a4f` · existing `run_query` named-parameter interface/location/error guards · BigQuery QueryParameter scalar encoding |
| Frozen contracts | Four assertions · one transaction · two MERGEs · CORR11 constant row · CORR12 strict timestamp/source-ID predicate · success/failure run semantics · five-field count result · CORR14 13-call location/error/row flow |
| Acceptance criteria | Commit renderer retains only `project_id`/`dataset_id` · exactly 12 runtime names use identical ordered success/failure types · success values preserve counts/source tuple/advancement · failure uses error one, nullable TIMESTAMP with empty parameter map, empty source ID, and false Booleans · failed assertions pass and watermark source emits zero rows · both commit executions pass their parameter lists · no runtime `${...}` or second-order interpolation · frozen SQL structure and CORR14 scans pass · expression/source limits remain bounded |
| Validation level | V1 static · exact two-path diff · renderer/parameter inventory · nullable/empty/truth-table audit · SQL structure and previous-revision semantic comparison · raw YAML parsing · CORR14 preservation · expression/source measurements · `git diff --check`; BigQuery/Workflow provider behavior remains V3 pending |
| Expected evidence | Exact child SHA/paths · two renderer identifiers · 12 typed parameters twice · nullable encoding · commit-call bindings · assertion/watermark truth table · transaction/MERGE/CORR11/12/14 preservation · source/expression headroom |
| Exact mutation boundary | Two named child paths only; no Terraform/provider/CD/rerun/data/secret/state, Issue/lifecycle, merge, or deployment mutation |

#### W107-CORR14 — Bind and Sanitize Workflow Queries

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CORR14-WF · route the existing BigQuery dataset location through all Workflow query jobs and fail safely without masking or leaking primary/persistence diagnostics |
| Allowed writes | `.github/actions/cd/stg-api/deploy-workflows/action.yml` · `.github/workflows/cd.main.yml` · `README.md` · `infra/stg-api/workflows/main.tf` · `mongo_analytics.yaml.tmpl` · `variables.tf` |
| Forbidden writes | SQL · other Terraform/actions/workflows/docs · credentials/state/provider/GitHub/lifecycle |
| Dependencies | W107-CORR13 child `a2a9835940e020459d858b01b385b8969471439e` · existing `STG_API_BIGQUERY_GCP_LOCATION` · 13 `run_query` sites · supplied missing-row and masked-diagnostic risk |
| Frozen contracts | Existing BigQuery dataset location value · all SQL/templates/query parameters/order · ingestion/reconciliation/mart/commit/cleanup behavior · staging retention · secrets/IAM/CD DAG · CORR11–13 guards |
| Acceptance criteria | Reuse the exact existing BigQuery location through the global CD action input, Terraform variable/template, main/subworkflow parameters, and all 13 `run_query` calls · set QueryRequest and `getQueryResults` location from that value · normalize absent `rows` before indexing and require singleton count rows · preserve valid no-watermark/replay-false behavior · report sanitized primary and failure-persistence outcomes even when persistence fails · clear caught connector/handler error objects, SQL, and failed response payloads before constant raises · no secret/raw SQL/provider-error output · each expression ≤400 and rendered source ≤128 KB |
| Validation level | V1 static · exact six-path diff · complete location/call graph · raw YAML parsing · row-state and diagnostic truth tables · leak scan · expression/source measurements · `git diff --check`; Terraform/Workflow/BigQuery provider behavior remains V3 pending |
| Expected evidence | Exact child SHA/paths · 13/13 query-call locations · request/poll location findings · guarded-row branches · four primary/persistence outcomes · cleared payload inventory · source/expression headroom · pending provider receipts |
| Exact mutation boundary | Six named child paths only; no Terraform/provider/CD/rerun/data/secret/state, Issue/lifecycle, merge, or deployment mutation |

#### W107-CORR13 — Harden Analytics SQL Invariants

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CORR13 · fail closed on invalid replay state, provider rows, reconciliation IDs, count divergence, and mart-required source fields before watermark commit |
| Allowed writes | `infra/stg-api/dataflow/sql/calculate_counts_and_cursor.sql.tmpl` · six existing `mart_*.sql` files · `merge_raw.sql.tmpl` · `reconcile_tombstones.sql.tmpl` · `replay_contiguity.sql.tmpl` · `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` |
| Forbidden writes | Other SQL · Terraform · actions/CD/README · scripts/tests · credentials/state/provider/GitHub/lifecycle |
| Dependencies | W107-CORR11 constant-row guard · W107-CORR12 scalar tuple predicates · #108 REQUIRED schema · existing renderer and exact collection/table allowlists |
| Frozen contracts | Existing SQL placeholders except additive count-template reconciliation staging ID · five-field counts result order · all mart KPI MERGE bodies · CORR11/CORR12 predicates · commit SQL · staging lifecycle · Workflow order and query parameters |
| Acceptance criteria | Replay query compiles as one aggregate row and advances only for exactly one in-range watermark · reject null provider timestamps and reconciliation IDs · execute both tombstone MERGEs in one transaction · assert distinct extraction/active ingestion, control/raw tombstone, and active raw/reconciliation source-ID conservation · retain five count/cursor fields · guard every mart-required status/ID/timestamp before its unchanged KPI MERGE · render the additive reconciliation staging identifier · no dynamic `ASSERT` payload · no KPI drift or `STRUCT(` regression |
| Validation level | V1 static · exact 11-path diff · placeholder/result-order/transaction/conservation/required-field audits · prior-source KPI comparison · raw YAML parse · expression/source/memory measurements · `git diff --check`; BigQuery/Workflow/provider behavior remains V3 pending |
| Expected evidence | Exact child SHA/paths · replay and conservation semantics · eight mart guards across six files · unchanged KPI bodies · transaction/placeholder renderer findings · source limits · pending provider receipts |
| Exact mutation boundary | Eleven named child paths only; no Terraform/provider/CD/rerun/data/secret/state, Issue/lifecycle, merge, or deployment mutation |

#### W107-CORR12 — Replace Unsupported STRUCT Ordering

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CORR12 · correct BigQuery runtime rejection of relational STRUCT tuple ordering in failed-run watermark persistence and latent raw merge |
| Allowed writes | `infra/stg-api/dataflow/sql/commit_ingestion_run.sql.tmpl` · `infra/stg-api/dataflow/sql/merge_raw.sql.tmpl` only |
| Forbidden writes | Other SQL · Terraform · Workflow/Scheduler YAML · actions/CD/README · scripts/tests · credentials/state/provider/GitHub/lifecycle |
| Dependencies | Human DEV handler HTTP 400 for unsupported `STRUCT >` · W107-CORR11 constant-row source · #108 REQUIRED raw/watermark tuple schema · staging/advance tuple assertions |
| Frozen contracts | All placeholders · assertions · staging validation/dedupe · transaction and both commit MERGEs · raw MERGE target/source/update/insert · strict watermark and non-strict raw tuple-order semantics · handler ordering |
| Acceptance criteria | Replace watermark `STRUCT(incoming.source_updated_at, incoming.source_id) > STRUCT(target.source_updated_at, target.source_id)` only with timestamp `>` or timestamp equality plus source-ID `>` · replace latent raw `STRUCT(...) >= STRUCT(...)` only with timestamp `>` or timestamp equality plus source-ID `>=` · surrounding SQL byte-identical after reversing those blocks · placeholder inventories unchanged · no `STRUCT(` comparison remains in Dataflow SQL · verify required target fields and non-null/non-empty incoming contracts · verify nine timestamp/source-ID relation outcomes for each predicate · record that the handler 400 still masked the unknown original ingestion failure and next DEV run remains diagnostic |
| Validation level | V1 static · exact two-path/two-block diff · previous-revision reconstruction · placeholder/null/schema audit · strict/non-strict truth tables · global STRUCT scan · handler-order review · `git diff --check`; BigQuery/runtime validation remains V3 pending |
| Expected evidence | Exact paths/SHA · replacement predicates · unchanged surrounding SQL/placeholders · schema/null contracts · truth tables · zero STRUCT comparisons · masking/pending-rerun assessment |
| Exact mutation boundary | Two named SQL templates only; no Terraform/provider/CD/rerun/data/secret/state, commit/push, GitHub, Issue, or lifecycle mutation unless separately authorized |

#### W107-CORR11 — Anchor Failed-Run Watermark Predicate

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CORR11 · correct failed-run persistence handler HTTP 400 so it no longer masks the original DEV ingestion failure |
| Allowed writes | `infra/stg-api/dataflow/sql/commit_ingestion_run.sql.tmpl` only |
| Forbidden writes | Other SQL · Terraform · Workflow/Scheduler YAML · actions/CD/README · scripts/tests · credentials/state/provider/GitHub/lifecycle |
| Dependencies | Human DEV runtime receipt · existing failure order `record_failed_pending_runs` before sanitized raise · W107-CORR7 renderer and commit placeholder inventory |
| Frozen contracts | All 14 placeholders · four assertions · transaction boundary · run-record MERGE · watermark MERGE · exact `WHERE ${run_succeeded} AND ${advance_watermark}` predicate · tuple-order semantics · success/failure counts/status/watermark semantics · handler ordering |
| Acceptance criteria | Add exactly `FROM (SELECT 1) AS watermark_guard` immediately before the existing watermark predicate · no other SQL change · placeholder inventory unchanged · one `BEGIN`/`COMMIT` and two MERGEs unchanged · truth table remains: `true/true` one watermark source row, `true/false` zero, `false/true` assertion failure, `false/false` failed run with zero watermark rows · record that the handler 400 masked the original ingest error and correction does not identify/fix that upstream failure |
| Validation level | V1 static · sole-line diff · previous-revision byte comparison excluding insertion · placeholder/MERGE/transaction/predicate assertions · four-state truth table · Workflow handler-order review · `git diff --check`; SQL/provider/runtime validation remains V3 pending |
| Expected evidence | Exact path/SHA · sole insertion · unchanged placeholder inventory/transaction/MERGEs/predicate · truth table · masking assessment · pending DEV rerun |
| Exact mutation boundary | Sole commit SQL template only; no Terraform/provider/CD/rerun/data/secret/state, commit/push, GitHub, Issue, or lifecycle mutation unless separately authorized |

#### W107-CORR10 — Use Supported Scheduler Invoker IAM

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CORR10 · correct provider receipt `unsupported resource google_workflows_workflow_iam_member` with supported additive project IAM |
| Allowed writes | `infra/stg-api/scheduler/main.tf` only |
| Forbidden writes | Other Scheduler files · Workflows/Dataflow/Storage/BigQuery/Server/Mongo · actions/CD/README · SQL/YAML · scripts/tests · credentials/state/provider/GitHub/lifecycle |
| Dependencies | W107-S · supplied provider schema rejection · dedicated Scheduler service account · accepted DEV project-wide Workflow invocation residual |
| Frozen contracts | Same `var.project_id`, `roles/workflows.invoker`, and `serviceAccount:${google_service_account.scheduler.email}` · both workflow-name/execution-URI preconditions · exact Scheduler target URI/body/schedule/time zone · additive IAM · no other permission or behavior change |
| Acceptance criteria | Replace only `google_workflows_workflow_iam_member.workflow_invoker` with `google_project_iam_member.workflow_invoker` · remove unsupported `region`/`workflow` resource arguments · preserve project/role/member exactly · preserve both lifecycle preconditions unchanged · update Scheduler `depends_on` to the new address · no stale unsupported resource/address · document that IAM permits this SA to invoke all Workflows in DEV project while exact preconditions constrain only job wiring |
| Validation level | V1 static · sole-path Terraform diff · old/new project/role/member equivalence · precondition text comparison · dependency/reference scan · `git diff --check`; Terraform/provider validation remains V3 pending |
| Expected evidence | Exact path/SHA · resource/address delta · preserved project/role/member/preconditions · updated dependency · zero stale references · accepted residual · pending provider receipt |
| Exact mutation boundary | Sole child Scheduler `main.tf` only; no Terraform/provider/CD/data/secret/state, commit/push, GitHub, Issue, or lifecycle mutation unless separately authorized |

#### W107-CORR9 — Require Query Parameters Explicitly

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CORR9 · correct provider receipt `default value for parameter 'query_parameters' must be a literal` without changing query behavior |
| Allowed writes | `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` only |
| Forbidden writes | Terraform · SQL · actions/CD/README · all other source · scripts/tests · credentials/state/provider/GitHub/lifecycle |
| Dependencies | W107-CORR8 child `a08ed2acaef767acb185827f83c4396b0320f29f` · supplied compiler rejection of `run_query` list default |
| Frozen contracts | All 13 query call sites, SQL strings, query order/results, `parameterMode="NAMED"`, existing four mart parameters/types/values, polling/failure behavior, renderer, IAM, secrets, and CD behavior remain unchanged |
| Acceptance criteria | Change `run_query.params` from `[project_id, sql, query_parameters: []]` to required `[project_id, sql, query_parameters]` · every one of 13 `run_query` calls explicitly supplies the argument · exactly 12 non-mart calls pass literal `[]` · mart call retains ordered `project_id`, `dataset_id`, `snapshot_date`, `calculated_at` parameter objects byte-for-byte by parsed value · audit all subworkflow defaults and retain only integer `0` defaults for `record_failed_run.extracted_count`, `.ingested_count`, and `.tombstone_count` · no list/map/string/null default remains · raw/rendered YAML parse · expressions/source remain within limits |
| Validation level | V1 static · sole-path diff · raw/reconstructed YAML parse · recursive call inventory · previous-revision mart comparison · complete default audit · expression/source-size measurement · `git diff --check`; provider compilation remains V3 pending |
| Expected evidence | Exact path/SHA · 13 explicit calls · 12 empty lists · unchanged four-entry mart list · required signature · three scalar numeric defaults only · YAML result · maximum expression/source bytes · pending provider receipt |
| Exact mutation boundary | Sole child template path only; no Terraform/provider/CD/data/secret/state, commit/push, GitHub, Issue, or lifecycle mutation unless separately authorized |

#### W107-CORR8 — Externalize Failed Commit Map

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CORR8 · correct the follow-up Workflows compiler rejection by removing the failed-pending-commit inline map expression |
| Allowed writes | `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` only |
| Forbidden writes | Terraform · SQL · actions/CD/README · variables/outputs · all other source · scripts/tests · credentials/state/provider/GitHub/lifecycle |
| Dependencies | W107-CORR7 child `13cea3664ddad95fc0501ad7da5c31dc643b010f` · supplied compiler rejection at `queue_failed_ingestion` |
| Frozen contracts | Same six failed-commit fields/values · append to existing `pending_commits` before `record_failed_pending_runs` · secret clearing, observed counts, failure persistence, sanitized raise, staging retention, base64 renderer, SQL, IAM, and CD behavior unchanged |
| Acceptance criteria | Assign `failed_commit` as a YAML map with exact ordered keys `run_id`, `collection`, `started_at`, `extracted_count`, `ingested_count`, `tombstone_count` and existing expression values · next assignment is exactly `pending_commits: $${list.concat(pending_commits, failed_commit)}` · failure persistence remains the immediately following step · no inline map expression remains anywhere · rendered YAML parses · each expression ≤400 characters · source ≤128 KB |
| Validation level | V1 static · sole-path diff · raw and reconstructed YAML parse · map/value/order assertion · inline-map scan · expression/source-size measurement · `git diff --check`; provider compilation remains V3 pending |
| Expected evidence | Exact path/SHA · six keys/values · concat/failure order · zero inline maps · maximum expression · source bytes · YAML result · pending provider compile receipt |
| Exact mutation boundary | Sole child template path only; no Terraform/provider/CD/data/secret/state, commit/push, GitHub, Issue, or lifecycle mutation unless separately authorized |

#### W107-CORR7 — Bound Workflows SQL Expressions

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CORR7 · correct the provider-proven `Unterminated expression` failure by moving every orchestration SQL statement to base64-transport declarative templates rendered through one bounded replacement operation per Workflow loop iteration |
| Allowed writes | `infra/stg-api/workflows/main.tf` · `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` · create only `infra/stg-api/dataflow/sql/read_watermark.sql.tmpl`, `replay_contiguity.sql.tmpl`, `calculate_counts_and_cursor.sql.tmpl`, and `observe_failed_run_counts.sql.tmpl` |
| Forbidden writes | Existing SQL template semantics/content · variables/outputs · actions/global CD/README · Dataflow/Storage/BigQuery/Scheduler/Server/Mongo Terraform · credentials/state/`.terraform`/`.tfvars` · custom scripts/code/tests · provider/GitHub/lifecycle |
| Dependencies | Current child commit `638dd7e7786bf6363ed1af29a1a250587f037d3a` · human provider failure creating `google_workflows_workflow.mongo_analytics` · official 400-character expression and 128 KB source limits |
| Frozen contracts | SQL semantics, placeholder names, ordering, counts, cursor/replay filters, merge/reconcile/commit success/failure, staging retention/cleanup, mart behavior, `run_query`, IAM, secrets, CD DAG, and all Terraform resources remain unchanged · no executable/custom test artifacts |
| Acceptance criteria | `main.tf` passes each dynamic SQL template as `base64encode(file(...))` · `main.initialize` declares each encoded template once and explicit subworkflow parameters thread it only to its consumers · add `render_sql(template_b64,replacements)` that decodes once and applies exactly one `text.replace_all` per ordered-list iteration · rendered placeholder target is built as `"$" + "{" + replacement.name + "}"` · all replacement values are strings · replace current nested SQL rendering at child lines 222, 243, 248, 269, 279–281, and 507 · move inline SQL at lines 198, 213, 274, and 471 into the four named templates and render them through the same interface · remove nested run-ID replacements at lines 183/465 · no nested `text.replace_all` remains · no SQL body/literal `${name}` appears inside a Workflows expression · each rendered expression ≤400 characters · rendered Workflow source ≤128 KB · final SQL strings ≤256 KB and expected aggregate variables ≤512 KB · no changed SQL behavior |
| Validation level | V1 static correction now; V3 remains unverified until human Terraform plan/apply proves provider compilation · parse rendered YAML with a standard parser · inspect Terraform-rendered source or equivalent plan-visible source without credentials · audit every `${...}` Workflows expression length ≤400 and source byte size ≤128 KB · scan zero nested replacements and exact replacement inventories · diff all existing SQL templates unchanged · `git diff --check`; YAML success is necessary but insufficient |
| Expected evidence | Exact affected paths · before/after SQL-call inventory · renderer interface · per-template ordered replacement inventory · maximum rendered expression length and total source bytes · zero nested replacement findings · existing SQL templates byte-for-byte unchanged · parser result · provider compile explicitly pending · no provider execution |
| Exact mutation boundary | Two existing Workflows files plus four new declarative SQL templates only; no commit/push, Terraform/provider/CD/data/secret/state, GitHub, Issue, or lifecycle mutation unless separately authorized |

#### W107-CORR6 — Provision and Publish Mongo URI

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CORR6 · provision `stg-api-mongo-uri` metadata/IAM in Workflows Terraform and publish an encoded Mongo URI version inside the existing Workflows deploy action |
| Allowed writes | `infra/stg-api/workflows/main.tf` · `variables.tf` · `outputs.tf` · `.github/actions/cd/stg-api/deploy-workflows/action.yml` · `.github/workflows/cd.main.yml` · `README.md` |
| Forbidden writes | Mongo Terraform/action/outputs · Dataflow/Storage/BigQuery/Server/Scheduler · SQL/Workflow template · new job/workflow/action/script · state/`.terraform`/`.tfvars` · credentials · provider/GitHub/lifecycle |
| Dependencies | Existing `deploy-stg-api-mongo.outputs.mongo_host` · existing GitHub secrets `STG_API_MONGO_ATLAS_DB_USER`/`STG_API_MONGO_ATLAS_DB_PASSWORD` · existing authenticated Terraform CD service-account JSON · default `mongo_uri_secret_id="stg-api-mongo-uri"` |
| Frozen contracts | Workflows job remains the single publication job · migration mode unchanged · Terraform owns metadata/IAM only, never payload/version · Workflow reads `versions/latest` · secret ID/database defaults remain overridable · IAM simplification and Dataflow/Storage interfaces unchanged |
| Acceptance criteria | Terraform creates exact secret metadata and Workflow accessor · adds validated `secret_publisher_service_account_email` and exact-secret version-adder · outputs database/secret ID · action requires username/password/host · extracts publisher email without printing JSON · adds setup-gcloud v2 · applies Terraform before publication · validates/encodes components · streams URI by stdin to one new enabled version · no payload in state/args/env/output/file/artifact/summary/log · global Workflows job needs Mongo+BigQuery+Dataflow and passes exact secrets/host · README documents version/rerun/permission contract |
| Validation level | V1 · Terraform/resource/interface static review · action/global YAML parse · shell/secret-flow review · stale-reference/secret-pattern scan · `git diff --check`; no tests or provider execution |
| Expected evidence | Exact six paths · resource/input/output/DAG delta · command text · URL-encoding and host-validation findings · IAM matrix · no-payload-state/log finding · partial-state/next-plan expectation · skipped provider receipt |
| Exact mutation boundary | Six listed child files only; no Terraform/CD/cloud/secret-version/state operation, credentials access beyond static references, commit/push, PR, Issue, or lifecycle action unless separately authorized |

#### W107-CORR5 — Simplify BigQuery IAM

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CORR5 · replace custom/table/runtime BigQuery IAM with two dataset editor members |
| Allowed writes | `infra/stg-api/dataflow/main.tf` · `infra/stg-api/workflows/main.tf` · `infra/stg-api/workflows/variables.tf` only if an obsolete variable can be removed without action/CD change · `infra/stg-api/workflows/mongo_analytics.yaml.tmpl` · `README.md` |
| Forbidden writes | SQL · Scheduler · Dataflow/Workflows outputs · actions/global CD · Storage/server/Mongo/BigQuery lifecycle resources · state/credentials/provider/GitHub/lifecycle |
| Dependencies | #108 dedicated dataset `stg_api` · current Dataflow worker/Workflow identities · current exact worker impersonation interface · human-approved broader technical-dataset access |
| Frozen contracts | Both identities retain project `roles/bigquery.jobUser` · Workflow retains exact worker `roles/iam.serviceAccountUser` and therefore resource-name interface · Storage ownership/CD DAG unchanged · #111 owns future dashboard viewer IAM · no SQL/orchestration-order change |
| Acceptance criteria | Add Dataflow worker and Workflow additive dataset `roles/bigquery.dataEditor` members · remove both project custom roles, staging custom-role bindings, raw/control/mart table IAM members, and runtime table IAM grant/revoke/verification calls/subworkflows · preserve outer collection failure recording and failed staging retention · no custom role or `iam.roles.create` requirement · no unused `worker_member` template input · no dashboard principal |
| Validation level | V1 · Workflow YAML parse · Terraform resource/reference review · failure-flow review · secret scan · `git diff --check`; no tests or provider execution |
| Expected evidence | Exact resource delta · zero custom/table/runtime IAM references · both dataset members and project jobUser bindings present · retained impersonation interface rationale · YAML/diff results · next-plan expectation |
| Exact mutation boundary | Listed child files only; no Terraform/CD/cloud/data/state, credentials, commit/push, PR, Issue, or lifecycle action unless separately authorized |

#### W107-CORR4 — Reuse Storage-Owned Bucket

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CORR4 · replace Dataflow bucket lifecycle ownership with the existing Storage bucket output and reconcile global CD |
| Allowed writes | `infra/stg-api/dataflow/main.tf` · `variables.tf` · `outputs.tf` · `.github/actions/cd/stg-api/deploy-storage/action.yml` · `.github/actions/cd/stg-api/deploy-dataflow/action.yml` · `.github/workflows/cd.main.yml` · `README.md` |
| Forbidden writes | Storage Terraform files · Workflows/Scheduler Terraform or actions · SQL/Workflow template · server/Mongo/BigQuery resources or actions · state/`.terraform`/`.tfvars` · credentials · provider/GitHub/lifecycle |
| Dependencies | Existing Storage Terraform `bucket_name` output · #108 frozen dataset · current #107 Dataflow worker/Workflows interfaces · human-approved one-bucket architecture |
| Frozen contracts | Storage state solely owns bucket lifecycle · Dataflow state owns only its APIs/worker/project IAM and additive exact-bucket worker object-IAM member · Dataflow requires BigQuery+Storage · Server requires Mongo+Storage · manual-only global CD/migration mode unchanged · dated managed template unchanged |
| Acceptance criteria | Remove `google_storage_bucket.pipeline`, Dataflow `location`/`pipeline_bucket_name`, `pipeline_bucket_name` output, `STG_API_DATAFLOW_LOCATION`, and `STG_API_DATAFLOW_PIPELINE_BUCKET_NAME` · add Dataflow `storage_bucket_name` variable/data-read · Storage action/job emits existing `bucket_name` · Dataflow action consumes it · temp/staging paths use `gs://{bucket}/dataflow/{temp|staging}` · Dataflow needs Storage+BigQuery · no bucket lifecycle or authoritative `google_storage_bucket_iam_policy`/`google_storage_bucket_iam_binding` · no stale docs/references |
| Validation level | V1 · YAML parse for changed action/workflow files · exact reference/resource/state-ownership review · secret scan · `git diff --check`; no tests or Terraform/provider execution |
| Expected evidence | Exact changed paths · removed/added interface table · YAML/diff results · zero stale env/resource references · clean secret scan · state-risk finding · skipped Terraform/provider receipt |
| Exact mutation boundary | Seven listed child files only; no Terraform command, CD dispatch, cloud/data/state mutation, credentials, commit/push, PR, Issue, or lifecycle action unless separately authorized |

#### W107-D — Managed Dataflow Infrastructure

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-D · consume the Storage-owned bucket and declare only Dataflow worker infrastructure/IAM |
| Allowed writes | `infra/stg-api/dataflow/main.tf` · `variables.tf` · `outputs.tf` |
| Forbidden writes | Non-declarative source or build artifacts · other stacks · CD/README · #108 table resources · state/credentials/provider/GitHub |
| Dependencies | Approved managed-template architecture · existing Storage `bucket_name` output · W107-ST CD output contract |
| Frozen contracts | Backend `stg-api/dataflow` · Storage is sole bucket lifecycle owner · dated template path rejects `latest` · worker writes run-scoped staging only · no custom artifact route |
| Acceptance criteria | Delete `google_storage_bucket.pipeline` · delete Dataflow `location`/`pipeline_bucket_name` variables and bucket output · add required `storage_bucket_name` variable · data-read exact bucket · derive `gs://{bucket}/dataflow/temp` and `/dataflow/staging` · retain Dataflow/Storage APIs, worker `roles/dataflow.worker`, worker project `roles/bigquery.jobUser`, dataset `stg_api` `roles/bigquery.dataEditor`, and additive exact-bucket `roles/storage.objectAdmin` member · no Secret Manager, bucket lifecycle, authoritative bucket IAM, or project-wide data editor |
| Validation level | V3 planned · static Terraform/IAM/secret/path review; later human plan/apply/provider receipts |
| Expected evidence | Removed/added resource-variable-output map · one-state ownership matrix · dated-path validation · IAM review · secret scan · static no-bucket-lifecycle finding · later human no-create/replace/destroy plan |
| Exact mutation boundary | Three listed Terraform files only; no Terraform execution, provider, data, credentials, or GitHub mutation |

#### W107-T — Declarative Transformations

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-T · declare staging validation, raw merge, reconciliation, watermark, and mart SQL |
| Allowed writes | `infra/stg-api/dataflow/sql/create_staging.sql.tmpl` · `merge_raw.sql.tmpl` · `reconcile_tombstones.sql.tmpl` · `commit_ingestion_run.sql.tmpl` · `cleanup_staging.sql.tmpl` · `mart_daily_user_evolution.sql` · `mart_daily_team_evolution.sql` · `mart_daily_match_evolution.sql` · `mart_daily_match_snapshot.sql` · `mart_daily_feedback_evolution.sql` · `mart_match_substitute.sql` |
| Forbidden writes | Terraform/YAML/CD/README · non-declarative source or build artifacts · provider/data/state/credentials/GitHub |
| Dependencies | Approved SDD and #108 schema |
| Frozen contracts | Managed output `id/source_data/timestamp` · raw envelope · 17 collections · cursor exception · overlap · tombstones/history · approved UTC KPI semantics |
| Acceptance criteria | Run-scoped staging · `PARSE_JSON` validation · deterministic tuple dedupe · idempotent raw/mart `MERGE` · fail-before-watermark · successful-only cleanup · no direct identifiers in marts |
| Validation level | V3 planned · static SQL/formula/idempotency review; later human BigQuery run receipts |
| Expected evidence | Exact SQL paths · source-to-envelope map · KPI map · ordering/transaction boundaries · provider outputs |
| Exact mutation boundary | Listed SQL templates only; no SQL execution, provider, data, GitHub, or credentials |

#### W107-W — Workflow Orchestration

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-W · declare one Workflow for manual full/replay and scheduled incremental runs |
| Allowed writes | `infra/stg-api/workflows/main.tf` · `variables.tf` · `outputs.tf` · `mongo_analytics.yaml.tmpl` |
| Forbidden writes | Dataflow/Scheduler/CD/README · SQL · non-declarative source or build artifacts · state/credentials/provider/GitHub |
| Dependencies | W107-D and W107-T accepted |
| Frozen contracts | Backend `stg-api/workflows` · collection-by-collection jobs · dated managed-template path · same Workflow entrypoint · fail-stop · Terraform owns Mongo secret metadata/IAM only and the Workflows action publishes payload versions · Dataflow owns no secret/protected-table IAM |
| Acceptance criteria | Workflow identity and exact secret access · exact worker impersonation · project `roles/bigquery.jobUser` · dataset `stg_api` `roles/bigquery.dataEditor` · no custom role/table IAM/runtime IAM API calls · run input validation · full/incremental/replay filters · ingestion and unfiltered reconciliation staging · Flex Template launches with `userOption=NONE` · job polling · merge→reconcile→marts→watermark order · failure preserves staging and records all pending runs failed · name/execution URI outputs |
| Validation level | V3 planned · static Terraform/YAML/DAG/secret review; later human plan/apply/execution receipts |
| Expected evidence | Resource/variable/output list · launch-parameter map · exact stage/failure order · sanitized secret-flow review · provider receipt |
| Exact mutation boundary | Four listed files only; no Workflow/Dataflow/SQL execution, provider, state, credentials, or GitHub mutation |

#### W107-S — Scheduler

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-S · declare daily incremental invocation of the shared Workflow |
| Allowed writes | `infra/stg-api/scheduler/main.tf` · `variables.tf` · `outputs.tf` |
| Forbidden writes | Other stacks · CD/README · state/credentials/provider/GitHub |
| Dependencies | W107-W accepted |
| Frozen contracts | Backend `stg-api/scheduler` · `0 3 * * *` · `UTC` · body mode `incremental` · exact target URI/preconditions · accepted project-level invoker IAM residual |
| Acceptance criteria | Scheduler API/job · dedicated invoker identity with project `roles/workflows.invoker` · explicit exact execution URI input/preconditions · job output · no Mongo/secret/storage/BigQuery/Dataflow access |
| Validation level | V3 planned · static Terraform/cron/IAM/body review; later human plan/apply/Scheduler receipt |
| Expected evidence | Exact resources/variables/outputs · schedule/body/IAM review · provider receipt |
| Exact mutation boundary | Three listed Terraform files only; no Scheduler/Workflow execution, provider, state, credentials, or GitHub mutation |

#### W107-ST/CD-D/W/S — Deploy Actions

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-ST/CD-D/W/S · expose Storage bucket output and retain saved-plan deploy actions for each new stack |
| Allowed writes | Path-disjoint packages: `.github/actions/cd/stg-api/deploy-storage/action.yml` · `deploy-dataflow/action.yml` · `deploy-workflows/action.yml` · `deploy-scheduler/action.yml` |
| Forbidden writes | Other action paths · global workflow/README · infrastructure · dispatch/provider/state/credentials/GitHub |
| Dependencies | W107-ST uses existing Storage Terraform output · W107-CD-D depends on W107-D and W107-ST · other actions depend on corresponding accepted stacks |
| Frozen contracts | Storage Terraform owns bucket lifecycle · existing auth/setup convention · externally configured backend bucket · plan saved to `tfplan` and exact saved plan applied · sanitized outputs |
| Acceptance criteria | Storage action exposes `bucket_name` via `$GITHUB_OUTPUT` and composite output · Dataflow action requires `storage_bucket_name`, passes it as Terraform `storage_bucket_name`, removes `location`/`pipeline_bucket_name` arguments and bucket output · other action behavior unchanged · no secret output |
| Validation level | V3 planned · static YAML/command/input review; later human global-CD receipt |
| Expected evidence | Exact action path/diff · input map · command order · secret scan · skipped dispatch |
| Exact mutation boundary | The one assigned action file only; no dispatch, provider, state, credentials, or GitHub mutation |

#### W107-CD — Global CD and README

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #107 W107-CD · integrate three new components into existing global CD and documentation |
| Allowed writes | `.github/workflows/cd.main.yml` · `README.md` |
| Forbidden writes | Actions · infrastructure/SQL/YAML · dispatch/provider/state/credentials/GitHub lifecycle |
| Dependencies | W107-ST, W107-CD-D, W107-CD-W, and W107-CD-S accepted |
| Frozen contracts | Existing three inputs unchanged · manual-only · migration false runs every normal component · migration true runs only temporary PRD-pending migration · six existing jobs and server ordering preserved |
| Acceptance criteria | Storage job exposes `bucket_name` · Dataflow depends on Storage+BigQuery and receives `needs.deploy-stg-api-storage.outputs.bucket_name` · remove `STG_API_DATAFLOW_LOCATION` and `STG_API_DATAFLOW_PIPELINE_BUCKET_NAME` · Workflows runs after Mongo+Dataflow+BigQuery · Scheduler remains after Workflows · Server remains after Mongo+Storage · exact environment/input/output names documented · all nine normal components listed · no new trigger or dispatch input |
| Validation level | V3 planned · static YAML/DAG/docs/secret review; later human global-CD receipt |
| Expected evidence | Before/after job matrix · conditions/dependencies · variable-name inventory without values · README validation paths · skipped dispatch |
| Exact mutation boundary | Two listed files only; no dispatch, provider, state, credentials, or GitHub mutation |

#### W107-G — Controlled Provider Evidence

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra`, selected GitHub environment, approved DEV providers |
| Task IDs and objective | #107 W107-G · obtain V3 infrastructure and controlled data-pipeline evidence |
| Allowed writes | Provider resources and data effects named by the exact human execution approval; Issue evidence receipt only if separately authorized |
| Forbidden writes | PRD unless explicitly named · Mongo writes · credential exposure · unrelated resources/data · source-code changes · lifecycle closure |
| Dependencies | W107-CD accepted static fan-in · human network/secret/config decisions · exact dispatch/run authorization |
| Frozen contracts | Exact branch/environment/existing API image digest/migration mode/dated template version · Mongo read-only · approved run mode/bounds · sanitized receipts |
| Acceptance criteria | §3 human/provider evidence complete · no unexplained mismatch/quarantine · rollback/retry evidence recorded |
| Validation level | V3 · real human CD/provider evidence |
| Expected evidence | Dispatch URL/run IDs · sanitized plans/results/counts/watermarks/tombstones/marts · provider denials/blockers |
| Exact mutation boundary | Only the exact separately human-authorized Terraform/CD/data operations; no inferred follow-up, cleanup, PRD, closure, or credential readout |

### Planning Mutation Statement

Planning created only this specification. Human-authorized work start later created the central and child routes, draft PRs, and lifecycle synchronization. The mistakenly created infrastructure validation files were removed by explicit human direction before production. A later human-authorized Dataflow apply enabled APIs and created the worker/project IAM, then stopped when `google_storage_bucket.pipeline` returned HTTP 409 because Storage owns the bucket. No successful Dataflow bucket creation, CD dispatch, MongoDB/BigQuery/Dataflow job, or data operation is evidenced; state contents and credential handling beyond the supplied sanitized receipt remain unverified.

### Work-Start Evidence — 2026-08-12

| Artifact | Receipt |
|---|---|
| Central route | `stg/107-mongo-bigquery-dataflow` from `main` to `main`; draft final PR; `work:final`; closing reference `Closes #107`. |
| Child route | `feat/stg-107-mongo-bigquery-dataflow` from `dev` to `dev`; draft intermediate PR `Arzov/stg-infra#9`; non-closing `Arzov/arz-org#107`. |
| Validation correction | The five unwanted infrastructure validation files from child commits `bf47830` and `5e531ba` were deleted. |
| Static validation | `git diff --check` passed; path and secret-pattern review required for production fan-in. |
| Future validation | `V3 unverified`; future proof is human Terraform plan/apply, global CD, and controlled provider output. |
| External boundary | Human Dataflow apply reached APIs/worker/project IAM and failed at bucket create HTTP 409; CD/data execution `NOT PERFORMED`; no further provider or state mutation is authorized by this correction. |

### W107-CORR6 Evidence — 2026-08-13

| Artifact | Receipt |
|---|---|
| Child implementation | `Arzov/stg-infra@638dd7e7786bf6363ed1af29a1a250587f037d3a`; exact six-path W107-CORR6 envelope; draft PR `Arzov/stg-infra#9` head verified at that SHA. |
| Static validation | Ruby `YAML.safe_load_file(..., aliases: true)` passed for the Workflows action and global CD workflow; `git diff --check` passed; resource/reference and secret-flow scans found no Workflows `google_secret_manager_secret_version`, payload variable/output, URI argument/output/artifact/summary, or Terraform-state payload path. |
| Security review | Publisher email is validated before Terraform plan; credentials/database are encoded independently; raw and encoded credentials plus the full URI are masked; host rejects scheme, port, path, query, userinfo, whitespace, empty labels, and leading/trailing hyphens; publication uses stdin with normal stdout suppressed. |
| Provider boundary | Terraform format/init/validate/plan/apply and global CD are human-only under the repository README and were `NOT PERFORMED`; `V2 unverified`; `V3 unverified`. |
| Prior provider result | Human-supplied Workflows apply reached exact-secret IAM before metadata and returned 404. The explicit secret resource dependency is the correction; next plan/apply and actual state contents remain unverified. |

### W107-CORR7 Investigation Evidence — 2026-08-13

| Artifact | Receipt |
|---|---|
| Provider failure | Human-supplied apply: secret metadata/IAM succeeded; `google_workflows_workflow.mongo_analytics` failed compilation with `Unterminated expression` beginning inside Terraform-injected create-staging SQL. No Workflow execution occurred. |
| Root-cause review | Current child lines 222, 243, 248, 269, 279–281, and 507 embed complete SQL in nested replacement expressions; Google documents a 400-character maximum per Workflows expression. Four additional inline SQL expressions and two nested run-ID normalizers are included in the correction to prevent serial compile failures. |
| Architecture decision | Base64-encode static SQL at Terraform render time; decode and replace literal placeholders as runtime data through one reusable `render_sql` subworkflow and ordered replacement lists. No external fetch, custom code, script, or test file. |
| Validation boundary | Standard YAML parse cannot compile Workflows expressions. Static generated-source size/expression audits are required, but only a human provider create/update receipt proves compilation; `V2 unverified`; `V3 unverified`. Provider execution was `NOT PERFORMED` by the agent. |

### W107-CORR7 Static Fan-In — 2026-08-13

| Artifact | Receipt |
|---|---|
| Child implementation | `Arzov/stg-infra@13cea3664ddad95fc0501ad7da5c31dc643b010f`; exact six-path W107-CORR7 envelope; draft PR `Arzov/stg-infra#9` head verified at that SHA. |
| Architecture | Nine dynamic SQL templates are base64-encoded by Terraform, initialized once as static Workflow data, threaded explicitly, decoded by `render_sql`, and rendered with one ordered `text.replace_all` per loop iteration. Twelve renderer calls cover watermark, replay, staging twice, merge, reconciliation, counts, success/failure commit, cleanup twice, and failed counts. |
| Expressions and source | Maximum rendered Workflows expression: `251/400` characters. Reconstructed rendered source with the exact 17-entry collection configuration and bounded deployment-shaped values: `55,371/131,072` bytes, with `75,701` bytes headroom. Standard Ruby YAML safe-load passed for that rendered source. Provider compilation remains unproven. |
| Placeholder and memory audit | All 12 call inventories matched template placeholders with no missing, extra, or residual `${name}` token. Dynamic SQL raw/base64 totals were `9,542`/`12,736` bytes; largest SQL was `3,487/262,144` bytes; conservative SQL runtime accounting was `37,421/524,288` bytes. |
| Preservation review | Existing five dynamic SQL and six mart SQL files were byte-unchanged. Four new templates preserve the removed inline watermark, replay-contiguity, counts/cursor, and failed-count statements. No nested `text.replace_all`, inline SQL Workflows expression, stale unencoded dynamic-template reference, or out-of-envelope child path remained. |
| Provider expectation | Supplied partial apply converged secret metadata and both exact-secret IAM members, then failed Workflow compilation; secret publication was not reached. Next plan should show those converged resources unchanged and Workflow creation only. Successful apply must compile the Workflow before the action publishes the first evidenced secret version. |
| Validation boundary | Provider/Terraform execution was `NOT PERFORMED`; `V2 unverified`; `V3 unverified`. |

### W107-CORR8 Static Fan-In — 2026-08-13

| Artifact | Receipt |
|---|---|
| Provider receipt and cause | Human-supplied compile attempt against child `13cea3664ddad95fc0501ad7da5c31dc643b010f` passed the earlier SQL-expression location and then rejected the inline failed-commit map inside `list.concat`; Workflow creation and secret publication did not complete. The exact correction boundary is `main.queue_failed_ingestion`. |
| Child correction | `Arzov/stg-infra@a08ed2acaef767acb185827f83c4396b0320f29f`; sole changed path `infra/stg-api/workflows/mongo_analytics.yaml.tmpl`; draft PR `Arzov/stg-infra#9` head verified at that SHA. |
| Semantic review | `failed_commit` is a YAML map with the exact six prior fields and values. The immediately following assignment is `list.concat(pending_commits, failed_commit)`, followed immediately by `fail_all_pending_collection_runs`; observed-count, persistence, sanitization, and staging-retention behavior is unchanged. |
| Static validation | Raw template and reconstructed rendered YAML parsed successfully; inline map expressions `0`; maximum rendered expression `250/400` characters; rendered source `55,618/131,072` bytes with `75,454` bytes headroom; `git diff --check` passed. |
| Pending provider behavior | Next Workflows plan should retain supplied successful secret metadata/IAM as no-op and propose Workflow creation only. Apply must prove compiler acceptance before the action can publish a URI version. Terraform/provider execution was `NOT PERFORMED`; `V2 unverified`; `V3 unverified`. |

### W107-CORR9 Static Fan-In — 2026-08-13

| Artifact | Receipt |
|---|---|
| Provider receipt and cause | Human-supplied compile attempt against child `a08ed2acaef767acb185827f83c4396b0320f29f` returned exactly `default value for parameter 'query_parameters' must be a literal`. The unsupported boundary was the list-valued default in `run_query.params`; Workflow creation and URI publication did not complete. |
| Child correction | `Arzov/stg-infra@df063a0bc3e4a8b6673b558ed49b14531a06e7ef`; sole changed path `infra/stg-api/workflows/mongo_analytics.yaml.tmpl`; draft PR `Arzov/stg-infra#9` head verified at that SHA. |
| Call inventory | `run_query` now requires `project_id`, `sql`, and `query_parameters`. All 13 calls pass the argument: 12 exact empty lists and one mart list preserving ordered `project_id`, `dataset_id`, `snapshot_date`, and `calculated_at` objects from the previous revision. |
| Default audit | Every subworkflow signature was inspected. Only three defaults remain: integer `0` for `record_failed_run.extracted_count`, `ingested_count`, and `tombstone_count`; no collection, string, null, or other default remains. |
| Static validation | Raw template and reconstructed rendered YAML parsed successfully; maximum rendered expression `250/400` characters; rendered source `56,030/131,072` bytes with `75,042` bytes headroom; sole-path diff and `git diff --check` passed. |
| Pending provider behavior | Next Workflows plan should retain supplied successful secret metadata/IAM as no-op and propose Workflow creation only. Apply must prove all signatures compile before the action can publish a URI version. Terraform/provider execution was `NOT PERFORMED`; `V2 unverified`; `V3 unverified`. |

### W107-CORR10 Static Fan-In — 2026-08-13

| Artifact | Receipt |
|---|---|
| Provider receipt and cause | Human-supplied Scheduler provider receipt: unsupported resource `google_workflows_workflow_iam_member`. The configured provider cannot plan/apply that workflow-level IAM resource, so Scheduler deployment remains unvalidated. |
| Child correction | `Arzov/stg-infra@e84cd0aab2277639d8ce91e635b292625062e65a`; sole changed path `infra/stg-api/scheduler/main.tf`; draft PR `Arzov/stg-infra#9` head verified at that SHA. |
| Static Terraform review | Replaced the unsupported resource with additive `google_project_iam_member.workflow_invoker`; `var.project_id`, `roles/workflows.invoker`, and the dedicated Scheduler service-account member are equivalent; both preconditions are unchanged; Scheduler dependency targets the new address; stale unsupported references `0`; `git diff --check` passed. |
| Accepted residual | In DEV, the dedicated Scheduler service account may invoke all Workflows in the project rather than only the analytics Workflow. The job remains wired to the exact Workflow URI, but preconditions do not reduce IAM scope. No Mongo, secret, storage, BigQuery, or Dataflow permission was added. PRD remains separately gated and would carry the same residual if applied. |
| Pending provider behavior | Next Scheduler plan should replace the unsupported desired address with one additive project IAM member and preserve the Scheduler job; because the unsupported resource never planned/applied successfully, no workflow-level IAM state is expected. Provider plan/apply must prove schema acceptance and resulting IAM/job convergence. Terraform/provider execution was `NOT PERFORMED`; `V2 unverified`; `V3 unverified`. |

### W107-CORR11 Static Fan-In — 2026-08-13

| Artifact | Receipt |
|---|---|
| Runtime receipt and masking cause | Human-supplied DEV receipt: the ingestion exception path reached failed-run persistence, whose BigQuery handler query returned HTTP 400. `fail_all_pending_collection_runs` executes before `sanitize_ingestion_failure` and its `run_query` error is unhandled, so the handler 400 replaced the original ingestion failure signal. No successful ingestion is evidenced. |
| SQL cause/correction | The watermark MERGE source selected constants and then applied `WHERE ${run_succeeded} AND ${advance_watermark}` without a source relation. Add one constant row `FROM (SELECT 1) AS watermark_guard` immediately before that unchanged predicate, allowing the predicate to emit one or zero rows declaratively. |
| Child correction | `Arzov/stg-infra@0373f71f2a365299d411c902f42aab26e5cfb910`; sole changed path `infra/stg-api/dataflow/sql/commit_ingestion_run.sql.tmpl`; draft PR `Arzov/stg-infra#9` head verified at that SHA. |
| Static preservation | Removing the one added line reproduces the previous SQL byte-for-byte. All 14 placeholders, four assertions, one transaction, two MERGEs, and the watermark predicate are unchanged; `git diff --check` passed. |
| Truth table | `run_succeeded=true/advance=true`: assertion passes and one watermark source row · `true/false`: pass and zero rows · `false/true`: assertion fails before transaction · `false/false`: failed run persists and watermark source has zero rows. |
| Pending runtime behavior | A future separately authorized DEV run should allow failed-run persistence to complete when the upstream ingestion still fails, but may then expose the original ingestion error that was previously masked. It must not be treated as expected success. Provider execution and rerun were `NOT PERFORMED`; `V2 unverified`; `V3 unverified`. |

### W107-CORR12 Static Fan-In — 2026-08-13

| Artifact | Receipt |
|---|---|
| Runtime receipt and masking cause | Human-supplied DEV receipt: failed-run watermark persistence returned BigQuery HTTP 400 for unsupported relational `STRUCT >`. The handler `run_query` remains unhandled before `sanitize_ingestion_failure`, so this 400 still replaced the original ingestion failure signal. The original error remains unknown. |
| Latent defect | `merge_raw.sql.tmpl` used the corresponding unsupported non-strict `STRUCT >=` comparison. The masked receipt does not prove whether that statement caused the original ingestion failure, but leaving it would create the same BigQuery incompatibility when reached. |
| Child correction | `Arzov/stg-infra@f2470ea0899a699f701ac166b5840979741f4fbb`; exact changed paths `commit_ingestion_run.sql.tmpl` and `merge_raw.sql.tmpl`; draft PR `Arzov/stg-infra#9` head verified at that SHA. |
| Static preservation | Replacing each new scalar block with its previous STRUCT block reproduces both prior files byte-for-byte. Placeholder inventories remain 14 and 6. No `STRUCT(` expression remains in Dataflow SQL; `git diff --check` passed. |
| Schema/null contract | Raw and control-watermark `source_updated_at TIMESTAMP` and `source_id STRING` are REQUIRED. Staging rejects null/empty IDs and null cursor timestamps; raw incoming rows filter null timestamps; watermark advancement asserts a parseable timestamp and non-empty source ID. Explicit comparisons therefore preserve deterministic two-valued tuple ordering. |
| Truth tables | For both predicates, newer timestamp wins and older timestamp loses regardless of ID. At equal timestamps, raw merge accepts equal-or-greater ID (`>=`), while watermark advancement accepts only greater ID (`>`). |
| Pending runtime behavior | A future separately authorized DEV rerun may progress through failed-run persistence and may reveal the original ingestion error, including whether latent raw comparison was that error. It must not be treated as expected success. Provider execution and rerun were `NOT PERFORMED`; `V2 unverified`; `V3 unverified`. |

### W107-CORR13 Static Fan-In — 2026-08-13

| Artifact | Receipt |
|---|---|
| Child correction | `Arzov/stg-infra@a2a9835940e020459d858b01b385b8969471439e`; exact 11-path W107-CORR13 envelope; pushed branch `feat/stg-107-mongo-bigquery-dataflow`. |
| Replay and source guards | Replay returns one aggregate Boolean row and requires one watermark row in range. Ingestion rejects null IDs, provider timestamps, JSON, and cursor timestamps. Reconciliation rejects null/empty IDs before mutation. CORR11's constant row and CORR12's explicit scalar predicates remain intact; Dataflow SQL contains zero `STRUCT(` comparisons. |
| Reconciliation and conservation | One transaction encloses both tombstone MERGEs. Counts SQL asserts distinct extracted IDs equal current-run active raw rows, current-run control tombstones equal current-run raw tombstones, and active raw IDs equal the reconciliation source-ID set; its ordered five-field output is retained. The renderer supplies the additive `reconciliation_staging_table_id`. |
| Mart validation | Six mart files declare one reusable invalid-row count, run eight dynamic aggregate queries through `EXECUTE IMMEDIATE ... INTO`, and apply eight static `ASSERT` statements before their existing MERGEs. Previous-revision KPI bodies are unchanged. The initial dynamic-`ASSERT` draft was rejected during CTO review because BigQuery documents dynamic payloads as query/DDL/DML/DCL statements; no dynamic `ASSERT` remains. |
| Static limits | Raw Workflow YAML safe-load passed. The only Workflow structure delta is the parsed two-line replacement entry; every changed injected SQL value remains a Terraform JSON/base64 scalar, so it cannot alter YAML structure. Relative to the prior exact rendered baseline, source is `61,902/131,072` bytes with `69,170` bytes headroom; maximum expression remains `250/400` because no prior expression changed and the one added expression is shorter. Dynamic SQL totals `11,066` raw and `14,768` base64 bytes; largest SQL is `3,597/262,144`; conservative runtime accounting is `40,977/524,288` bytes. |
| Static commands | `git diff --check`; exact path/status/diff/log/branch/email/head/remote-head preflight; structural counts for six declarations, eight query results, eight assertions, fourteen mart dynamic statements, one transaction pair, three reconciliation renderer references, and zero STRUCT comparisons; placeholder inventories; raw YAML safe-load; byte/base64/JSON-size measurements. All reported static checks passed. |
| Validation boundary | Terraform, BigQuery, Workflows compilation, provider execution, CD, and data inspection were `NOT PERFORMED`; `V2 unverified`; `V3 unverified`. A separately authorized DEV provider run remains diagnostic and may expose the original ingestion failure. |

### W107-CORR14 Static Fan-In — 2026-08-13

| Artifact | Receipt |
|---|---|
| Child correction | `Arzov/stg-infra@53b1c33dcf9c69fc9be37d306413b941663b7a4f`; exact six-path W107-CORR14-WF envelope; pushed branch `feat/stg-107-mongo-bigquery-dataflow`. |
| Location flow | Global CD reuses `STG_API_BIGQUERY_GCP_LOCATION`; the Workflows action passes required `bigquery_location` to Terraform; Terraform validates exact `US`/`EU` or a bounded regional identifier and injects it into Workflow source. Main and four query-owning subworkflows thread the value to all 13 `run_query` calls. `jobs.query.body.location` and `jobs.getQueryResults.location` both use that configured value; zero response-derived polling-location references remain. |
| Result guards | Four query-result row lists use `default(map.get(result, "rows"), [])`. No watermark row retains the epoch lower bound; replay without exactly one result remains non-advancing; successful and failed count queries require exactly one row before indexing. Existing SQL, query parameters, and stage order are unchanged. |
| Diagnostics and leakage | Collection and mart handlers distinguish `primary=FAILED` with `failure_persistence=SUCCEEDED|FAILED`, retain staging, and never concatenate caught errors. All eight caught error objects are nulled. `run_query` catches request/poll connector failures, clears SQL and error objects, uses configured polling location, and clears failed query pages/error arrays before constant raises. No `sys.log`, dynamic error raise/return, secret output, raw SQL output, or provider error payload path was found. |
| Corrected fan-in defects | CTO review replaced response-derived polling location with the configured location, rejected the initial any-two-uppercase location regex in favor of exact `US`/`EU`, sanitized connector exceptions, cleared error/result variables, and quoted two expression-valued raises whose colons initially broke raw YAML parsing. Final raw Workflow/action/CD YAML parsing passed. |
| Static limits | Longest raw line containing a Workflow expression is `274/400` characters, a conservative upper bound on expression length. With a maximum validated 32-character regional location, rendered source is bounded at `67,884/131,072` bytes with `63,188` bytes headroom. Dynamic SQL/memory bounds remain unchanged from CORR13. |
| Static commands | Exact status/diff/path/log/branch/email/head/remote-head preflight · `git diff --check` · Ruby safe-load for Workflow/action/CD YAML · 13-call location inventory · request/poll/response-location scans · four row guards · four combined diagnostic outcomes · eight caught/cleared errors · SQL/query-payload clearing scans · `wc`/`git grep`/bounded rendered-size arithmetic. All reported static checks passed. |
| Validation boundary | Terraform, BigQuery, Workflows provider compilation/execution, CD, data inspection, and lifecycle actions were `NOT PERFORMED`; `V2 unverified`; `V3 unverified`. |

### W107-CORR15 Final Static Fan-In — 2026-08-14

| Artifact | Receipt |
|---|---|
| Child correction | `Arzov/stg-infra@65110951b4731dabf040bbc36d73a345f67ea3b0`; exact two-path W107-CORR15-PARAM envelope; pushed branch `feat/stg-107-mongo-bigquery-dataflow`. |
| Renderer and parameters | Commit SQL has exactly two unique renderer placeholders, `project_id` and `dataset_id`, and exactly 12 unique `@name` parameters. Success and failure Workflow lists have identical ordered names/types: two strings, two timestamps, four integers, nullable timestamp, source-ID string, and two Booleans. Both the deferred success commit and immediate failed commit pass their parameter inventory to `run_query`; runtime scalars no longer enter renderer replacements. |
| Nullable failure behavior | Failure binds `source_updated_at TIMESTAMP` through an empty `parameterValue` map, `source_id=""`, `error_count="1"`, `run_succeeded="false"`, and `advance_watermark="false"`. The successful empty-source path uses the same empty-map encoding and forces advancement false. The four assertions pass for the valid failed state, the failed run MERGE persists, and CORR11's constant-row `WHERE @run_succeeded AND @advance_watermark` emits no watermark row. Failure with advancement true remains rejected. |
| SQL preservation | Four assertions, one transaction, two MERGEs, CORR11 `FROM (SELECT 1) AS watermark_guard`, and CORR12's strict timestamp-then-source-ID watermark comparison remain. Structural SQL changes are limited to replacing runtime literals/casts with typed `@parameters`; table identifiers remain renderer-owned. No second-order runtime interpolation path remains. |
| CORR14 preservation | All 13 `run_query` calls remain; QueryRequest and polling use configured `bigquery_location`; response-derived location references remain zero; four optional-row guards and eight caught/cleared error objects remain. Raw Workflow YAML parsing passed, and no CORR14 location/error/diagnostic contract was weakened. |
| Static limits | Longest raw line containing a Workflow expression remains `274/400`. Maximum bounded rendered source is `70,628/131,072` bytes with `60,444` bytes headroom. Dynamic SQL conservative runtime accounting decreases to `40,492/524,288` bytes; the largest dynamic SQL template is now `3,388/262,144` bytes. |
| Corrected fan-in defect | The initial nullable timestamp used undocumented `parameterValue.value: null`. CTO review corrected success-null and failure-null paths to the schema-consistent required empty `parameterValue` object; scalar BOOL/INT64/TIMESTAMP non-null values remain REST strings. |
| Static commands | Exact status/diff/path/log/branch/email/head/remote-head preflight · `git diff --check` · raw YAML safe-load · renderer and `@parameter` inventories · commit-call scans · assertion/transaction/MERGE/CORR11/CORR12 scans · CORR14 location/row/error scans · source/base64/expression byte measurements and bounded arithmetic. All reported static checks passed. |
| Final static boundary | CORR13, CORR14, and CORR15 static fan-in is complete. Terraform, BigQuery, Workflows provider compilation/execution, CD, data inspection, and lifecycle actions were `NOT PERFORMED`; `V2 unverified`; `V3 unverified`. |

### User-Authorized Workflow Deletion-Protection Configuration — 2026-08-14

| Artifact | Receipt |
|---|---|
| Authorization and child change | Human explicitly authorized disabling Workflow deletion protection for #107. `Arzov/stg-infra@60261baa5e71714bbec04b83dda2b4aee33e1bba` adds only `deletion_protection=false` to `google_workflows_workflow.mongo_analytics`; pushed branch `feat/stg-107-mongo-bigquery-dataflow`. |
| Intended behavior | The provider's default protection is intentionally disabled. A future separately authorized apply that changes the Workflow region may destroy and recreate `stg-api-mongo-analytics`; temporary Workflow unavailability and interruption of in-flight executions are accepted plan risks for that operation. |
| Data boundary | Workflow replacement does not target the separately state-owned BigQuery dataset, raw/control/mart tables, or their data. No SQL, Workflow source, IAM, secret, Dataflow, Scheduler, or CD behavior changed in this configuration commit. |
| Static evidence | Exact one-path semantic diff · one explicit declaration · `git diff --check` · branch/head/remote-head/corporate-email preflight. Terraform format/init/validate/plan/apply, Workflow mutation, BigQuery inspection, CD, and lifecycle actions were `NOT PERFORMED`; `V2 unverified`; `V3 unverified`. |

### W107-CORR16 Final Static Fan-In — 2026-08-14

| Artifact | Receipt |
|---|---|
| Provider receipt and cause | Human-supplied receipt: the old Scheduler job was destroyed, then Cloud Scheduler rejected replacement in `southamerica-west1`. This proves the Scheduler placement cannot reuse that Workflow region; it does not evidence a successful replacement job. |
| Official location contract | The official [Cloud Scheduler locations](https://cloud.google.com/scheduler/docs/locations) page, last updated 2026-07-29 UTC, lists exactly 30 regions: Americas 10, Europe 8, Asia Pacific 9, and Middle East 3. Production and README contain that exact membership. `southamerica-east1` and `us-central1` are present; `southamerica-west1` is absent. |
| CTO test contract | `infra/stg-api/scheduler/tests/region_contract.tftest.hcl`, SHA-256 `2d5fcdf2ec932a32aa50c48e11f8b23a290739914763c02a4638693c43ee6440`, uses a mocked Google provider and five plan runs: cross-region acceptance, `us-central1` acceptance, unsupported Scheduler-region rejection, wrong-project rejection, and mismatched-URI rejection. CTO corrected two pre-implementation defects: input `region`→`scheduler_region`, then allowlist count 31→30. |
| Child implementation | `Arzov/stg-infra@dca0bc25a9f3c25e0c1d4bcbccfb8907c7c66cd2`; exact five-path test/implementation envelope; pushed branch `feat/stg-107-mongo-bigquery-dataflow`. Provider and Scheduler job use required `scheduler_region`; the existing action maps `STG_API_SCHEDULER_REGION`; README records independent locations and the official source/date. |
| Target guards | Workflow variable regex retains a full regional resource name. Resource preconditions require the same project and the exact execution endpoint derived from the full Workflow name, without requiring Scheduler/Workflow region equality. The Scheduler target uses that exact URI. |
| Preservation | Schedule `0 3 * * *`, `UTC`, incremental request body, Scheduler identity, project `roles/workflows.invoker`, outputs, and global CD source are unchanged. No Mongo, BigQuery, Dataflow, secret, or additional IAM behavior changed. |
| Corrected membership defect | Developer's first 30-count implementation included four unsupported locations (`asia-south2`, `australia-southeast2`, `europe-north1`, `northamerica-northeast2`) and omitted four official locations (`me-central1`, `me-central2`, `me-west1`, `us-south1`). CTO fan-in replaced those memberships in Terraform and README before commit. |
| Static evidence | Exact path/status/diff/log/branch/email/head/remote-head preflight · `git diff --check` · frozen untracked-file whitespace check before commit · action YAML safe-load · exact 30-member and stale-reference scans · test syntax/behavior review · unchanged outputs/global-CD diff · test hash. All reported static checks passed. |
| Pending human actions | Update the selected GitHub environment variable `STG_API_SCHEDULER_REGION` from unsupported `southamerica-west1` to an approved Scheduler location, expected `southamerica-east1`, then separately authorize and run Terraform/CD/provider validation. No value was changed and no rerun occurred during fan-in. |
| Validation boundary | Terraform format/init/validate/test/plan/apply, provider mutation, CD, data inspection, and lifecycle actions were `NOT PERFORMED`; `V2 unverified`; `V3 unverified`. |
