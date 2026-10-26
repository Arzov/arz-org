# Streeling
Football social network for organizing matches, managing teams, and connecting players in their local community.

## How Streeling Works

Streeling is a mobile football app that lets users connect with others to put together matches. **Everything is organized in the chat**: once a match or team exists, the chat is the home surface, and structured information (match info, team profile) lives *behind the header* — you open it by tapping the header of that chat.

### Play modes

Streeling has two ways to play, both chosen from the **Play** screen:

- **Individual** — **join-only**: the user finds nearby matches that still need players and fills an open slot (*parchar*). A solo user (without a team) **does not create matches** in this mode; they only join existing ones. Joining a match opens its chat, where the user talks with the other players and taps the header to see the match info (when and where it is played).
- **Desafío (Challenge)** — the user takes their own team and challenges nearby rival teams. This is the **only way a match is created**: when the rival team accepts the match request, a match chat is created (there is no solo "pickup" match creation). As in Individual, the header opens the match info (when and where it is played) and, if more players are needed, lets the two teams enable player slots so others can fill in.

### The four menu-bar screens

| Screen | Purpose |
|---|---|
| **Play** | Entry point for the two play modes — Individual and Desafío. |
| **Teams** | Team list plus create-a-team. Opening a team enters its **chat**; the header opens the team profile and lets you invite users to join. |
| **Matches** | List of the user's active matches. Opening a match enters its **chat**; the header opens the match info, where **only members of the two teams in dispute** edit when/where it is played and enable player slots. Players who joined through a slot (*parches*) cannot edit. |
| **Requests** | Incoming match requests received by the user's teams, and transfer offers from teams that want to sign the user. |

### Navigation pattern: chat-first, info behind the header

The key pattern across **Teams** and **Matches** is the same: you always land in the **chat** first. The structured information — the team profile in Teams, the match info in Matches — sits **behind the header** and is reached by tapping the header. Coordination (agreeing on time, place, and whether to open player slots) happens in the chat.

### Secondary flows

- **Create a team** — creating a team spins up a team chat where members can view the team profile and invite other users to join.
- **Requests inbox** — the user can review match requests their teams have received, plus transfer offers from teams looking to sign them.

## Project Boundary

Peer of [Arzov](../arzov/README.md); STG context only. Corporate runtime, agents, governance, shared skills and organization specs belong to the [workspace](../../README.md).

## Scope

Project acronym `stg`: Streeling; `arz`: organizational Arzov. Work-scope codes remain separate from project acronyms; [departments and scopes](../../skills/arzov/arz-str-core/references/standards.md). Repository prefixes never determine permissions.

## Code

`stg` is the lowercase project acronym used in this project's repository names, work IDs, branches, and project-skill names. It does not identify company governance.

## Analytics Match Lifecycle

- `PENDING` matches have no `expireAt`: acceptance by the rival team has not occurred.
- `ACCEPTED` matches create `expireAt`.
- Analytics marts require a parseable `expireAt` only for `ACCEPTED` matches; `schedule` remains optional.

## Planning and Skills

Plans, evidence, acceptance, and closure live in Arzov Control Tasks; repository inventory: [registry](../registry.yaml). Knowledge remains under `knowledge/`.

| Project-only skill | Canonical source from repository root |
|---|---|
| `arzov/stg-tch-deployment` | `skills/arzov/stg-tch-deployment/SKILL.md` |
| `arzov/stg-tch-mongo-data-modeling` | `skills/arzov/stg-tch-mongo-data-modeling/SKILL.md` |

These skills apply only to Streeling work. Add or change project skills only through manual human edits or an explicit human request/Task, using `skills/arzov/stg-{department}-{capability}/SKILL.md`; deployment still requires authorization.

## Repositories

| Repo | Layer | Description |
|---|---|---|
| [stg-api](https://github.com/Arzov/stg-api) | Backend API | Ktor REST API — auth, users, teams, matches |
| [stg-app](https://github.com/Arzov/stg-app) | Mobile app | Kotlin Multiplatform app (Android + iOS) |
| [stg-infra](https://github.com/Arzov/stg-infra) | Infrastructure | Terraform for DEV/PRD; excludes local-only LOC |

## Work and Artifacts

| Artifact | Canonical location |
|---|---|
| Canonical work and terminal resolution | Arzov Control Tasks: plan revisions, task thread, evidence, approval, and closure |
| Product code, configuration, and versioned documentation | The relevant approved Streeling project repository listed above |
| Durable STG artifacts | An approved Streeling project repository recorded in the Arzov Control Task, as one versioned Markdown or CSV file |

Resolve independent clones through the registry and `arzov/arz-tch-project-context`. Worktrees only in repositories actually edited: changing `stg-api` alone does not create an `arz-org` route or PR. Follow [Arzov Control Task policy](../../skills/arzov/arz-str-work-management/references/task-policy.md); lifecycle and closure stay in Arzov Control.
