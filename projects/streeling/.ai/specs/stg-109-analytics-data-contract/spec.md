# Specification — Streeling Analytics Data Contract

Slug: `stg-109-analytics-data-contract`
Central work: `Arzov/arz-org#109`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CTO | approved |
| §3 Evidence | CTO | approved |
| §4 Work Packages | CTO | approved |

## 1. Intent — WHAT/WHY

### Problem

Streeling needs privacy-bounded operational analytics without changing MongoDB's role as the operational datastore.

### Decision Filter

Entertain: no · Connect: yes · Transcend: yes

### Requirements

- R1: Run analytics ingestion daily at `03:00 UTC`.
- R2: Execute one initial full historical backfill, then daily incremental loads keyed by `(updatedAt, _id)` with a 24-hour overlap and idempotent BigQuery `MERGE`.
- R3: Retain raw MongoDB fields only in a restricted raw boundary; marts expose derived analytical fields only.
- R4: Preserve analytical history through tombstones and daily reconciliation.
- R5: Define active matches as `matches.status = "ACCEPTED"`.
- R6: Define matches with substitutes as matches with any added `substitutes` record.
- R7: Exclude campaign and UTM attribution work.
- R8: Keep BigQuery, Dataflow, Scheduler, and Workflows as separate Terraform responsibilities directly under `infra/stg-api/{bigquery,dataflow,scheduler,workflows}`.
- R9: Treat the GCP region as a Terraform variable and use Google-managed encryption.
- R10: Exclude budget alerts and reconciliation thresholds.

### KPI and Time Semantics

| KPI | Source | UTC rule |
|---|---|---|
| Active matches | `matches.status = "ACCEPTED"` | Daily snapshot at the completed ingestion run; no `acceptedAt` source exists. |
| Matches with substitutes | `substitutes.matchId` | Distinct match IDs with one or more substitute records; status does not filter this metric. |
| User evolution | `users.createdAt` | Group registrations by UTC date. |
| Team evolution | `teams.createdAt` | Group team creations by UTC date. |
| Match evolution | `matches.createdAt`, `matches.schedule` | Group creation and scheduled-match series separately by UTC date. |
| Feedback evolution | `match_votes.createdAt` | Group feedback submissions by UTC date. |

### Done When

- [x] AC1: Human approved the analytics data contract and SDD.
- [ ] AC2: #108 uses the approved raw/control/mart boundary and direct Terraform responsibilities.
- [ ] AC3: #107 proves backfill, watermark, overlap, idempotent merge, tombstone, and reconciliation behavior.

### Not Included

- Campaign or UTM attribution.
- MongoDB datastore migration, dual-write, or deletion.
- Data access, BigQuery/Dataflow execution, Terraform validation, plan, apply, or deployment.
- Dashboard publication.
- Budget alerts and reconciliation thresholds.

## 2. Delivery Plan — HOW

### Architecture

```text
MongoDB collections
  → restricted BigQuery raw records + ingestion metadata
  → BigQuery control records: watermarks, tombstones, reconciliation runs
  → derived UTC analytical marts
  → future private dashboard
```

| Boundary | Contract |
|---|---|
| Raw | Full source documents, source collection, source `_id`, source `updatedAt`, ingestion timestamp, run ID, and tombstone state. Restricted access only; never a dashboard source. |
| Control | Per-collection `(updatedAt, _id)` watermark, 24-hour overlap, run status, source/target counts, reconciliation result, and tombstone record. |
| Marts | UTC-derived aggregates and dimensional projections. No raw credentials, authentication material, recovery data, private free text, precise location, or direct identifiers. |
| Incremental | Read records in the overlap window; `MERGE` by collection plus source `_id`; advance a watermark only after the complete collection run and reconciliation succeed. |
| Deletions | Detect via daily reconciliation; write a tombstone and retain raw/control/mart analytical history. No expiry duration or reconciliation threshold is defined by #109. |

### Source Collection Classes

| Class | Observed collections | Mart relevance |
|---|---|---|
| Product | `users`, `teams`, `matches`, `substitutes`, `match_votes`, `offers` | Current KPI sources; `offers` has no approved KPI yet. |
| Communications | `team_messages`, `team_message_replies`, `team_message_reactions`, `match_messages`, `match_message_replies`, `match_message_reactions` | Raw-only until a future approved metric. |
| Sensitive / operational | `refresh_tokens`, `user_devices`, `temp_users`, `deleted_users` | Raw-only; no mart projection approved. |
| Relationship / migration | `team_members`, `team_state`, user-progression migration collection | Raw-only; exact migration-collection literal requires implementation-time static confirmation. |

### Terraform Responsibilities and State Boundaries

| Responsibility | Candidate path | Separate state / IAM boundary |
|---|---|---|
| BigQuery | `infra/stg-api/bigquery/{main,variables,outputs}.tf` | Dataset, retention, encryption, marts access, control tables; its own state prefix and outputs. |
| Dataflow | `infra/stg-api/dataflow/{main,variables,outputs}.tf` | Job/template resources, worker identity, raw-write permissions, temporary/staging storage; its own state prefix and outputs. |
| Scheduler | `infra/stg-api/scheduler/{main,variables,outputs}.tf` | `03:00 UTC` job and invoker identity; its own state prefix and outputs. |
| Workflows | `infra/stg-api/workflows/{main,variables,outputs}.tf` | Orchestration identity, run sequencing, watermark/reconciliation invocation; its own state prefix and outputs. |

- Cross-stack identifiers pass through explicit variables and outputs; no shared Terraform state is assumed.
- #108 owns the BigQuery foundation. #107 owns Dataflow, Workflows, Scheduler, and their integration after #108 acceptance.

### Dependencies and Risks

| Dependency / risk | Mitigation or evidence |
|---|---|
| `updatedAt` coverage and legacy document shapes | Characterize every selected collection before choosing its incremental query; backfill-only or alternate handling for collections without reliable timestamps. |
| No `acceptedAt` field | Report active matches as a daily `ACCEPTED` snapshot; do not infer acceptance history. |
| No campaign / UTM fields | Excluded; do not create a proxy attribution metric. |
| Raw contains sensitive fields | Restricted raw access, no raw dashboard access, explicit access and retention approval before #108. |
| Source deletions | Tombstones and daily reconciliation are frozen policy; threshold design is explicitly out of #109 scope. |
| Dataflow-to-Mongo connectivity | Separate approved Atlas/GCP network and least-privilege access decision; no access is authorized by this spec. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source / path | Validation |
|---|---|---|---|---|
| E1 | AC1 | Human planning acceptance and privacy/access/retention decision | `Arzov/arz-org#109` and this spec | V0 |
| E2 | AC2 | Static review plus fresh human Terraform validation for each affected BigQuery stack | `infra/stg-api/bigquery/**` | V3 |
| E3 | AC3 | Static review plus fresh human Terraform validation and controlled operational receipts | `infra/stg-api/{dataflow,scheduler,workflows}/**` | V3 |
| E4 | AC3 | Controlled reconciliation evidence: counts, watermark movement, merge idempotency, and tombstones | Approved run evidence; no agent data access | V3 |

### Technology Tests

Executable applicability: no for #109. This decision artifact has no production code or test path.

| Child | Required proof before acceptance | External boundary |
|---|---|---|
| #108 | Human `terraform fmt -check -recursive`, `terraform init`, and `terraform validate` output for the affected BigQuery stack | Terraform/GCP; agent execution prohibited by repository README. |
| #107 | Human validation output for Dataflow, Scheduler, and Workflows stacks; controlled operational receipts for backfill and incremental behavior | Terraform/GCP/MongoDB/BigQuery/Dataflow; no mocked suite may claim integration proof. |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W109 | CTO | none | Finalize and obtain human Planning acceptance of this contract | #109 read/write boundary only |
| W108 | CTO | W109 accepted | `infra/stg-api/bigquery/{main,variables,outputs}.tf` and required SDD evidence | Separate approved #108 envelope; V3 |
| W107-D | CTO | W108 accepted | `infra/stg-api/dataflow/{main,variables,outputs}.tf` | Separate approved #107 envelope; V3 |
| W107-W | CTO | W108 accepted, W107-D | `infra/stg-api/workflows/{main,variables,outputs}.tf` | Separate approved #107 envelope; V3 |
| W107-S | CTO | W107-W | `infra/stg-api/scheduler/{main,variables,outputs}.tf` | Separate approved #107 envelope; V3 |

### Human Gates

1. Human review, acceptance, and closure decision for #109.
2. Environment-specific region, raw access, IAM, cost, and retention-control decisions for #108.
3. Atlas/GCP connectivity, source credential custody, source access, and data-execution authorization for #107.
4. Separate work-start, apply/deploy, acceptance, and closure decisions for #108 and #107.
