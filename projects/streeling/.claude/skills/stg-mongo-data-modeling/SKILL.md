---
name: stg-mongo-data-modeling
description: "Streeling (stg-api) MongoDB data-modeling convention: embedding entity data inside another entity's document for app-level read convenience is fine, but a normalized collection that mirrors the relational model must always exist alongside it, even when that normalized collection has no functional read use case today. Triggers when designing or reviewing a new Mongo collection/aggregate, or when embedding one entity's fields inside another entity's document, in stg-api."
---

Canonical content lives at `projects/streeling/.ai/skills/stg-mongo-data-modeling/SKILL.md` (single source of truth, shared with OpenCode). Read that file and follow it.
