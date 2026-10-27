# Arzov Control

Arzov's self-hosted application and versioned agent/skill repository. **Local preview: authenticated workspace, Chat with the CEO on Claude Code, Codex or OpenCode, persisted Tasks board/list, read-only GitHub repositories and configuration catalog.** Agents cannot yet edit files, run commands or commit.

## Run Locally with Docker

Requirements: Docker Engine/Desktop with Compose. Run from this repository checkout:

```sh
docker compose up --build -d
docker compose ps
```

Open `http://localhost:3000`. The application is published on loopback only, runs as a non-root user, and persists data in the `app-data` volume.

1. An authorized operator obtains the generated initial password locally: `docker compose exec app cat /data/initial-password`. Do not paste its contents into chat, logs, screenshots or Git.
2. Sign in as `admin@arzov.local` and replace that password before accessing the catalog. There is no fixed default password or public signup.
3. Use Tasks to create persisted work, filter it and switch Board/List. Sidebar routes expose Chat, Tasks, Repositories, Projects (description and each registered repository's purpose), Agents (what each does and its skills; edit or add as a reviewed proposal), Skills, and admin-only Collaborators and Connectors. An activated admin can issue one-use, 24-hour collaborator invitations.
4. `docker compose down` stops the service and preserves its volume. Never add `--volumes` as routine cleanup: it destroys installation data.

See [container operations](docker/README.md) and [first access](docs/installation/local.md). This slice has no MFA, public TLS deployment, recovery interface, or complete audit trail; **do not expose it to the Internet**.

## Implemented and Deferred

| Implemented | Not yet implemented |
|---|---|
| One Arzov organization; Arzov and Streeling projects; task archive and administrator-only deletion | Per-project restricted membership |
| CEO and one multi-harness Worker; 18 canonically scoped skills, including the vendored Design skill `arz-dsn-impeccable` | Agent file edits and command execution |
| Better Auth, mandatory admin password change, revocable cookies | Agent-driven skill changes, previews, PR approval and release automation |
| Hashed, expiring, single-use collaborator invitation tokens | Google Drive, GCP and GitHub write operations |
| SQLite/Drizzle migrations and revision-pinned Worker consolidation | General automatic source synchronization, multi-organization support |
| Responsive sidebar, light/dark theme, seven-lane board/list and task details | Internet hardening, MFA, backups/recovery automation |
| Tasks: markdown Objective + checklist, one `type:*` label, ARZ/STG project, department, priority, target date; resolution comment required to accept or cancel | Worktree creation when a task starts; connectors and release activation |
| Chat sessions with a primary agent, runtime (Claude Code, Codex, OpenCode), model and effort; Worker as native subagent; MCP task and repository tools | Agent file edits, commands, worktrees and commits |
| Read-only GitHub: Repositories screen and agent tools through the connected `gh` CLI | GitHub writes (branches, PRs) |

Profiles are metadata, not authenticated or running providers. No agent or external connection starts when a user opens the catalog.

## Ownership and Sources

| Concern | Source |
|---|---|
| Versioned initial definitions | `config/instance.yaml`, `organization/organization.yaml`, `projects/*/project.yaml`, `agents/{ceo,worker}/agent.yaml`, `skills/arzov/*/SKILL.md` |
| Canonical instructions | `agents/`; shared Worker behavior in `skills/arzov/arz-str-worker/SKILL.md` |
| Web/backend | `apps/web/`, `apps/api/` |
| Configuration and SQLite adapters | `packages/configuration/`, `packages/persistence/` |
| Operational data | Private data volume: accounts, sessions, invitation digests and active configuration snapshot |
| Persistence contract | [Ownership](docs/architecture/persistence-ownership.md); Git is not a bidirectional sync target |
| Acceptance and evidence | [First-slice contract](docs/architecture/first-slice.md), `tests/acceptance/`, [validation](docs/architecture/validation.md) |
| Task workflow | [Workspace contract](docs/architecture/tasks-slice.md), [current validation](docs/architecture/tasks-validation.md); SQLite owns actual tasks, not Git |
| Direct client compatibility | `.agents/`, `.claude/`, `.codex/`, `.opencode/`; thin redirects, never loaded as application definitions |

The configuration revision hashes declared public source contents, not Git HEAD. Restart with the same revision preserves the installation. Content-only edits (same organization, projects, agents and skill identities; only instruction/skill text and skill descriptions differ) and added skills reconcile automatically with an audited `content-only` or `skills-added` entry; removing or renaming a skill does not. Any other definition change fails closed unless its exact revision pair has an explicitly registered supported reconciliation. `config/reconciliations.yaml` registers only the approved four-agent-to-CEO/Worker consolidation; previous snapshot and historical task assignments are retained. This is not general synchronization or proof of cryptographic integrity of stored JSON.

## Development and Validation

Requirements: Node 24.11–24.x, pnpm 10.14.0; native SQLite dependency may require the platform's compiler toolchain.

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

- Worktrees belong only to repositories actually edited. Reading `arz-org` during STG work never requires a central route. This implementation uses the user-selected existing ORG-280 worktree.
- Location remains the owning primary checkout's ignored `.ai/.worktrees/{reference}-{slug}/`; no nested worktrees or special `arz-org` layout. See [worktree policy and visual cleanup](docs/operations/worktrees.md).
- Preserve unrelated work; commits/pushes require explicit authorization. No automatic skill candidates or incidental source updates.
- Skill grammar: `{project}-{department}-{capability}`; `arz-*` belongs to organizational Arzov, `stg-*` to Streeling. Library namespace does not erase project scope.
- Secrets and runtime identities never enter Git. Existing signing-repository, production, irreversible-action and provider-authorization gates remain applicable.

## Task Board Rules

- Archive hides a task from the board (Show archived lists them) and keeps it read-only until restored; deleting a task is permanent, administrator-only and requires typing `delete`. Chat sessions can be deleted by their owner when no run is active (messages, runs and activity are removed; runtime CLIs may keep their own transcripts in the private volume).
- Create starts in Backlog; tasks are not assigned to agents (the retired `assignee_agent_key` column is kept only as history) and work happens in Chat sessions. All current active collaborators share the organization's projects; per-project restricted membership is not implemented.
- Native drag supports permitted nonterminal transitions; Task details provides a keyboard-accessible status selector. Terminal acceptance/cancellation/reopening requires an admin and exact typed confirmation in details.
- Saves require the current version and an effective change. Conflict responses do not overwrite another editor or produce phantom activity; reload before retrying.
- Offset pagination may observe concurrent collection changes. Loaded counts are explicit; exhausted pages offer reconciliation by reloading, not an infinite Load more loop.

## Managed Identity and Review

- Work happens in **Chat** sessions; tasks have no chat. A session picks a primary agent (subagents such as the Worker are excluded), a model (`opus`/`sonnet`/`haiku`) and an effort (`Auto effort`, `low`…`max`, passed as `--effort`; changeable per message and inherited by the Worker); sessions are private to their creator and resume their Claude session. The CEO runs headless Claude Code with `Read`/`Grep`/`Glob`, the `worker` subagent (`model: inherit`, recorded as inherited runs) and the `arzov` MCP server (`list_tasks`, `get_task`, `create_task`, `update_task`) at `/api/mcp`. Each run gets a private bearer token valid only while it runs, loopback-only, acting with collaborator authority for the human, so agents cannot accept or cancel tasks. Runs interrupted by a restart are marked failed. An administrator connects the Claude account from **Connectors** (`claude auth login` driven by the backend; the pasted code goes only to the CLI). See [container operations](docker/README.md).
- UI: custom themed controls only (Radix primitives for select, checkbox and menus; lucide icons; Inter; graphite and Arzov-blue OKLCH palette adapted from the shadcn new-york theme used by Paperclip), light and dark, reviewed with `arz-dsn-impeccable`. The chat follows a Codex Desktop layout: chats rail, centred conversation, docked composer with agent/runtime/model/effort pills; Enter sends, Shift+Enter adds a line.
- Connectors (Admin → **Connectors**): Claude Code (subscription sign-in with a pasted code), Codex (`codex login --device-auth`: open the link, type the code), OpenCode Go (API key from opencode.ai/auth, written only to OpenCode's private `auth.json`; free OpenCode Zen models work without it), GitHub (`gh auth login --web` device code). Logins live in the private `agent-home`/`claude-home` volumes, never in Git or the database.
- Agent, runtime, model and effort can change on any message of a session. Each (agent, runtime) keeps its own CLI session; when a runtime starts or resumes, the app prepends the chat messages it has not seen (most recent first within about 24,000 characters), so switching keeps the conversation.
- Runs are non-interactive: Claude Code `-p` with `--tools Read Grep Glob Agent`; Codex `exec -s read-only`, `approval_policy=never`, apps/browser/computer use disabled, Arzov MCP tools pre-approved, Worker declared as the `worker` agent role; OpenCode `run` with `ceo`/`worker` agents, write/edit/bash/patch tools off and every ask-permission denied. Instructions tell each CLI how it reads files and never to pause for user input; runs time out after 15 minutes.
- Live activity: each answer has a collapsible work block (open while running, `Worked for …` after) listing thinking, tool use (file reads, commands, MCP calls) and Worker delegations, with Worker steps indented and its reports inside. Thinking comes from Codex reasoning summaries (`model_reasoning_summary="concise"`) and OpenCode `--thinking`; Claude Code withholds thinking text, so it appears as a step without content. **Stop** (the Send button while running) aborts the CLI (SIGTERM) and marks the run stopped; sending a new message continues the session. Failures are classified: usage, rate or credit limits (`limit`) suggest switching runtime or model; missing sign-in (`auth`) points to Connectors. Codex does not always report Worker spawns in `exec --json`, so Codex delegations may appear only as the CEO's answer.
- Tasks carry the repositories they touch (from the project's registry entries; `repositories` in the API and MCP tools). Pull requests link automatically when their branch, title or body mentions the task identifier (`feat/stg-12-topic`, case-insensitive); cards and rows show repository tags and a PR count by state, and details list each PR. Lookups read the project's registered repositories through `gh` (100 most recent PRs per repository, cached one minute).
- Agents are shown as an organization chart: primary agents on top, each subagent under the agent it reports to.
- Agents: **Edit** or **New agent** opens a proposal form (name, key, reports to, what it does, skills, AGENTS.md instructions, why). Saving files an ARZ task in `in_review` with the proposed definition; agents are versioned in Git, so the change takes effect only after an administrator approves it and it is applied to `agents/{key}/` and the app is rebuilt.
- Administrators may close (accept) their own work from any open status with a resolution comment; collaborators stop at `in_review`.
- Connectors show provider usage, cached for a minute (**Refresh usage** rereads): Claude Code `claude -p /usage` (session and weekly limits, answered locally without a model call), Codex `app-server` `account/rateLimits/read` (plan, 5-hour and weekly windows), OpenCode `opencode stats --days 7` (local spend and tokens; OpenCode Go quotas are not exposed by the CLI).
- Design system: [apps/web/DESIGN.md](apps/web/DESIGN.md) (palette, semantic light/dark tokens, typography, spacing, components); values live only in `apps/web/src/design/tokens.css`.
- A collaborator's clean `in_progress` task exposes **Submit for review**. A versioned request moves it to `in_review`, where it awaits administrator acceptance; service/platform privileges never convert the initiating human into an application admin.
- Future Git execution uses an operator-configured verified service identity, separate from human attribution. The tested attribution builder records `<human name> via Arzov Control` as author name, the configured service email, the actual service committer and stable actor/Task/agent/run trailers. No Git executor or credential connection is implemented yet.
- Platform tool centralization does not authorize pooled AI subscriptions, branch-protection bypass, automatic merges, deployments, or production changes. [Contract](docs/architecture/managed-execution.md) · [validation](docs/architecture/managed-execution-validation.md).
