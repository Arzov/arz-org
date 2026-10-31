# Web Local Validation — First Slice

## Current Experience — Simplified Chat Workflow

This section supersedes the earlier UI workflow below. Task details retain only **Work in Chat** for this workflow. Neither tasks nor Chat automatically display Testing panels, revision cards or report forms. The unsent task reference and persistent Chat/task association remain.

After implementation, the agent offers conversational visual review only when human visual inspection is relevant and the intended preview environment is verified LOC. Unknown environment requires verification or a question, never inference from localhost or Docker. User acceptance is required before preparing/updating a local preview. Feedback stays conversational; no published commit/revision selection or report form is required. Existing API records and migrations remain preserved, not exposed automatically by the UI.

The remaining sections document the prior implementation and historical checkpoints, not current UI acceptance.

Work: Arzov/arz-org#280 · [specification](../../.ai/specs/org-280-web-local-validation/spec.md).

## Ownership and Scope

| Concern | Contract |
|---|---|
| Code changes | Agents/runtimes edit on the server; this slice adds no local agent runtime or code editor |
| Delivery | Existing published GitHub branch resolved to an immutable full commit SHA; no Git write, push, merge or application publication from the validation panel |
| Interface | Task testing summary/history and linked Chat card; no Rust, native desktop app, local daemon or device pairing |
| Local execution | Manual commands in a fresh user-selected directory; the browser never installs dependencies, starts Docker or launches an emulator |
| Authority | PostgreSQL stores revision/report records; Git remains code authority; feedback never changes task lifecycle automatically |
| Evidence | Local outcomes are human-reported; they do not imply server execution, automated browser validation or successful remote integration |

## Web Workflow

1. Open an existing task. Its **Testing** summary loads independently from task details and shows the latest accessible published revision and latest human result when the accessible history is complete; otherwise it flags uncertainty.
2. Open **View testing history** to inspect revisions and feedback. Expand the separate **Local validation** panel when registering a new already-published branch.
3. Connect GitHub if required. Choose an eligible registered repository, enter a published branch and reviewed manual instructions. **Publish validation revision** resolves and stores the exact SHA; it does not create or push a branch.
4. Open **Work in Chat** to prepare a natural-language unsent draft. The prompt references the task; existing composer drafts require explicit replacement confirmation. Only the person pressing Send creates the task-linked Chat session and starts its server agent.
5. A task-linked Chat shows **Ready to test** for its latest accessible revision. Review its pinned SHA, manual instructions and copyable fresh-clone commands; the browser never prepares the clone or runs commands.
6. Manually test the pinned commit if appropriate. In Chat, explicitly choose **Works**, **Found a problem** or **Couldn't test**, enter the actual environment and observation, and save. Reports remain tied to the selected revision. Saving through task history reloads authoritative server history before updating its summary. If that refresh fails, cached evidence is hidden and the UI confirms that the report was saved but current history could not be verified.
7. The agent reads feedback with `list_task_validations`, works on code in its server workspace, and may register an already-published commit with `publish_task_validation`. Agents never submit a human local result or change task state based on validation evidence.

## Consistency and Security

| Condition | Behavior |
|---|---|
| Branch advances | Record another revision; never retarget old reports |
| Same request retried | Original result replayed; changed payload under the same request UUID returns409 |
| Archived task | History readable with current repository access; new revisions/reports require restore |
| Cross-task/organization revision | 404 before provider metadata is read |
| Repository access lost | Stored private branch/SHA/instructions/reports hidden; no fallback to cached private history |
| GitHub unavailable/disconnected | Explicit error, not successful empty history |
| Task repository registration removed | It does not broaden to another project repository; new writes fail eligibility |
| History bounds | Newest20 revisions, newest20 reports per revision; reads share the application write lock; latest result follows persisted report order; if revisions/reports are truncated or repository access is restricted, suppress an incomplete latest-result claim; full pagination deferred |
| Checkout unavailable | Stop and report blocked; never silently validate the latest branch instead of the pinned SHA |
| Local changes | Generated commands do not clean/reset/force an existing clone; use a new directory |
| Feedback drafts | Bound to their revision; retry preserves the operation key; switching revisions does not silently retarget a draft |

Forward PostgreSQL migration `0001_local_validation.sql` adds separate revision/report tables; `0002_chat_task.sql` adds an optional, cascading Chat-session/task association. A Chat receives task identity at explicit Send, validates the task within the initiating organization/project, and retains the association when listed or reopened. `ORG` tasks keep the task link without assigning the reserved scope as a selectable Chat project. Deleting a task removes its link but preserves the Chat. The deployed baseline and retained SQLite migrations remain unchanged. Existing SQLite transfer tools recognize only canonical legacy source tables while checking that all target application tables—including PostgreSQL-only tables—are empty.

## Local Pilot — CEO-Executed

| Item | Receipt |
|---|---|
| Source | `Arzov/arz-org`, published branch `feat/org-280-port-paperclip` |
| Pinned commit | `c854e9ed4440561d5dcc56dbb5bafa7f87cf1b29` |
| Location | Ignored `.runtime/local-validation-pilot/arz-org/`; separate from the live application and primary code checkout |
| Runtime | Existing Node `v24.22.0`, pnpm `10.14.0`; no global installation |
| Git | `gh repo clone ... -- --no-checkout --single-branch --branch feat/org-280-port-paperclip`, then detached checkout of the pinned SHA; remote and HEAD verified |
| Dependencies | `pnpm install --frozen-lockfile --ignore-scripts --store-dir ../pnpm-store` passed; isolated package store; dependency lifecycle scripts deliberately disabled |
| Build | `pnpm build` passed: 2315 modules; existing bundle-size advisory retained |
| Source integrity | `git status --short` remained empty; final HEAD remained the pinned published commit |
| Boundary | Clone/build rehearsal of the published baseline; not evidence that this uncommitted new feature has been delivered through GitHub or deployed |

## Validation and Remaining Work

| Check | State |
|---|---|
| Test-first | Initial12 API/provider failures and missing UI module observed before production; stale-history regression reproduced before correction |
| Automated boundaries | Isolated PGlite; mocked GitHub/HTTP/clipboard; web component tests; no live database/credential reads |
| Migration | Baseline-only PostgreSQL upgrade/idempotent reopening preserves task records and events; concurrent request replay tested |
| Review | Fresh worker identified history-overwrite, preview-bootstrap, GitHub identity-generation and truncated-result risks; CEO fixed them and added focused regressions; human graphical review remains pending |
| Final checks | CEO `pnpm test:coverage`: 730 passed across108 files; statements97.40% (8261/8481), branches95.03% (6081/6399), functions97.43% (2359/2421), lines99.37% (6155/6194); `pnpm typecheck`, `pnpm build`, `git diff --check` passed |
| Authentication | Actual GitHub connection status is checked before the validation provider is used; service construction alone does not establish login |
| Chat | MCP run-token tests cover feedback lookup, disconnected/denied GitHub, archived tasks, expected-commit mismatch and publishing a new immutable revision; Task→Chat tests cover an unsent draft with no task mutation |
| Preview | Chat-first card, task summary/history and handoff are available in the isolated synthetic preview; it has no model runtime, so drafts can be inspected but not sent |
| Deferred | Automatic local preparation/Docker/device control; SDK/emulator installation; screenshots/uploads; Rust/desktop work; remote-public access activation |
| Deployment | Main installation update: NOT PERFORMED; habitual app remains on the prior PostgreSQL checkpoint. Human separately authorized the [synthetic localhost:3001 preview](local-validation-preview.md) |
| Publication/commit | No new code commit/push/merge authorized by this implementation request |
