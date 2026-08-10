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
- R8: Use the existing CD-only convention; do not add a CI workflow.

### Done When

- [ ] AC1: `stg_api` and its approved raw/control/mart table definitions, IAM boundary, state boundary, variables, and outputs are reviewed and accepted.
- [ ] AC2: The BigQuery foundation is represented by secret-free Terraform only at `infra/stg-api/bigquery/**`.
- [ ] AC3: Fresh human V3 Terraform validation output exists for the affected stack; apply/deploy remains separately approved.

### Not Included

- Terraform apply, BigQuery creation, data access, backfill, Dataflow, Scheduler, Workflows, MongoDB change, dashboard publication, campaign/UTM, cost alerts, reconciliation thresholds, or automatic retention expiry.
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
| CD | Extend the existing CD-only mechanism with a component action only when implementation is separately approved; do not create a new workflow. |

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
raw_team_state
```

- `USER_PROGRESSION_COLLECTION = "users"`; progression migration data belongs in `raw_users`, not a separate raw table.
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
| Collection inventory | Resolved: `USER_PROGRESSION_COLLECTION = "users"`; no extra raw table is required. |
| No automatic expiry | Human acceptance records the initial retained-history posture; later expiry policy is a separate decision. |
| Existing CD action applies | Preserve a separate exact human apply/deploy authorization; a validation result is not an apply authorization. |
| Table-scoped IAM | #107 V3 must confirm provider resource behavior before any separately authorized binding apply. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source / path | Validation |
|---|---|---|---|---|
| E1 | AC1 | CTO static contract review and human planning acceptance | This spec and `Arzov/arz-org#108` | V0 |
| E2 | AC2 | Secret-free Terraform and confirmation that #108 contains no named data-access member binding | `infra/stg-api/bigquery/**` | V3 |
| E3 | AC3 | Fresh human `terraform fmt -check -recursive`, `terraform init`, and `terraform validate` output | `infra/stg-api/bigquery` | V3 |
| E4 | Separate external action | Separate authorized provider apply/deploy receipt; not #108 acceptance evidence | GCP and CD provider receipt | V3 |

### Technology Tests

Executable applicability: no for this planning artifact. The future Terraform stack has no approved mocked provider-test contract; static review plus the repository's human Terraform validation recipe is required. Provider behavior remains unproven until separately authorized provider evidence exists.

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W108-1 | CTO | none | Human planning acceptance of §§2–4 | #108 planning gate |
| W108-2 | CTO | W108-1 | Central `stg/108-bigquery-foundation` route and draft final PR; `projects/streeling/.ai/specs/stg-108-bigquery-foundation/spec.md` | Approved work-start envelope |
| W108-3 | CTO | W108-1 | `stg-infra` route `feat/stg-108-bigquery-foundation`; `infra/stg-api/bigquery/{main,variables,outputs}.tf` | Approved implementation envelope; V3 |
| W108-4 | CTO | W108-3 | Existing-CD component action path only, if required by the accepted implementation design | Approved implementation envelope; V3 |
| W108-5 | CTO | W108-3, W108-4 | Static review and fresh human Terraform validation evidence | Fan-in before human review |
| W107 | CTO | #108 accepted | Dataflow service account plus table-scoped raw/control read-write and mart-write bindings | Separate #107 planning and implementation envelope; V3 |
| W111 | CTO | W107 accepted | Dashboard/human `mart_*` reader access only | Separate #111 planning and implementation envelope; V3 |

### Human Gates

1. Planning acceptance of §§2–4.
2. Exact work-start approval for central and `stg-infra` routes.
3. Separate Terraform apply/deploy authorization after V3 fan-in.
4. Human review, acceptance, and closure decision for #108.
