# Unified Worker and Managed Identity — Evidence

> **Superseded (2026-10-28).** The commit attribution builder (`<name> via Arzov Org`, a corporate service email) was never wired in and has been removed: commits use each person's own Git identity from their GitHub account, and email policies belong to each organization's skills. Kept as a historical record.

## Delivery Boundary

| Concern | Result |
|---|---|
| Route | Existing `feat/org-280-port-paperclip` worktree; base `b9b9fee7997eabc73e080111c2bdc5194ec8bbd5`; no new worktree/branch |
| Agents | Active source definitions now CEO + Worker, both with three declared harness profiles; Worker runtime policy `inherit_parent` |
| Runtime inheritance | Tested immutable selection/provenance contract; native chat, subscriptions and delegated execution not implemented |
| Completion | Collaborator Submit for review action; versioned POST forces `in_review`; only admin with explicit acceptance can set `done` |
| Git attribution | Tested data-only builder; human author display name suffixed `via Arzov Org`, verified configured service email/committer, stable provenance trailers |
| Actual tools | No service credentials, Git executor, real commits, PRs, merges, global Git configuration or provider authentication activated |

## Test-First and Review

CEO wrote/froze changed topology, inheritance/attribution, reconciliation and review-request contracts before delegated production implementation. Initial Red observed old four-agent topology, missing domain contracts, missing reconciliation method, missing review route and missing UI action. After implementation, a fresh review found inconsistent legacy skill metadata accepted and historical assignment filters rejected. CEO added four regressions, observed all four Red, then delegated bounded repairs.

Final static re-review found the concrete regressions repaired under the trusted-projection model and no new high/medium blocker within that scope. Review did not execute tests or inspect the live database; CEO owns execution and fan-in.

## Registered Configuration Transition

| Field | Value |
|---|---|
| Registration | `config/reconciliations.yaml`, key `unified-worker-v1` |
| Before | `467f09771cbd513dfd68bd415a9bd5a1de52c47113cc45513c8e1bf2afaa40d4` |
| After | `b04e5c01d11ab6d3f513f219c0ddc8f1fa9c3daa52d5dd60a3ffbce430bacb1f` |
| Initial trace | `ARZ_TRACE_CONFIGURATION=true pnpm exec vitest run tests/acceptance/configuration.test.ts --reporter=verbose --silent=false` emitted the public before revision prior to source changes |
| Mutation | Additive migration `0002_configuration_changes.sql`; atomic snapshot/revision update and prior-snapshot audit |
| Preservation | No user/password/session reset, task reassignment, event rewrite or sequence reset; retired assignment references remain readable |

The migration validates identities, project scope, inventory and unchanged bundle hashes. Only the two deliberately changed shared bundles may change skill hashes. It assumes a trusted stored projection; source-revision labels do not cryptographically authenticate historical JSON, and there is no independent golden historical snapshot digest. Synthetic fixtures exercise preservation and fail-closed behavior; they are not a backup of real operational data.

## Final CEO-Executed Validation

| Command | Observed result |
|---|---|
| `pnpm test` | 160 passed; 18 files |
| `pnpm typecheck` | Passed |
| `pnpm build` | Passed; 24 modules transformed |
| `pnpm test:coverage` | Passed unchanged configured aggregate 95% thresholds |
| `pnpm audit --prod` | No known vulnerabilities reported; not a security guarantee |
| `docker compose config --quiet` | Passed |
| `git diff --check` | No tracked whitespace diagnostics |

| Aggregate coverage | Observed |
|---|---:|
| Statements | 97.30% — 1301/1337 |
| Branches | 95.29% — 911/956 |
| Functions | 99.07% — 321/324 |
| Lines | 99.31% — 1008/1015 |

Entrypoint exclusions and thresholds unchanged; metrics are not per-file guarantees. Tests use synthetic local SQLite and mocked HTTP, not external accounts or cloud services.

## Local Activation — CEO

After notifying the user of the bounded restart/reconciliation, executed `docker compose build && docker compose up -d --wait`. Existing persistent volume retained; container healthy on loopback port3000. Health returned `{"status":"ok"}` and root HTML referenced new `index-BNE3MQ8L.js` / existing `index-CxBTMsvS.css` assets. Left the app running. No credentials, cookies or real account/database contents read for smoke validation.

Removed three now-empty obsolete `agents/worker-{claude,codex,opencode}` directory shells only after verifying each empty with Read; exact nonrecursive `rmdir`. Registered worktrees and branch remained unchanged.

## Remaining Work

- Actual parent/Worker model selection in native sessions and service-side Git execution remain future integrations. These contracts alone do not establish credential permission, account entitlement, or subscription-sharing rights.
- The future runner must retain the initiating human's trusted ID/role; a privileged platform credential cannot substitute an application admin approval.
- No public deployment, real-browser/manual visual check, remote CI, backup/restore operation or independent live-user read-back performed.
- Commit, push, cloud deployment, publication, spend and outreach: NOT PERFORMED. Human acceptance and final task closure remain pending.

## Content-Only Reconciliation

| Field | Value |
|---|---|
| Trigger | Stored revision differs; no registered pair matches; organization, projects, agents and skill identities identical (skill descriptions count as text) |
| Effect | Snapshot/revision update plus `configuration_change` audit row, kind `content-only`, key `content-only-{uuid}` |
| Rejected | Skill identity or inventory, agent, project or inconsistent stored revision changes; fail closed with no mutation |
| Tests | `tests/acceptance/configuration-reconciliation.test.ts`: apply, repeated round trips, five rejection cases |
| Local dry run | Copy of the local volume database: `b04e5c01…` → `4ec1f9e6…` applied as `content-only`; prior `consolidate-workers` entry retained |
| Suite | `pnpm typecheck`, `pnpm test:coverage` (167 passed; 97.39% statements · 95.4% branches · 99.08% functions · 99.41% lines), `pnpm build` |
