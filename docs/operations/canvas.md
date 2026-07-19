# Local Canvas — Future Implementation Contract

Canvas is approved only as a future local application under `apps/canvas/`. This agent-layer slice creates no Canvas application, package, container, hosting, domain, deployment, telemetry, or remote-database artifact.

## Runtime Boundary

- Bind to loopback by default and expose no public listener.
- Run locally only; no hosting or deployment path exists.
- Synchronization is one-way: GitHub → local Canvas. There are no mutation routes, GraphQL mutations, write tokens, Issue edits, comments, labels, or PR actions.
- Read central `Arzov/arz-workspace` Issue metadata: labels, milestones, assignees, one-level parent/child relationships, and linked PR state.

## Credential Safety

- A fine-grained read-only GitHub credential is read by server-side code from a local secret source.
- The token never enters browser bundles, public environment variables, HTML/JSON responses, logs, repository files, snapshots, tests, telemetry, or error messages.
- Missing/invalid credentials fail safely and may fall back only to a token-free local snapshot.

## Refresh and Snapshot

- Fetch on startup and explicit manual refresh; no hidden write-capable background synchronization.
- Store only normalized non-secret Issue metadata in a local ignored snapshot.
- Show the last successful sync time and visibly distinguish live, stale, and offline snapshot states.
- Snapshot corruption or an individual malformed Issue is isolated and shown as a metadata error; one bad item must not break the board.

## Validation for the Future Slice

The later implementation requires tests for read-only API behavior, pagination, hierarchy/PR normalization, token redaction, snapshot atomicity/corruption, stale/offline fallback, malformed-item isolation, GET-only browser endpoints, loopback binding, and absence of deployment/telemetry/remote storage. Clean coverage and all normal quality gates apply to that executable slice.
