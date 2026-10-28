# Managed Execution and Human Attribution

> **Superseded (2026-10-28).** The commit attribution builder (`<name> via Arzov Org`, a corporate service email) was never wired in and has been removed: commits use each person's own Git identity from their GitHub account, and email policies belong to each organization's skills. Kept as a historical record.

Approved change: replace harness-specific Workers with one logical `Worker`; inherit the CEO conversation's selected harness, model and authorized account reference. A delegated run freezes that selection; later chat changes affect future delegations, not an active run. Unsupported selection fails rather than silently choosing another account/model. Native chat/execution is not implemented yet; this slice adds tested contracts, not simulated sessions.

| Boundary | Rule |
|---|---|
| Platform credentials | Operator-configured service identity; users do not supply local Git credentials. Admin capability never grants the agent permission to bypass application approvals or branch protection |
| Human review | Collaborator completion requests enter `in_review`; only an authorized admin can accept as `done`; GitHub merge is not task acceptance |
| Git author | Human display name explicitly suffixed `via Arzov Org`; verified configured service email, no invented personal address |
| Git committer | Actual configured service identity; no global Git configuration changes |
| Provenance | Stable actor, Task, agent and run trailers plus the application's audit; no secrets in metadata |
| Subscription identity | Service tool credentials do not authorize pooled/shared AI subscriptions; provider-supported account rights still apply |
| Production/external state | No real service account, privilege elevation, OAuth, Git commit, PR, merge or cloud operation in this implementation |

The canonical-definition update requires an exact from/to revision reconciliation, preserving previous snapshot and task assignment history. Existing `worker-claude`/`worker-codex`/`worker-opencode` assignments remain historical references; new assignment uses `worker`. No deleting/reassigning user tasks or resetting identities.

The migration assumes a trusted stored projection: revision labels do not cryptographically authenticate old JSON. It validates skill key/name/project relationships and semantic inventory, checks every unchanged bundle against the desired snapshot, and allows hash changes only for the two intentionally updated shared instruction bundles. There is no independent golden historical snapshot digest. Historical assignee filters remain readable; retired agents cannot receive new assignments.

The initiating human's ID/role must remain attached to future service-executed work. A technically privileged GitHub/GCP identity is not an approval authority inside the application. Credentials stay outside Git; no platform connection or privilege grant is made by these contracts.
