# Arzov Org

A self-hosted workspace where any organization's people and AI agents plan, track and do work together. **Local preview: authenticated multi-organization workspace, Chat on Claude Code, Codex or OpenCode, persisted Tasks board/list, database-owned definitions, and GitHub work through each person's own login, in worktrees and a sandbox.** The app knows no particular company or repository: each organization brings its own definitions, repositories and way of working.

## Run Locally with Docker

Requirements: Docker Engine/Desktop with Compose. For a **fresh installation**, manually copy `.env.example` to ignored `.env`, generate a private `ARZ_DB_PASSWORD`, and set `DATABASE_URL=postgresql://arzov:<percent-encoded-password>@db:5432/arzov` using the same password (without angle brackets). Both variables are required; the checked-in placeholders are not usable credentials. Do not commit `.env` or share rendered Compose configuration. Run from this repository checkout:

```sh
docker compose up --build -d
docker compose ps
```

Open `http://localhost:3000`. The application is published on loopback only and runs as a non-root user. PostgreSQL persists operational records in private `db-data`; `app-data` retains the authentication secret, setup token and private application files. Per-user CLI logins remain in `agent-home`.

**Existing SQLite installation: do not run this as an in-place upgrade.** Back up SQLite (including WAL/SHM), its matching auth secret and all private volumes first. Startup fails closed while `ARZ_DATA_DIR/app.sqlite` exists; no automatic migration occurs. Do not reset `app-data` or move/delete the file to bypass the guard. The tested `apps/api/src/database-cli.ts` supports explicitly authorized snapshot, transfer and full-content verification. The migrated local ORG-280 installation uses the private environment and separate target-volume override in the [cutover record](docs/architecture/postgres-cutover.md), not the fresh-install defaults above.

PostgreSQL is a fourth service, **db**, pinned to PostgreSQL 17 on a private internal network shared only with the api. It has no published host port, front/workspace access, application files or CLI logins. The api waits for its healthcheck before starting. The three application services are described below.

The three application services are **app**, the front (the web app's static files and a proxy to the api; the only published port, with no data or logins), **api** (API, agents and connectors; reached only through the front) and **workspace**, where worktrees are built and tested. The workspace preinstalls no language or database: agents read each repository, then install what it needs without root through pixi (conda-forge: Node, Python, Go, Java, Ruby, PostgreSQL, MySQL, Redis, MongoDB…), start its services on their own ports and run commands, with the `env_up`/`env_exec`/`env_status`/`env_down` tools. Nothing is written into the repository. The workspace shares only the `workspaces` volume and a socket folder with the api (no network between them), is on Docker's default bridge network for downloads (each environment gets its own private network with internet, through pasta), never sees the api's data or logins, and runs every command in bubblewrap with only that person's worktree in view. Each environment has its own process numbers and `/proc` (the workspace container runs with unmasked system paths for this, still unprivileged and without capabilities), so none sees or signals another's processes; on hosts that forbid it the workspace says so at startup. Each environment gets 2 CPUs (by affinity) and 4 GB of memory (a watchdog stops everything it runs above that), inside a 4 CPU / 8 GB container; worktrees, environments and the package cache share a 40 GB quota, freed by removing the least recently used environments. Services stop after 30 minutes without use and are removed with their worktree. Git is not available inside it (commits and pushes stay in the api, with the person's own GitHub login).

1. First run: the server has no accounts and shows **Set up Arzov Org**. An authorized operator reads the one-time token on the host: `docker compose exec api cat /data/setup-token`. Do not paste it into chat, logs, screenshots or Git.
2. Enter the token, your name, email and password, and the first organization's name and key. You become the instance owner and that organization's admin; the token file is deleted. There is no default account, initial password or public signup: everyone else joins by invitation.
3. Use Overview, Chat, Tasks, Workspaces, Projects, Agents, Skills, Members and Connectors. Workspaces lists your worktrees (whether each holds uncommitted or unpushed work), their environments and services, and who else works where; you stop or remove an environment, or remove a worktree after a confirmation that warns when work would be lost. In Chat, workspace steps read as what happened ("Workspace · npm test"), and what a command prints appears in the work log as it runs. Overview shows the organization at a glance; admins set its photo (PNG, JPEG, GIF or WebP up to 1 MB, checked by its bytes; no SVG), shown in the sidebar too. New organizations start with a CEO and reserved `ORG` scope; admins manage definitions and invite members. Each organization has its own definitions, tasks, chats and invitations; a person can be admin in one and collaborator in another. Invitations are single-use and expire after 24 hours; existing accounts sign in to join.
4. `docker compose down` stops the service and preserves its volume. Never add `--volumes` as routine cleanup: it destroys installation data.

See [container operations](docker/README.md) and [first access](docs/installation/local.md).

### Publishing and two-step verification

The server owner opens **Publishing** and picks how the app is reachable; the app runs `cloudflared` or `ngrok` inside the container (no extra privileges):

| Mode | Reach | Needs |
|---|---|---|
| Off | This computer only | — |
| Cloudflare Tunnel with my domain | The internet, on a stable hostname of your own (for example `org.example.com`) | A domain whose DNS is on Cloudflare, a tunnel token, and a route (hostname → `HTTP app:8080`, the front service; shown on the Publishing page) in the tunnel |
| ngrok (free account) | The internet, on the one fixed address (`your-name.ngrok-free.dev`) your free ngrok account includes, so no domain is needed | An ngrok account, its fixed domain and its authtoken. Free plan: 1 GB transfer and 20,000 requests a month |

- Tokens are write-only: stored privately under `/data/publication` (mode 0600), passed to `cloudflared`/`ngrok` by file, never in arguments, never shown again.
- **Two-step verification (TOTP)** is optional but recommended, above all when public: Publishing warns how many accounts lack it and never blocks. Codes work once (spaces are ignored), one step of clock drift is tolerated, backup codes work once, and 5 wrong codes lock a person out for five minutes (the sign-in says so).
- While published, the published HTTPS address is a trusted origin, cookies on it are `Secure`, and HSTS is sent; client addresses come from the tunnel's forwarding header (loopback only). A restart restores the last mode; a failed start leaves publishing off and shows why.
- This still has no recovery interface or complete audit trail: treat public mode as an early-access feature.

## Implemented and Deferred

| Implemented | Not yet implemented |
|---|---|
| Multiple organizations; per-organization agents, skills, projects and repositories; task archive and administrator-only deletion | Per-project restricted membership |
| Primary agents with direct nondelegating subagents across three harnesses; immutable, always-included `org-*` system skills | Per-person OS users (see agent access below) |
| Better Auth, token-protected first setup, revocable cookies | Agent-driven definition editing, PR approval and release automation |
| Hashed, expiring, single-use collaborator invitation tokens | Google Drive, GCP and GitHub write operations |
| PostgreSQL/Drizzle migrations; explicit SQLite snapshot/transfer/verification CLI; agent/skill version history; private personal skills and reviewed organization publication | Automatic import, backup and recovery |
| Responsive sidebar, light/dark theme, seven-lane board/list and task details | Backups/recovery automation, audit trail |
| In-app publishing (Cloudflare Tunnel on your own domain, ngrok fixed address) and optional TOTP two-step verification | Custom-domain automation |
| Tasks: markdown Objective + checklist, organization labels (an admin-managed vocabulary that replaces task type and department; Tasks → Configuration) with filter, registered repository and manual PR references; per-organization scope/counters, priority, target date; acceptance/cancellation requires resolution; comments (observations that never change the task: author edits, author or admin deletes) | Worktree creation when a task starts; connectors and release activation |
| Chat sessions with a primary agent, runtime (Claude Code, Codex, OpenCode), model and effort; direct native subagents; MCP task and repository tools | Automatic cleanup of idle worktrees |
| GitHub reads: agent tools and automatic/explicit PR lookups through the viewer's own connected `gh` CLI | Pooled accounts |
| Local copies: a shared read-only mirror per repository under `ARZ_REPOS_DIR` (default `/data/repos`), a personal bare copy (history only) in each person's own home (`~/repos/<owner>/<repo>.git`) made and kept current with their own `gh` login; git authenticates through `gh`; commits use the person's own Git identity (taken from their GitHub account when they connect it: profile name and primary verified email, else public email, else GitHub's noreply address; never overwritten afterwards, changeable in Connectors → Git identity or by their agent with `git_identity_set`); any repository GitHub lets that person read (registered ones belong to projects, others are work without a project); startup isolation self-test (`GET /api/sandbox`, admins) | Per-organization approval policies for merges |
| Agent access: agents always run commands and change files, but only where the startup self-test proves the sandbox works (fail closed to read-only); there is no per-organization switch. Each run is wrapped in bubblewrap: the system is read-only, the app's data folder, every home and `/tmp` are hidden, and only the person's own home and the run's folder come back writable; network stays open and `git`/`gh` use the person's own GitHub login, so GitHub's permissions (including branch protection) are the limit | Hiding processes between concurrent runs (this host cannot mount a private `/proc`), so another run's command line is visible to it |
| Worktrees are mandatory: every change happens in one (`worktree_create`/`worktree_list`/`worktree_remove` tools and `/api/worktrees`), in the `workspaces` volume at `/workspaces/<ORG>/<person>/<owner>/<repo>/<id>` (`ARZ_WORKSPACES_DIR`), apart from the homes that keep logins. Copies are bare, so there is nothing to edit outside a worktree; a run's sandbox shows only the person's own folder in that organization. Each worktree has a branch the agent names; nothing prescribes branch names or a workflow. A registry warns, instead of colliding, when another person works on the same branch or holds the task, and forces nothing without the person's say-so | |
| One responsible person per task (collaborators take free tasks or release their own; admins assign; agents act as the person: `assignee: "me"`), shown on cards, filterable | |

Profiles are metadata, not authenticated or running providers. Opening the catalog starts no agent or external connection. Phase 4 code (free labels, full repository identities and manual PR references) is built into the current local container; browser acceptance of these Phase 4 controls remains pending. Phases 5–7 remain deferred: per-organization GitHub binding, definitions backup, secure exposure. None authorizes public access.

## Ownership and Sources

| Concern | Source |
|---|---|
| Organization definitions and runtime instructions | Per-organization PostgreSQL records; versioned agents/skills and definition-change `ORG` tasks, not Git files |
| System definitions | `packages/definitions/builtins/`: immutable `org-*` skills included on every agent; default CEO |
| Import source | A folder with `config/`, `organization/`, `projects/`, `agents/`, `skills/` ; explicit import (operator command or the `definitions_import` agent tool), never automatic Git synchronization |
| Web/backend | `apps/web/`, `apps/api/` |
| Definitions, import validation and PostgreSQL adapters | `packages/definitions/`, `packages/configuration/`, `packages/persistence/` |
| Operational data | Private PostgreSQL volume: accounts, sessions, invitation digests, tasks and organization definitions; separate application/auth-secret and CLI-login volumes |
| Persistence contract | [Ownership](docs/architecture/persistence-ownership.md); Git is not a bidirectional sync target |
| Acceptance and evidence | `tests/acceptance/`; [first-slice contract](docs/architecture/first-slice.md) and [validation](docs/architecture/validation.md) are historical slice records, not current verification |
| Task workflow | [Task contract](packages/definitions/builtins/skills/org-tasks/references/task-policy.md); [workspace contract](docs/architecture/tasks-slice.md) and [validation](docs/architecture/tasks-validation.md) retain historical evidence |

## Organization Definitions

The database is the source of truth per organization. Startup does not reconcile Git content or require `ARZ_CONFIG_ROOT`. Existing definition folders are optional [explicit import inputs](docs/installation/local.md#explicit-definition-import-and-upgrades); editing them does not change an organization's runtime.

| Definition | Rule |
|---|---|
| Agents | Admin-managed; at least one primary remains. Runtime supports primaries and their direct nondelegating subagents only; deeper reporting hierarchies are rejected. New organizations start with CEO, not a mandatory Worker |
| Projects and repositories | Admin-managed database records; prefix scopes new identifiers, never rewrites issued ones. Reserved `ORG` permits direct admin repository registration, not prefix/project-identity changes |
| Skills | Immutable `org-*` system skills always included; organization skills shared; personal skills private to their owner. Forks do not shadow organization runtime skills |
| Changes and review | Admin direct changes record closed `ORG` tasks. Collaborator publication creates a tracking `ORG` task; an admin reviews the immutable submitted files under Skills → Pending publications and approves or rejects there. The task never decides anything and is closed by the system for traceability |
| Concurrent edits | Current `version` required; stale writes return `409`. Reload before retrying; no blind overwrite |
| File layout | File/ancestor conflicts rejected; generated runtime paths preflighted before writes, including personal and imported compatibility namespaces |

The product assumes no branch model: how a company branches, opens pull requests and merges lives in its own skills. Admins may optionally describe a branch model on a project's repository (informational only; Projects shows it). This metadata never authorizes Git writes or branch deletion.

Prior SQLite migrations, snapshots and reconciliation records are historical, not PostgreSQL upgrade/recovery guarantees. Legacy SQLite migrations and the native SQLite dependency remain only for explicit offline transfer. Definition import is not database migration; no reset or automatic snapshot recovery. Follow the [migration contract](docs/architecture/postgres-migration.md) before any existing-installation cutover.

## Development and Validation

### Web Local Validation

Task details offers **Work in Chat**, opening an unsent task reference; only explicit Send creates a task-linked session and starts an agent. Tasks and Chat contain no automatic Testing panels, revision cards or feedback forms. After implementation, the agent offers conversational visual review only for changes needing human visual inspection and a verified LOC preview. User acceptance precedes preview preparation; localhost or Docker alone does not establish LOC. Existing validation records/APIs remain preserved but are not prerequisites for this flow. No automatic local commands, publication, installation or task closure. See the [current workflow and historical evidence](docs/architecture/local-validation.md).

An isolated synthetic preview is available on `http://localhost:3001`; account, GitHub and repository data are fake. The preview has no real model runtime, so Chat handoff fills an unsent draft but cannot send it. After human visual acceptance, the real `http://localhost:3000` installation was updated to code checkpoint `00169dd` with retained data and logins; use the [current local operator receipt](docs/architecture/postgres-cutover.md#accepted-chat-update--00169dd) for its image/volume overrides. Live-model behavior remains to be checked by the user. Local helper, managed emulator/device execution, Rust and desktop packaging remain deferred.

### Checks

Agent management tools now cover admin label vocabulary, task archive/restore/deletion, comment editing/deletion/history, members/roles, organization creation and GitHub association, personal runtime diagnostics and own-worktree state alongside existing definition tools. Each MCP request rechecks current account/membership authority; creating an organization from Chat does not change the user's selected organization. Typed destructive confirmations remain. Password/MFA/OAuth secrets, invitations, public server publishing, binary logo upload and other remaining UI-only operations are explicitly inventoried in [agent management tool coverage](docs/architecture/agent-management-tools.md); this is not full UI parity. These source changes require an authorized installation update before they appear in existing Chat runtimes.

Requirements: Node 24.11–24.x, pnpm 10.14.0 and an operator-provided PostgreSQL database. Before starting the native API, privately export `DATABASE_URL` with a `postgres://` or `postgresql://` URL for that database (use its reachable host, not Compose-only `db`). The API requires it and has no SQLite fallback. Keep `ARZ_DATA_DIR` for auth-secret, setup tokens and private runtime files. The retained SQLite dependency is for explicit offline transfer only and may require the platform's compiler toolchain.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm build
pnpm test:coverage
```

`pnpm dev` runs the loopback API; `pnpm dev:web` runs Vite with an API proxy. Prefer the built same-origin application for full authentication testing; see [local installation](docs/installation/local.md). No real external service or provider credentials are used by the automated suite.

Coverage thresholds: 95% configured statements, branches, functions and lines. Entry files `main.ts`/`main.tsx` are excluded from unit metrics; container startup/static-serving smoke checks complement those tests, not equivalent full browser validation.

## Work Boundaries

- Preserve unrelated work; commits/pushes require explicit authorization. No automatic skill candidates or incidental source updates.
- Skill names are lowercase slugs; `org-*` is reserved for system skills. How an organization names its own skills is up to it.
- Secrets and runtime identities never enter Git. Existing signing-repository, production, irreversible-action and provider-authorization gates remain applicable.

## Task Board Rules

- Archive hides a task from the board (Show archived lists them) and keeps it read-only until restored; deleting a task is permanent, administrator-only and requires typing `delete`. Chat sessions can be deleted by their owner when no run is active (messages, runs and activity are removed; runtime CLIs may keep their own transcripts in the private volume).
- Create starts in Backlog; tasks are not assigned to agents (the retired `assignee_agent_key` column is kept only as history) and work happens in Chat sessions. All current active collaborators share the organization's projects; per-project restricted membership is not implemented.
- Native drag supports nonterminal transitions; Task details provides a keyboard-accessible status selector. Accepting, cancelling and reopening need the typed confirmation in details (and a resolution comment to close or cancel), for admins and collaborators alike.
- Saves require the current version and an effective change. Conflict responses do not overwrite another editor or produce phantom activity; reload before retrying.
- Offset pagination may observe concurrent collection changes. Loaded counts are explicit; exhausted pages offer reconciliation by reloading, not an infinite Load more loop.
- Labels are the organization's own vocabulary, managed by admins (Tasks → Configuration; no task type or department): a task can only carry vocabulary labels, or ones it already has. ≤20 raw entries, each 1–40 JavaScript characters after NFKC/trim/collapsed spaces/lowercase; control/format characters rejected, first-order deduplication, exact normalized `label` filter.
- `repositories` in HTTP/MCP use registered full `owner/name`; legacy short names only if unambiguous. Ordinary tasks use their project's repositories; `ORG` uses the active organization's registry union. Manual `pullRequests: { repository, number }[]`: ≤20, positive safe-integer numbers, registered AND attached repository, case-insensitive deduplication. Saving offline is unverified; detaching requires removing dependent PR refs in the same versioned patch, without discarding stranded historical refs. [Task policy](packages/definitions/builtins/skills/org-tasks/references/task-policy.md#task-record).

## Managed Identity and Review

- Work happens in private **Chat** sessions, not Tasks. Select an organization primary, runtime, model and effort; direct subagents inherit runtime/model/account. Instructions and skills come from database definitions plus always-included system skills, not repository agent files. Each run gets a short-lived loopback MCP bearer token acting with the same role as its human (an admin's agent can manage skills, agents, projects, repositories, publications and import a definitions folder from the person's own home through MCP tools; a collaborator's agent stays at collaborator authority). Restarts mark interrupted runs failed. Each person connects their own account in **Connectors**; runs use that sender's logins. See [container operations](docker/README.md).
- UI: custom themed controls only (Radix primitives for select, checkbox and menus; lucide icons; Inter; graphite and Arzov-blue OKLCH palette adapted from the shadcn new-york theme used by Paperclip), light and dark, reviewed with a design-quality skill. The chat follows a Codex Desktop layout: chats rail, centred conversation, docked composer with agent/runtime/model/effort pills; Enter sends, Shift+Enter adds a line.
- **Connectors** (admins: Organization and Mine tabs; collaborators: their own connectors only): Claude Code (subscription sign-in with a pasted code), Codex (`codex login --device-auth`: open the link, type the code), OpenCode Go (API key from opencode.ai/auth, written only to OpenCode's private `auth.json`; free OpenCode Zen models work without it), GitHub (`gh auth login --web` device code, with the `user:email` scope for the Git identity). A linked GitHub organization is optional and never blocks anyone: members outside it are only warned, and Projects shows each person what GitHub lets them do in every registered repository (You can push / Read only / No access / Connect GitHub). Each user has a private home `/home/node/users/<userId>` (mode 0700) in the `agent-home` volume; every CLI started for that person (logins, usage, runtime catalog, chat runs, GitHub reads, agent MCP repository tools, PR lookups) runs with `HOME` and `CLAUDE_CONFIG_DIR`/`CODEX_HOME`/`GH_CONFIG_DIR` there, so each person uses their own subscriptions and GitHub permissions. Missing GitHub access is reported ("You don't have access to acme/x on GitHub.", "Connect GitHub in Connectors…"); PR lookups skip and name repositories the viewer cannot read. Isolation is by directory (one OS user): Claude file tools deny `//home/node/users/**`, OpenCode denies external directories; Codex's read-only sandbox can still read outside its working directory (accepted risk for invited teams). Logins never enter Git or the database.
- Agent, runtime, model and effort can change on any message of a session. Each (agent, runtime) keeps its own CLI session; when a runtime starts or resumes, the app prepends the chat messages it has not seen (most recent first within about 24,000 characters), so switching keeps the conversation.
- Runs are non-interactive: Claude Code `-p` with `--tools Read Grep Glob Agent`; Codex `exec -s read-only`, `approval_policy=never`, apps/browser/computer use disabled and Arzov MCP tools pre-approved; OpenCode `run` with write/edit/bash/patch off and ask-permission denied. Each harness receives the selected primary and its direct nondelegating subagents, not fixed CEO/Worker files. Runs never pause for user input and time out after 15 minutes.
- Live activity: each answer has a collapsible work block (open while running, `Worked for …` after) listing thinking, tool use (file reads, commands, MCP calls) and Worker delegations, with Worker steps indented and its reports inside. Thinking comes from Codex reasoning summaries (`model_reasoning_summary="concise"`) and OpenCode `--thinking`; Claude Code withholds thinking text, so it appears as a step without content. **Stop** (the Send button while running) aborts the CLI (SIGTERM) and marks the run stopped; sending a new message continues the session. Failures are classified: usage, rate or credit limits (`limit`) suggest switching runtime or model; missing sign-in (`auth`) points to Connectors; runtimes the person has not connected are disabled in the composer. Codex does not always report Worker spawns in `exec --json`, so Codex delegations may appear only as the CEO's answer.
- PRs link automatically by case-insensitive task identifier in branch/title/body (100 recent PRs/repository); explicit saved references are also looked up beyond that window and merged/deduplicated by repository+number. Viewer-only reads/cache (one minute) use that person's GitHub access; no writes or account pooling. Cards/rows show repository tags and PR counts by state; details list PRs and retain saved references offline. Loading/error/retry, limited recent-window results, inaccessible repositories and unavailable PRs never mean “None found”; missing explicit PRs do not prove repository denial. Refresh after task-version changes; no private GitHub metadata is persisted.
- Agents are shown as an organization chart: primaries and their direct subagents. Admin edits create database versions and closed `ORG` tasks; they do not write `agents/{key}/` or wait for Git approval. Skill publication review uses the submitted snapshot, not later edits to the personal fork.
- Anyone, admin or collaborator, may close (accept) a task from any open status with a resolution comment; finished work stays editable. Tasks have no special flows: a skill publication is approved or rejected by an admin in Skills, independent of its tracking task.
- Connectors shows the person's provider usage, cached for a minute (**Refresh usage** rereads): Claude Code `claude -p /usage` (session and weekly limits, answered locally without a model call), Codex `app-server` `account/rateLimits/read` (plan, 5-hour and weekly windows), OpenCode `opencode stats --days 7` (local spend and tokens; OpenCode Go quotas are not exposed by the CLI).
- Design system: [apps/web/DESIGN.md](apps/web/DESIGN.md) (palette, semantic light/dark tokens, typography, spacing, components); values live only in `apps/web/src/design/tokens.css`.
- service/platform privileges never convert the initiating human into an application admin.
- Commits are the person's own (their Git identity, their GitHub login). The product imposes no email domain, branch names or pull request flow: each organization defines those in its skills.
- Platform tool centralization does not authorize pooled AI subscriptions, branch-protection bypass, automatic merges, deployments, or production changes. [Managed-execution contract](docs/architecture/managed-execution.md) · [historical validation](docs/architecture/managed-execution-validation.md). Phase 2/3 browser success is human-reported; this Phase 4 documentation supplies no agent browser/live-provider checks, deployment, or commit/push commitment. CEO validates final implementation.
