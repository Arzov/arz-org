---
name: stg-mongo-data-modeling
description: "Streeling MongoDB data-modeling and collection-lifecycle convention. Use when designing, reviewing, retaining, or retiring embedded and normalized MongoDB data in stg-api."
---

# Streeling — MongoDB Data Modeling and Collection Lifecycle

CEO-approved convention (`fjbarrientosg`). Applies to `Arzov/stg-api`.

## Source of Truth

- Every relationship has one declared authoritative representation.
- Embedding is allowed for bounded, hot read paths; declare synchronization and staleness behavior.
- A normalized collection is optional, not automatic. Add one only for a documented query, recovery, audit, or integration need that cannot be met by the authoritative representation.
- A write-only duplicate without an approved retention purpose is technical debt, not a backup.

## Collection Lifecycle

1. Before adding or retaining a duplicate → record owner, consumers, retention purpose, consistency contract, and removal condition.
2. When no consumer or approved retention purpose remains → stop writes and downstream ingestion first.
3. Retire code and declarative ownership before deleting data.
4. Use an idempotent, tested startup migration only when an authorized environment must remove a legacy collection.
5. A deletion needs exact human authorization for the environment; record the provider receipt after execution.

## Design Guide

| Need | Design |
|---|---|
| Bounded related data on a hot read path | Embed it; keep the authoritative representation explicit. |
| Query requires an independent relationship model | Use a normalized collection with documented consumers. |
| No consumer or retention purpose | Do not duplicate; retire any legacy collection through the lifecycle above. |
| Read-time join suffices | Store foreign keys and use `$lookup`; avoid a duplicate collection. |

## Checklist

1. What representation is authoritative?
2. Who reads each duplicate and why?
3. What write paths synchronize it?
4. What retention or removal condition applies?
5. Does deletion require a migration, provider action, or both?
