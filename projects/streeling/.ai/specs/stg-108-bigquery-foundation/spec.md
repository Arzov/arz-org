# Specification — Streeling BigQuery Analytics Foundation

Slug: `stg-108-bigquery-foundation`
Central work: `Arzov/arz-org#108`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CTO | approved |
| §3 Evidence | CTO | approved |
| §4 Work Packages | CTO | approved |

## 1. Intent — WHAT/WHY

### Problem

Provide the BigQuery foundation for the approved Streeling analytics contract without accessing operational data or changing MongoDB's operational role.

### Decision Filter

Entertain: no · Connect: yes · Transcend: yes

### Requirements

- R1: Create one BigQuery dataset named `stg_api`; the name is not hyphenated.
- R2: Use `raw_*`, `control_*`, and `mart_*` table prefixes inside `stg_api`.
- R3: Create one raw JSON-envelope table per approved source collection.
- R4: Create no named data-access member bindings in #108; #107 owns the Dataflow service account and its raw/control read-write plus mart-write bindings; #111 owns dashboard/human mart-reader bindings.
- R5: Configure no automatic retention expiry initially.
- R6: Keep region as a Terraform variable and use Google-managed encryption.
- R7: Implement only under `infra/stg-api/bigquery/` with separate Terraform state, IAM, variables, and outputs.
- R8: Manual CD has required `environment` (`dev|prd`) and immutable `stg_api_image_digest` inputs plus temporary boolean `mongo_state_migration` (default `false`). When `false`, every normal component flow runs, including the BigQuery saved-plan apply. When `true`, only the temporary Mongo state-migration job runs. Do not add a CI workflow or automatic trigger.

### Done When

- [ ] AC1: `stg_api` and its approved raw/control/mart table definitions, IAM boundary, state boundary, variables, and outputs are reviewed and accepted.
- [ ] AC2: The BigQuery foundation is represented by secret-free Terraform only at `infra/stg-api/bigquery/**`.
- [ ] AC3: Fresh human V3 Terraform validation output exists for the affected stack; apply/deploy remains separately approved.

### Not Included

- Automatic Terraform apply, BigQuery creation outside the selected manual CD dispatch, data access, backfill, Dataflow, Scheduler, Workflows, MongoDB application change, dashboard publication, campaign/UTM, cost alerts, reconciliation thresholds, or automatic retention expiry.
- A new CI workflow.
- Named data-access member bindings; #107 owns the Dataflow identity/bindings and #111 owns dashboard/human mart-reader access.

## 2. Delivery Plan — HOW

### Stack and State

| Concern | Contract |
|---|---|
| Terraform path | `infra/stg-api/bigquery/{main,variables,outputs}.tf` |
| State | GCS backend with externally configured bucket and prefix `stg-api/bigquery`; no state, backend bucket, or credentials committed. |
| Provider inputs | `project_id`, `region`, and dataset location remain explicit variables; the approved concrete region is not inferred. |
| Encryption | Google-managed encryption; do not configure a customer-managed key. |
| API enablement | Enable only `bigquery.googleapis.com`; Dataflow, Scheduler, Workflows, storage, and Secret Manager APIs remain #107 scope. |
| CD | Rehome Mongo from `infra/shared/mongo` and `.github/actions/cd/shared/deploy-mongo` to `infra/stg-api/mongo` and `.github/actions/cd/stg-api/deploy-mongo`; retain the global `workflow_dispatch` contract. No new CD or automatic-trigger workflow. The temporary Mongo migration path is a conditional job in global CD; the existing standalone workflow remains until separately authorized cleanup. |

### CD Deployment Contract

| Concern | Contract |
|---|---|
| Workflow | Existing `.github/workflows/cd.main.yml`; no new workflow. |
| Dispatch inputs | Manual `workflow_dispatch` has required `environment` (`dev|prd`), required immutable `stg_api_image_digest`, and temporary boolean `mongo_state_migration` defaulting to `false`. The digest remains required when migration is selected. |
| Job conditions | `mongo_state_migration=false` runs every normal component job. `mongo_state_migration=true` runs only the migration job; every normal component job is explicitly gated to `false`. |
| Environment | The selected `dev` or `prd` GitHub environment supplies all component configuration and approval protections. |
| Actions | BigQuery and Mongo authenticate, run init, produce a plan, then apply that exact saved plan. |
| Configuration | Existing global `TERRAFORM_GCS_BUCKET_NAME` and `TERRAFORM_GCP_SERVICE_ACCOUNT`; renamed Mongo `STG_API_MONGO_ATLAS_*` names; BigQuery `STG_API_BIGQUERY_GCP_PROJECT_ID`, `STG_API_BIGQUERY_GCP_REGION`, `STG_API_BIGQUERY_GCP_LOCATION`. |
| Apply gate | A human separately authorizes each exact normal-CD dispatch branch, environment, and API image digest. A migration dispatch separately names `feat/stg-108-bigquery-foundation`, environment, required digest, and `mongo_state_migration=true`. A commit, PR, or validation result never dispatches or applies. |

### Global CD Execution DAG

```text
workflow_dispatch(environment, stg_api_image_digest, mongo_state_migration=false)
  → stg-api MongoDB Atlas · stg-api storage · stg-api BigQuery · stg-app Maps · Play Store service account
  → stg-api server after stg-api MongoDB Atlas and stg-api storage

workflow_dispatch(environment, stg_api_image_digest, mongo_state_migration=true)
  → require ref == refs/heads/feat/stg-108-bigquery-foundation
  → shared/mongo → stg-api/mongo state migration · address/hash evidence · zero-change plan
```

### Mongo Stack Relocation

| Concern | Contract |
|---|---|
| Terraform paths | Move tracked `infra/shared/mongo/{main,variables,outputs}.tf` to `infra/stg-api/mongo/{main,variables,outputs}.tf`; never move `.terraform/`. |
| Backend | Change GCS prefix from `shared/mongo` to `stg-api/mongo`; preserve all Terraform resource addresses and arguments. |
| CD action | Move `.github/actions/cd/shared/deploy-mongo/action.yml` to `.github/actions/cd/stg-api/deploy-mongo/action.yml`. |
| Workflow | Rename Mongo job and server `needs`/output references; preserve the `mongo_host` output and server ordering. |
| GitHub configuration | Human creates the renamed environment-scoped names with existing values; no secret value is read, copied, or invented by an agent. |
| State | A separately authorized human backend migration is required before Terraform init, plan, apply, or global CD dispatch. Preserve old state and configuration until verified migration and separate cleanup authorization. |
| Temporary migration workflow | `.github/workflows/migrate-stg-api-mongo-state.manual.yml` remains restricted to `feat/stg-108-bigquery-foundation` and has only a selected `dev|prd` environment input. The planned `cd.main.yml` migration job has the same source/destination address comparison, sanitized state hashes, zero-change plan, no apply, and no cleanup behavior; it must fail closed when the dispatch ref is not `feat/stg-108-bigquery-foundation`. Remove both temporary paths only after accepted migration evidence and separately authorized cleanup. |

| Current GitHub environment name | New GitHub environment name |
|---|---|
| `SHARED_MONGO_ATLAS_PUBLIC_KEY` | `STG_API_MONGO_ATLAS_PUBLIC_KEY` |
| `SHARED_MONGO_ATLAS_PRIVATE_KEY` | `STG_API_MONGO_ATLAS_PRIVATE_KEY` |
| `SHARED_MONGO_ATLAS_DB_USER` | `STG_API_MONGO_ATLAS_DB_USER` |
| `SHARED_MONGO_ATLAS_DB_PASSWORD` | `STG_API_MONGO_ATLAS_DB_PASSWORD` |
| `SHARED_MONGO_ATLAS_PROJECT_ID` | `STG_API_MONGO_ATLAS_PROJECT_ID` |
| `SHARED_MONGO_ATLAS_PROVIDER_NAME` | `STG_API_MONGO_ATLAS_PROVIDER_NAME` |
| `SHARED_MONGO_ATLAS_INSTANCE_SIZE` | `STG_API_MONGO_ATLAS_INSTANCE_SIZE` |
| `SHARED_MONGO_ATLAS_REGION` | `STG_API_MONGO_ATLAS_REGION` |
| `SHARED_MONGO_ATLAS_BACKING_PROVIDER_NAME` | `STG_API_MONGO_ATLAS_BACKING_PROVIDER_NAME` |

### Dataset and Table Design

| Prefix | Resource | Required shape |
|---|---|---|
| `raw_*` | One table per source collection | JSON-envelope: `source_id`, `source_updated_at`, `ingested_at`, `run_id`, `is_tombstone`, and full source JSON payload. |
| `control_*` | `control_ingestion_watermarks`, `control_ingestion_runs`, `control_tombstones` | Collection watermark tuple, run lifecycle/counts, and source tombstone metadata. |
| `mart_*` | `mart_daily_match_snapshot`, `mart_daily_user_evolution`, `mart_daily_team_evolution`, `mart_daily_match_evolution`, `mart_daily_feedback_evolution`, `mart_match_substitute` | Derived UTC analytical projections only; no raw payload or direct identifiers. |

The current statically observed collection table candidates are:

```text
raw_users
raw_teams
raw_matches
raw_substitutes
raw_match_votes
raw_offers
raw_team_messages
raw_team_message_replies
raw_team_message_reactions
raw_match_messages
raw_match_message_replies
raw_match_message_reactions
raw_refresh_tokens
raw_user_devices
raw_temp_users
raw_deleted_users
raw_team_members
```

- `USER_PROGRESSION_COLLECTION = "users"`; progression migration data belongs in `raw_users`, not a separate raw table.
- `TEAM_STATE_COLLECTION = "teams"`; team-state backfill mutates fields in `teams` and does not create a physical `team_state` collection. Therefore `raw_team_state` is excluded.
- #107 owns connector-compatible raw-table population and mart transformations; #108 creates only the foundation schema and access boundary.

### IAM Boundary

| Work | Binding responsibility |
|---|---|
| #108 | Create `stg_api`, prefixed tables, and control tables only. Create no named data-access member binding. |
| #107 | Create the Dataflow service account and table-scoped raw/control read-write plus mart-write bindings; grant `roles/bigquery.jobUser` only when required for its jobs. |
| #111 | Add dashboard/human `mart_*` reader bindings only; never grant human access to `raw_*` or `control_*`. |

- The #108 foundation has no human raw/control access, so it creates no #108 → #107 identity dependency.
- Do not grant dataset-wide human access because the single `stg_api` dataset contains restricted tables.

### Legacy Reference Decisions

| Legacy pattern | #108 decision |
|---|---|
| One workflow identity receives project-level `roles/bigquery.dataEditor` and `roles/bigquery.jobUser`. | Reject project-level data-editor access. #107 owns the Dataflow identity and table-scoped bindings; #108 creates no member binding. |
| Workflow/scheduler identities and Dataflow, storage, and Secret Manager permissions share one configuration. | Exclude from #108; #107 owns pipeline identities and non-BigQuery permissions. |
| Timestamp-only watermark table. | Use a control watermark tuple keyed by collection plus successful `(updatedAt, _id)`. |

### Dependencies and Risks

| Dependency / risk | Mitigation or evidence |
|---|---|
| #109 | Closed/done; its raw/control/mart and privacy contracts are frozen input. |
| Single dataset | #107 and #111 must use table-scoped access; #108 grants no human raw/control access. |
| Raw JSON compatibility | #107 must prove the selected Dataflow connector can populate the envelope without field loss or secret exposure. |
| Collection inventory | Resolved: `USER_PROGRESSION_COLLECTION = "users"`; no extra raw table is required. `TEAM_STATE_COLLECTION = "teams"`; remove invalid `raw_team_state`, leaving 17 raw tables that map only physical Mongo collections. |
| No automatic expiry | Human acceptance records the initial retained-history posture; later expiry policy is a separate decision. |
| Global dispatch blast radius | A normal `mongo_state_migration=false` dispatch applies every component; a `true` dispatch runs only migration. Exact human authorization names branch, environment, immutable API image digest, and migration mode. |
| Mongo backend relocation | A path/prefix-only code move without state migration can duplicate Atlas resources; require separately authorized `terraform init -migrate-state`, destination verification, and no-replacement plan before any dispatch. |
| Table-scoped IAM | #107 V3 must confirm provider resource behavior before any separately authorized binding apply. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source / path | Validation |
|---|---|---|---|---|
| E1 | AC1 | CTO static contract review and human planning acceptance | This spec and `Arzov/arz-org#108` | V0 |
| E2 | AC2 | Secret-free Terraform and confirmation that #108 contains no named data-access member binding | `infra/stg-api/bigquery/**` | V3 |
| E3 | AC3 | Fresh human validation output for every executed Terraform stack | `infra/stg-api/{mongo,storage,bigquery,server}`, `infra/stg-app/{maps,play-store}` | V3 |
| E5 | Mongo relocation | Separately authorized global-CD migration-job receipt: feature-branch gate, matching source/destination addresses, sanitized state hashes, and zero-change plan | `.github/workflows/cd.main.yml` and GitHub Actions artifact/receipt | V3 |
| E4 | AC3 | Separately authorized global manual CD dispatch and all component provider receipts | GitHub Actions and GCP/MongoDB Atlas provider receipts | V3 |

### Technology Tests

Executable applicability: no for this planning artifact. The future Terraform stack has no approved mocked provider-test contract; static review plus the repository's human Terraform validation recipe is required. Provider behavior remains unproven until separately authorized provider evidence exists.

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W108-1 | CTO | none | Human planning acceptance of revised §§2–4 | approved global-CD planning gate |
| W108-2 | CTO | W108-1 | Central `stg/108-bigquery-foundation` route and draft final PR; `projects/streeling/.ai/specs/stg-108-bigquery-foundation/spec.md` | Approved work-start envelope |
| W108-3 | CTO | W108-1 | `stg-infra` route `feat/stg-108-bigquery-foundation`; `infra/stg-api/bigquery/{main,variables,outputs}.tf` | Approved implementation envelope; V3 |
| W108-4A | CTO | W108-3 | `.github/actions/cd/stg-api/deploy-bigquery/action.yml` and `.github/actions/cd/stg-api/deploy-mongo/action.yml` | Approved implementation envelope; V3 |
| W108-4B | CTO | W108-4A | `.github/workflows/cd.main.yml` and `README.md` | Approved implementation envelope; V3 |
| W108-5 | CTO | W108-3, W108-4B | Static review, fresh human Terraform validation, and separately authorized manual CD receipt | Fan-in before human review |
| W108-M | CTO | W108-4B | Mongo code relocation, renamed CD references, documentation, and temporary migration workflow | Approved code-only implementation envelope; V3 after separately authorized state migration |
| W108-MS | CTO | W108-M | Temporary global-CD migration switch, README contract, and later restoration | Approved implementation envelope; V0 static before separately authorized migration dispatch |
| W108-RC1 | CTO | W108-3 | Temporarily reintroduce `raw_team_state` with deletion protection disabled only for that table | Approved narrow correction envelope; V0 static before separately authorized first apply |
| W108-RC2 | CTO | W108-RC1 accepted | Remove `raw_team_state` after accepted deletion-protection update | Approved narrow correction envelope; V0 static before separately authorized second apply |
| W107 | CTO | #108 accepted | Dataflow service account plus table-scoped raw/control read-write and mart-write bindings | Separate #107 planning and implementation envelope; V3 |
| W111 | CTO | W107 accepted | Dashboard/human `mart_*` reader access only | Separate #111 planning and implementation envelope; V3 |

### W108-4 Production Envelope

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #108 W108-4 · global manual CD refactor for all component flows |
| Allowed writes | `.github/actions/cd/stg-api/deploy-bigquery/action.yml` · `.github/actions/cd/stg-api/deploy-mongo/action.yml` · `.github/workflows/cd.main.yml` · `README.md` |
| Forbidden writes | Terraform resources, credentials, state, all non-CD actions, GitHub dispatch, cloud/provider state, branches, PRs, and lifecycle records |
| Dependencies | W108-3 fan-in and approved global-CD plan |
| Frozen contracts | Baseline global CD has required `environment` (`dev|prd`) and immutable `stg_api_image_digest` · all component flows execute · BigQuery saved-plan apply · no automatic trigger. W108-MS supersedes the baseline input and job-condition terms temporarily. |
| Acceptance criteria | Baseline Mongo/server ordering preserved · all six components documented · no credential value in repository. W108-MS owns temporary third-input and conditional-job acceptance. |
| Validation level | V3 · static review plus fresh human output for every executed stack and an exact authorized global dispatch receipt |
| Expected evidence | Exact diff · commands/output · all component check/plan/apply receipts · provider receipts · skipped checks and blockers |
| Exact mutation boundary | Listed CD paths only; dispatch and provider apply require separate exact human authorization |

### W108-M Production Envelope

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #108 W108-M · rehome Mongo code from `shared/mongo` to `stg-api/mongo` without resource-address change |
| Allowed writes | `infra/shared/mongo/{main,variables,outputs}.tf` → `infra/stg-api/mongo/{main,variables,outputs}.tf` · `.github/actions/cd/shared/deploy-mongo/action.yml` → `.github/actions/cd/stg-api/deploy-mongo/action.yml` · `.github/workflows/cd.main.yml` · `.github/workflows/migrate-stg-api-mongo-state.manual.yml` · `README.md` |
| Forbidden writes | `.terraform/`, state, provider resources, credentials, GitHub environment values, dispatch, plan, apply, old-state/configuration deletion, unrelated actions |
| Dependencies | Human code-only authorization; manual environment configuration and separately authorized state migration remain future gates before Terraform execution |
| Frozen contracts | Resource addresses and arguments unchanged · backend prefix target `stg-api/mongo` · baseline global two-input CD · `mongo_host` server dependency preserved · temporary migration workflow is manual-only, feature-branch-bound, has only the `dev|prd` environment input, has no apply or cleanup, and emits no raw state. W108-MS temporarily supersedes the baseline global-CD input/job terms. |
| Acceptance criteria | Exact move paths only · all `SHARED_MONGO_ATLAS_*` code references become mapped `STG_API_MONGO_ATLAS_*` references · no old path/name reference remains in tracked code/docs except migration-source metadata · no `.terraform/` moved · migration workflow has only the selected environment input, verifies matching resource addresses and zero-change plan, and uploads sanitized evidence only |
| Validation level | V3 · static diff review; later human source/destination state receipts, `terraform init -migrate-state`, and no-replacement plan evidence |
| Expected evidence | Exact moved paths · diff review · GitHub configuration-name receipt without values · state migration/destination receipts · skipped checks and blockers |
| Exact mutation boundary | Listed repository paths only; GitHub configuration, state migration, dispatch, and provider operations each require separate exact human authorization |

### W108-MS Production Envelope

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #108 W108-MS · add the temporary global-CD Mongo state-migration switch while preserving normal CD behavior by default |
| Allowed writes | `.github/workflows/cd.main.yml` · `README.md` |
| Forbidden writes | Terraform resources, actions, state, `.terraform/`, credentials, GitHub environment values, standalone migration workflow, GitHub dispatch, plan, apply, provider resources, branches, PRs, and lifecycle records |
| Dependencies | W108-M committed relocation and approved temporary-switch plan |
| Frozen contracts | Required `environment` and `stg_api_image_digest` remain · boolean `mongo_state_migration` defaults `false` · false runs all normal CD jobs · true runs only migration · migration fails closed outside `feat/stg-108-bigquery-foundation` · migration has no apply or cleanup |
| Acceptance criteria | Three workflow inputs exactly · normal jobs explicitly false-gated · migration job explicitly true-gated · migration preserves source/target migration, address/hash evidence, and zero-change plan · README names both modes and the required digest · no credential value in repository |
| Validation level | V0 · static review and diff check only; migration dispatch and all Terraform/state/provider evidence remain separately authorized V3 work |
| Expected evidence | Exact diff · input/job-condition review · branch-gate review · no provider action · skipped checks and residual risk |
| Exact mutation boundary | Listed workflow and README only; dispatch, state migration, and provider operations each require separate exact human authorization |

### Temporary-Switch Cleanup Gate

After accepted E5 evidence, a separately authorized cleanup removes the `mongo_state_migration` input and migration job, removes normal-job false gates, deletes `.github/workflows/migrate-stg-api-mongo-state.manual.yml`, and restores the two-input unconditional global-CD contract. No cleanup occurs from a migration run itself.

### W108-RC1 Production Envelope

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #108 W108-RC1 · temporarily reintroduce invalid `raw_team_state` only to disable its provider deletion protection |
| Allowed writes | `infra/stg-api/bigquery/main.tf` |
| Forbidden writes | All other files, Terraform state, `.terraform/`, `.tfvars`, credentials, GitHub workflows, dispatch, plan, apply, cloud/provider resources, branches, PRs, and lifecycle records |
| Dependencies | Static source evidence: `stg-api/.../TeamStateMigrationMongo.kt` sets `TEAM_STATE_COLLECTION = "teams"`; its test asserts the same |
| Frozen contracts | The temporary 18th entry exists only to address the tracked remote table · `deletion_protection = each.value != "raw_team_state"` is false only for that address · no provider action |
| Acceptance criteria | Re-add only `"raw_team_state",` and add only the conditional `deletion_protection` argument · first plan shows only in-place update of `google_bigquery_table.raw["raw_team_state"]` · no create, destroy, or replacement |
| Validation level | V0 · static diff and exact raw-table-set review; separately authorized first apply requires V3 provider receipts |
| Expected evidence | Exact two-line Terraform diff · 18-entry temporary raw-table review · source/test citation · first plan/apply receipt showing only protection update · skipped checks and residual risk |
| Exact mutation boundary | The single listed Terraform file only; no Git, Terraform, state, cloud, or provider operation |

### W108-RC2 Production Envelope

| Field | Value |
|---|---|
| Repository and working directory | `Arzov/stg-infra` · repository root |
| Task IDs and objective | #108 W108-RC2 · remove `raw_team_state` after accepted RC1 provider evidence |
| Allowed writes | `infra/stg-api/bigquery/main.tf` |
| Forbidden writes | All other files, Terraform state, `.terraform/`, `.tfvars`, credentials, GitHub workflows, dispatch, plan, apply, cloud/provider resources, branches, PRs, and lifecycle records |
| Dependencies | Human-confirmed RC1 unlock apply; provider receipt proving only the deletion-protection update remains required before #108 closure |
| Frozen contracts | Raw tables map only physical Mongo collections · remaining raw tables use `deletion_protection = true` · no manual deletion |
| Acceptance criteria | Delete only `"raw_team_state",` and replace the conditional protection expression with `true` · second plan destroys only `google_bigquery_table.raw["raw_team_state"]` · no other change, create, or replacement |
| Validation level | V0 · static diff and exact 17-entry raw-table review; separately authorized second apply requires V3 provider receipts |
| Expected evidence | Exact two-line Terraform diff · 17-entry raw-table review · first/second provider receipts · skipped checks and residual risk |
| Exact mutation boundary | The single listed Terraform file only; no Git, Terraform, state, cloud, or provider operation |

### Human Gates

1. Exact work-start approval for the global-CD path set.
2. Exact work-start approval for central and `stg-infra` routes.
3. Separate Terraform apply/deploy authorization after V3 fan-in.
4. Human review, acceptance, and closure decision for #108.
