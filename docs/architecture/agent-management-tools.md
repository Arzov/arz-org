# Interface Management Through Agent Tools

Work: Arzov/arz-org#280. Source: `apps/api/src/management-tools.ts`, `mcp.ts`, `app.ts`. Buttons remain available; tools use the same organization-scoped stores and existing actor/version constraints.

## Authority

| Boundary | Contract |
|---|---|
| Initiating identity | Short-lived run token identifies a person and fixed organization, never an admin supplied by model input |
| Current authority | Every MCP request rechecks account existence, password-rotation requirement and current membership/role; missing/removed users fail closed; role changes take effect on the next call |
| Role-based discovery | Admin-only definition/project/repository/label/member/organization tools are hidden from collaborators; direct calls still reject before dispatch. Tools supporting personal and organization resources remain visible for personal work and enforce scope/ownership at execution |
| Admin writes | Label vocabulary, member roles/removal, organization GitHub link and permanent task deletion require current admin |
| Other organization | Listing organizations never retargets the active run (a person in several organizations, from an older instance, needs a fresh selection/run) |
| Destruction | Typed confirmations plus explicit user intent; store last-admin, author, archive and version safeguards remain |
| Credentials | No password, MFA secret, API key, provider authorization code or invitation bearer input/output in generic management tools |

## Coverage

| Interface concern | Available tools |
|---|---|
| Label vocabulary | `list_labels`, `create_label`, `remove_label`; normalized/idempotent creation; old task labels survive vocabulary removal |
| Task CRUD | `create_task`, `get_task`, `list_tasks`, `update_task`, `archive_task`, `restore_task`, `delete_task` |
| Task assignment/filtering | `assigneeId` plus existing self-claim/release; `list_members`; archived/offset/limit filtering; organization/member constraints enforced |
| Task observations | `list_task_comments`, `add_task_comment`, `edit_task_comment`, `delete_task_comment`, `list_task_events`; authorship rules unchanged |
| Organization | `organization_get`, `organization_list`; an instance is one organization, so there is no creation tool |
| Members | `list_members`, `member_set_role`, `member_remove`; authorizing admin cannot remove the last admin |
| Linked GitHub organization | `organization_github_get`, `organization_github_link`, `organization_github_unlink`; link verifies initiating person's actual provider membership |
| Agents/skills/projects/repositories | Existing catalog, definition create/update/remove, personal fork, publication review, project/repository tools preserved |
| Personal diagnostics | `connection_status`, `runtime_options`, `runtime_usage` when services exist; status is a strict safe projection, not a login-code payload |
| Workspace | Existing worktree/environment tools plus `worktrees_mine`; existing ownership/conflict checks remain |

## Explicit Remaining Boundaries

This is not a claim that every UI action has a transport tool.

| Surface | Status / reason |
|---|---|
| Password, sign-in, MFA, recovery codes, provider OAuth/API key entry | User-mediated; possession of a run token/admin role does not replace proof of current credentials or provider consent |
| Invitation issuance/acceptance | No new tool; needs a token-safe handoff contract rather than returning bearer links to agent transcripts |
| Public server publishing/tunnel credentials | No new tool; instance-owner authority and exact exposure/secret gates require a separately bounded design |
| Logo upload/remove, full organization overview aggregation | UI remains; no new binary-upload or aggregate tool in this slice |
| Clone listing/explicit removal and task PR-link aggregation | Existing worktree/repository reads remain; dedicated UI-parity tools not added in this slice |
| Chat send/create/delete/stop, user organization-switch preference | No recursive agent spawning or silent change of run scope; handled by the user interface |
| Human local-test reports | No agent-report tool; agents never fabricate human observations |
| Navigation/theme/composer drafts | Browser-local state, not server administration |

## Operating Example

An admin requesting a task requiring `type:feature`: `list_labels` → reuse existing label, or `create_label` if absent → `create_task` with that label and eligible repository/PR references. No manual Tasks → Configuration step is required. The existing imported organization policy may require the type label; the product itself still permits unlabeled tasks.

Deployment and live-model acceptance are separate from source implementation. Existing running installations require an explicitly authorized update before advertising the new tools; imported skills remain database-owned and are not automatically rewritten by repository changes.
