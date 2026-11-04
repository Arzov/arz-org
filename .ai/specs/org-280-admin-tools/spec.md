# Administrative Tool Parity

Central work: Arzov/arz-org#280 · existing isolated route `feat/org-280-port-paperclip` · dependency/source `d14b393` · PR #281 → dev.

## Intent and Approved Boundary

| Concern | Contract |
|---|---|
| Request | Human requested agent tools for interface management using the initiating user's admin permissions; buttons remain |
| Alignment | Connect: remove manual handoffs · Transcend: consistent actor-scoped automation |
| Priority | Label vocabulary management, then non-secret task and organization/member management and safe personal diagnostics |
| Authority | Re-read current account/membership/role for every MCP request; fixed run organization; no input actor/role override; last-admin and store constraints preserved |
| Discovery | User approved filtering the catalog by current organization role; shared discovery/dispatch predicate hides and denies admin-only operations; personal/organization mixed tools keep per-resource enforcement |
| Safety | Explicit typed confirmation for destructive tools; user-mediated passwords, MFA, provider authorization codes/API keys and invitation bearer tokens; no automatic publication/recursive Chat runs |
| Exclusions | No live installation mutation, credential activation, label creation in real organization, commit/push/merge/closure in this implementation slice |

## Delivery and Acceptance

1. Reuse existing published central route/Issue/PR, no duplicate hierarchy or worktree.
2. CEO authors tests first; freeze transport contracts.
3. Independent packages: management tool registry module; MCP/app integration; instruction parity inventory after exact names frozen.
4. CEO fan-in; full typecheck/build/coverage; mock external services; existing HTTP/store semantics preserved.

| Package | Owner / paths | Depends on |
|---|---|---|
| T | CEO · acceptance tests | none |
| A | Worker · `apps/api/src/management-tools.ts` | T Red |
| B | Worker · `apps/api/src/mcp.ts`, `app.ts` | frozen registry interface, T Red |
| C | CEO · built-in skills, README, inventory | A/B exact capability map |

## Test Contract

Admin label create/remove: normalization/idempotency, collaborator denial, fixed organization, assign new label to task. Current role revalidation: demotion denied, removal invalidates token, re-promotion recognized, must-change-password rejects. Task management: versioned archive/restore, typed admin delete, author/admin comment rules, events, bounded pagination and member assignment. Members: list, role update/removal with current admin, last-admin safeguards. Personal reads: initiating identity only, no raw credential objects. Unsupported sensitive flows documented explicitly, never claimed as implemented.

## Evidence

| Executor / stage | Evidence |
|---|---|
| Worker inventory | Read-only API/UI versus MCP comparison; actual gaps and stale run-token authority identified; no live data or secrets inspected |
| CEO Red | New registry missing; new MCP operations unknown; later real-store organization-create regression reproduced the persisted selection change |
| Worker A | New management registry; six initial focused tests passed; no writes outside registry |
| Worker B | MCP/app integration and fresh authority resolver; 17 initial tests passed; no test changes |
| CEO fix | Optional organization-store `remember` control defaults to existing UI behavior; Chat creation passes `remember:false`; regression verifies database preference, browser selection and fixed run scope |
| CEO focused | `pnpm exec vitest run tests/acceptance/management-tools.test.ts tests/acceptance/mcp-tasks.test.ts --maxWorkers=1` · 24 passed |
| CEO full | `pnpm test:coverage` · 700 tests passed in 105 files; statements97.45% (7903/8109), branches95.09% (5606/5895), functions97.43% (2281/2341), lines99.32% (5924/5964) |
| CEO source checks | `pnpm typecheck && pnpm build && git diff --check` · passed; existing >500 kB bundle advisory retained |
| Prior checks | First full command user-aborted; subsequent 699-test run passed assertions but failed branch coverage94.96%; neither is a passing final coverage result |
| Review | Fresh org-worker V1 found organization-selection mutation; CEO reproduced and corrected with real-store regression; mocked provider tests cover membership denial and sanitized diagnostics |
| Capability scope | Implemented core task/label/member/organization tools and diagnostics; exact coverage and remaining UI/user-mediated operations in `docs/architecture/agent-management-tools.md`; no universal UI-parity claim |
| Installation/Git | New tools not deployed; code remains local/uncommitted on the existing route; no commit, push, merge, closure or live-model execution |

### Fan-in

Label creation no longer requires manual UI in the implemented source. Current admin permission is rechecked for each call; collaborator assignment remains store-governed. Destructive operations retain literal confirmations and explicit human intent. No live labels were created or imported database-owned skills overwritten.

### Role-filtered update and waiver

The human requested role-based discovery, approved checkpoint/push and a data-preserving localhost update, and explicitly waived rerunning full coverage after repeated interruptions. CEO focused `pnpm exec vitest run tests/acceptance/mcp-tasks.test.ts tests/acceptance/management-tools.test.ts --maxWorkers=1` passed 25 tests; `pnpm typecheck && pnpm build && git diff --check` passed. A read-only worker review found no security findings in the scoped role filter. The final full `pnpm test:coverage` run was user-aborted; previous 700-test/95.09% coverage predates role filtering and is not current evidence. `V3 unverified`; residual risk: unobserved regressions or coverage shortfall in the final source. No user data, secrets, or provider identity changes are authorized by this waiver.
