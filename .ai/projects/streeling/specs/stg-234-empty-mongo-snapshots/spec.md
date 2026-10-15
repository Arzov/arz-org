# Specification — Synchronize Empty Mongo Snapshots

Slug: `stg-empty-mongo-snapshots`
Central work: `Arzov/arz-org#234`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | approved |

## 1. Intent — WHAT/WHY

### Problem

A successful Dataflow extraction of an empty MongoDB collection fails the Workflow before the current BigQuery snapshot can be cleared. MongoDB is the source of truth.

### Decision Filter

Entertain: no · Connect: no · Transcend: yes

### Requirements

- R1: A `JOB_STATE_DONE` extraction with zero rows clears the matching `raw_*` table.
- R2: A Dataflow launch, inspection, or terminal-state failure still fails the Workflow.
- R3: Every `raw_*` table remains a current MongoDB snapshot, including deletions.

### Done When

- [ ] AC1: A successful empty `offers` extraction completes the Workflow without `collection_snapshot` failure.
- [ ] AC2: The matching `raw_offers` snapshot contains zero rows after that extraction.
- [ ] AC3: Dataflow failure paths remain failures and preserve their explicit stage evidence.
- [ ] AC4: Static and provider evidence maps the deployed DEV behavior to AC1–AC3.

### Not Included

- Changing mart retention: status KPIs retain their daily values; creation and total KPIs keep their current recomputation behavior.
- Restoring deleted MongoDB documents.
- Deploying or executing the changed infrastructure without exact authorization.

## 2. Delivery Plan — HOW

### Approach

Remove the empty-extraction assertion from the shared atomic snapshot SQL. The existing `MERGE` already deletes target records absent from a successful source snapshot.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Snapshot SQL | `stg-infra/infra/stg-api/dataflow/sql/apply_snapshot.sql.tmpl` | `fix/stg-234-empty-mongo-snapshots` |
| Coordination spec | `projects/streeling/.ai/specs/stg-234-empty-mongo-snapshots/spec.md` | `stg/234-empty-mongo-snapshots` |
| DEV deployment | `Arzov/stg-infra` Actions | Separate exact authorization |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Successful but anomalous empty extraction clears a raw table | Accepted: MongoDB is the source of truth; Dataflow non-success remains a failure |
| Historical mart interpretation | Approved: preserve current mart behavior; this change affects only `raw_*` snapshots |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1–AC3 | Static SQL and Workflow review | `apply_snapshot.sql.tmpl`, `mongo_analytics.yaml.tmpl` | V1 |
| E2 | AC4 | Authorized DEV workflow receipt | `Arzov/stg-infra` Actions | Provider evidence |

### Technology Tests

Executable applicability: no — declarative SQL and workflow configuration.

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO | none | Freeze mart-retention decision and static validation contract | approved |
| W2 | CEO | W1 | Snapshot SQL update and static validation | approved |
| W3 | CEO | W2 | Authorized DEV deployment and provider receipt | Exact deployment authorization |
