---
name: stg-tch-mongo-data-modeling
key: arzov/stg-tch-mongo-data-modeling
description: "Streeling MongoDB embedding and functional-source-of-truth convention. Use when designing or reviewing collections or embedded entity data in stg-api."
---
# Streeling — MongoDB Data Modeling: Embed for Functional Reads

Scope: Streeling only, independent `Arzov/stg-api`; not company-wide. Resolve via `.ai/projects/registry.yaml` and `arz-tch-project-context`.

## The Rule

- It is fine — often correct — to **nest/embed** another entity's data inside a document for app-level convenience or read performance.
- Every relationship must retain a functional source of truth. A plain foreign-key reference is normalized by construction; an embedded relationship's owning aggregate is its source of truth when application behavior reads and maintains it.
- Do **not** create or retain a write-only collection solely as a normalized relational backup for a hypothetical future relational migration. That duplication adds write paths, indexes, failure modes, and drift risk without current product value.
- A future relational migration is a separately approved data-migration project. It must define the export/backfill, validation, cutover, and rollback evidence that it needs at that time.
- A separate collection is justified only when a current functional read, authorization, analytics, retention, audit, or integration requirement consumes it. Its requirements, consumers, and consistency model must be explicit at design time.

## Embed When

- The joined data is read together with its parent on a hot path, and a `$lookup` on every read would be wasteful.
- The embedded collection is bounded; unbounded arrays are a red flag for embedding.
- The embedded copy can tolerate being a point-in-time snapshot rather than always-live.

## Use a Plain Foreign-Key Reference When

- The joined data is read less often than the owning document, or only in specific detail views.
- A read-time `$lookup` keeps the relationship normalized without dual-write drift.

`Match.localId`/`visitId` illustrate this approach: they are references to teams and are resolved at read time. No `match_teams` collection is required.

## Retired Pattern: `team_members`

`Team.members` is embedded for team access, and `User.teams` supports user-team reads. The former `TeamMember` aggregate and `team_members` collection were a write-only relational backup with no functional read port or application read path, so they are not a pattern to replicate.

STG-240 removes that code and its `raw_team_members` analytics ingestion. Its authorized idempotent API startup migration drops the retired MongoDB collection after future writes stop. BigQuery state and table deletion remain separate manual operator actions after ingestion stops.

## Checklist for New or Changed Aggregates

1. Does this document embed another entity's fields for a current read path?
2. Which aggregate/document is the functional source of truth, and which current behavior reads it?
3. Does a separate collection have a named current consumer? If not, do not create it.
4. If it does, define every writer, reader, index, retention rule, and consistency boundary. Do not add a multi-document transaction merely because copies exist.
5. If the goal is a future relational migration, create a separate migration plan when that project is approved; do not retain an unused backup indefinitely.
