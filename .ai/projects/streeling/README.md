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

Peer of [Arzov](../arzov/README.md); STG context only. Corporate runtime, agents, governance, shared skills and organization specs belong to the [workspace](../../../README.md).

## Scope

`STG`: Streeling; `ARZ`: outward-facing Arzov development; `ORG`: internal/corporate organization. [Departments](../../skills/core/references/standards.md#departments-and-accountability); repository prefixes never determine task scope.

## Code

`stg` is the lowercase scope code used in this project's repository names, work IDs, branches, and specification slugs. It does not identify company governance.

## Analytics Match Lifecycle

- `PENDING` matches have no `expireAt`: acceptance by the rival team has not occurred.
- `ACCEPTED` matches create `expireAt`.
- Analytics marts require a parseable `expireAt` only for `ACCEPTED` matches; `schedule` remains optional.

## Specifications

Project specs: `.ai/projects/streeling/specs/stg-{issue}-{slug}/spec.md`; skills: adjacent `skills/`; knowledge: `knowledge/`. Organization specs: `.ai/specs/`. Preserve completed/legacy records and identifiers.

## Repositories

| Repo | Layer | Description |
|---|---|---|
| [stg-api](https://github.com/Arzov/stg-api) | Backend API | Ktor REST API — auth, users, teams, matches |
| [stg-app](https://github.com/Arzov/stg-app) | Mobile app | Kotlin Multiplatform app (Android + iOS) |
| [stg-infra](https://github.com/Arzov/stg-infra) | Infrastructure | Terraform for DEV/PRD; excludes local-only LOC |

## GitHub Artifacts

| Artifact | GitHub location |
|---|---|
| Canonical work and terminal resolution | [`Arzov/arz-org` Issues](https://github.com/Arzov/arz-org/issues): Objective and Tasks in the body, one Resolution comment at closure, and attachments when needed |
| Product code, configuration, and versioned documentation | The relevant approved Streeling project repository listed above |
| Durable STG artifacts | An approved Streeling project repository recorded in the canonical Issue, as one versioned Markdown or CSV file |

Resolve independent clones through [registry](../registry.yaml) and `project-context`. Tracked work uses central/required independent routes; conversation/opt-out follows the [tracking owner](../../skills/work-management/references/work-management.md#tracking-mode--before-kickoff).
