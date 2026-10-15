# Specification — Streeling Analytics Data Contract

Slug: `stg-109-analytics-data-contract`
Central work: `Arzov/arz-org#109`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved · ingestion consistency reconciled to #107 |
| §2 Delivery Plan | CTO | approved · #107 governs ingestion |
| §3 Evidence | CTO | approved · #107 governs ingestion proof |
| §4 Work Packages | CTO | approved · implementation delegated to #107 |

> **Superseded ingestion policy (2026-08-14):** Human-approved #107 Intent is the sole ingestion authority. No incremental cursor, watermark, overlap, replay, reconciliation-job, tombstone, or deleted-payload-retention instruction from an earlier #109 revision remains operative.

## 1. Intent — WHAT/WHY

### Problem

Streeling needs privacy-bounded operational analytics without changing MongoDB's role as the operational datastore.

### Decision Filter

Entertain: no · Connect: yes · Transcend: yes

### Requirements

- R1: Run analytics ingestion daily at `03:00 UTC`.
- R2: Run the parameterless #107 full snapshot for all exact 17 MongoDB collections, with one managed Dataflow job per collection and idempotent current-state BigQuery application.
- R3: Retain raw MongoDB fields only in a restricted raw boundary; marts expose derived analytical fields only.
- R4: Keep raw as current Mongo-aligned state; physically delete IDs absent from a verified complete extraction and retain no tombstone or deleted-payload history.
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

### STG-214 KPI Revision

The approved STG-214 contract supersedes the KPI catalog above for the
`mart_kpi_daily` output. The retained catalog is:

`created_users`, `total_users`, `created_teams`, `total_teams`,
`created_matches`, `pending_matches`, `active_matches`, `played_matches`,
`result_matches`, `discrepant_matches`, `partial_matches`, `created_offers`,
`pending_offers`.

`scheduled_matches`, `matches_with_substitutes`, and `matches_with_feedback`
are removed. `matches_with_result` is replaced by `result_matches`.

The daily pipeline uses the previous UTC day's closing boundary as
`snapshot_date`. For match state classification, `schedule` is authoritative
when present and non-null; otherwise `expireAt` is selected. `active_matches`
uses a strict `>` comparison, while `played_matches` and its result-derived
KPIs use `<=`. The human operator performs the initial `mart_kpi_daily`
truncate before repopulation; this specification does not authorize that
provider/data mutation.

Temporary `tmp_*` staging tables use a one-day BigQuery table TTL as a cleanup
fallback. Successful runs still drop them explicitly after the mart pipeline;
the TTL covers failed or abandoned runs.

### Done When

- [x] AC1: Human approved the analytics data contract and SDD.
- [ ] AC2: #108 uses the approved raw/control/mart boundary and direct Terraform responsibilities.
- [ ] AC3: #107 proves parameterless 17-collection snapshots, fail-closed completeness, atomic smart insert/update/no-op/delete/reinsert behavior, and the all-17 mart barrier.

### Not Included

- Campaign or UTM attribution.
- MongoDB datastore migration, dual-write, or mutation.
- Data access, BigQuery/Dataflow execution, Terraform validation, plan, apply, or deployment.
- Dashboard publication.
- Budget alerts and reconciliation thresholds.

## 2. Delivery Plan — HOW

### Architecture Boundary

```text
MongoDB exact 17 collections
  → #107 parameterless verified full snapshots
  → restricted current-state BigQuery raw records + run evidence
  → derived UTC analytical marts after all 17 succeed
  → future private dashboard
```

| Boundary | Contract |
|---|---|
| Raw | Current full source documents, source `_id`, ingestion metadata, and run ID · restricted · never a dashboard source · no tombstones/deleted payloads. |
| Control | Snapshot/run status and conservation counts only · no cursor, watermark, overlap, replay, deleted-ID history, or tombstone record. |
| Marts | UTC aggregates/dimensional projections · no raw credentials, authentication material, recovery data, private free text, precise location, raw payload, or direct restricted user identifier. |
| Ingestion | `projects/streeling/.ai/specs/stg-107-mongo-bigquery-dataflow/spec.md` §1–§4 is authoritative for extraction, completeness, current-state DML, orchestration, IAM, static validation, and provider evidence. |

### Exact Source Classes

| Class | Exact collections | Mart relevance |
|---|---|---|
| Product | `users`, `teams`, `matches`, `substitutes`, `match_votes`, `offers` | Approved KPI sources; `offers` feeds pending offers. |
| Communications | `team_messages`, `team_message_replies`, `team_message_reactions`, `match_messages`, `match_message_replies`, `match_message_reactions` | Raw-only until a future approved metric. |
| Sensitive / operational | `refresh_tokens`, `user_devices`, `temp_users`, `deleted_users` | Restricted raw-only. |
| Relationship | `team_members` | Restricted raw-only. |

No `team_state`, user-progression, inferred, or dynamically discovered collection belongs to this contract.

### Terraform Responsibilities

| Responsibility | Direct path · owner |
|---|---|
| BigQuery | `infra/stg-api/bigquery/**` · dataset/raw/control/marts · separate state · #108 foundation with #107 current-state schema reconciliation. |
| Dataflow | `infra/stg-api/dataflow/**` · dated managed template worker/IAM/storage interface · separate state. |
| Workflows | `infra/stg-api/workflows/**` · parameterless 17-job orchestration/completeness/transactions/mart barrier · separate state. |
| Scheduler | `infra/stg-api/scheduler/**` · empty-body `03:00 UTC` invocation/identity · separate state. |

- Explicit variables/outputs only; no shared Terraform state and no analytics parent.
- #108 remains BigQuery foundation owner; #107 owns ingestion implementation and required current-state schema reconciliation.
- #107 supersedes every historical #109 ingestion mechanism; this file owns only analytics boundaries and KPI semantics.

### Dependencies and Risks

| Dependency / risk | Mitigation or evidence |
|---|---|
| #107 completeness | No physical delete or raw mutation without #107 fail-closed source/staging conservation. |
| No `acceptedAt` | Active matches remain daily `ACCEPTED` snapshots; no inferred acceptance history. |
| Raw sensitivity | Pipeline identities only; no dashboard/raw human principal from #109. |
| Physical deletion | Deliberate current-state policy; no BigQuery recovery history; Mongo remains operational source. |
| Provider/schema mutation | #107 human gates own plan/apply/data inspection and exact destructive confirmation. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Validation |
|---|---|---|---|
| E1 | AC1 | Human planning acceptance plus this reconciled contract | V0 |
| E2 | AC2 | #108 evidence plus #107 V1 schema review and human saved-plan/apply/provider receipts | V1 + provider |
| E3 | AC3 | #107 V1 static fan-in plus human format/init/validate/saved-plan/apply, Workflow compilation, and controlled DEV conservation/DML/mart receipts | V1 + provider |

### Terraform Declarative Evidence

Executable applicability: no. #107 owns V1 declaration/rendered-source/SQL/IAM/CD review plus human format/init/validate/saved-plan/apply and provider evidence; static review never claims external behavior.

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths |
|---|---|---|---|
| W109 | CTO | none | Reconcile #109 technical authority and remove operative superseded ingestion instructions in this spec. |
| W108 | CTO/human | W109 accepted | BigQuery foundation evidence under separate #108 gates. |
| W107 | CTO → `tch-developer` | #107 §§1–4 human-approved | Execute only #107 §4 DAG/envelopes; #109 creates no duplicate production package. |
| W109-H | Human | W109 evidence | Review/acceptance/lifecycle decision; no automatic closure. |

### Human Gates

1. #109 reconciliation review does not authorize implementation, provider access, data action, deployment, or lifecycle mutation.
2. #107 owns work-start, destructive schema confirmation, provider/data execution, implementation review, and closure gates.
3. #108 evidence remains independently attributable; #107 may reconcile schema only through its approved bounded package and later exact provider authorization.
