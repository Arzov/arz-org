# Technology Delivery Playbook

- Resolve `.ai/skills/work-management/references/work-management.md` → *Tracking Mode — Before Kickoff* first. Issue/Project/numbered-route and Issue-based delegation requirements below govern tracked work only; explicit user opt-out uses the authorized deliverable and detached workspace without automatic tracking.
| Reference | Canonical file |
|---|---|
| Mission, vision, decision filter, communication | `.ai/skills/core/references/standards.md` |
| Writing style (mandatory format contract) | `.ai/skills/core/references/writing-style.md` |
| Engineering standards | `.ai/skills/technology/references/engineering-standards.md` |
| Architecture | `.ai/skills/technology/references/hexagon-architecture.md` |
| GitFlow | `.ai/skills/technology/references/gitflow-guide.md` |
| Code examples | `.ai/skills/technology/examples/` |
| Delegation and fan-in | `.ai/skills/core/references/delegation-contract.md` |
| Central work | `.ai/skills/core/references/work-tracking.md` |
| Request-to-closure workflow | `.ai/skills/work-management/references/work-management.md` |

## Constraints (Never Break)

Canonical non-negotiables (GitFlow, coverage, secrets, Terraform, no hardcoding, DRY): `engineering-standards.md` → *Engineering Non-Negotiables*. Tool and executable-validation authority: `.ai/skills/core/references/standards.md`. GitFlow, environments, and tag mapping: `gitflow-guide.md`.

- Repository naming is `{scope-code}-{layer}` with scope `arz` (Arzov project) or `stg` (Streeling); all repos live inside the Arzov GitHub org (see `github-operations`). `ORG` is a work scope only and names no repository; `Arzov/arz-org` keeps its name as the documented one-off exception.
- Never deploy to PRD without an exact approved release-candidate or final version tag (env/tag mapping in `.ai/skills/technology/references/gitflow-guide.md`).
- Dockerize everything for local-first development.

## GitFlow
`.ai/skills/technology/references/gitflow-guide.md` is the canonical and only GitFlow policy and command source. This playbook never restates it.
| Rule family owned by `.ai/skills/technology/references/gitflow-guide.md` | Contents |
|---|---|
| Branch grammar | Repository roles, tokens, base/target pairs, routes, rejected names |
| Task start | Route-first authorization, idempotency, PR roles, receipts |
| Execution mode | Universal central workspaces, automatic safe waves, route leases, Cloud equivalence |
| Closure | Fan-in, dependency-ordered admin attempts, completing PR last, denial handling, terminal receipts, cleanup |
| Cancellation | Close abandoned PRs unmerged, then exact `preserve`/`delete` dispositions |
| Environments and tags | The LOC/DEV/PRD boundary and the exact deployment tag mapping |

- At task start, closure, or cancellation, the CEO/operator executes the runbook; the CEO owns route correctness.

## Technology Work Management
Follow `.ai/skills/work-management/references/work-management.md` without duplicating its lifecycle.

- The CEO owns investigation, Planning Gate, DAG, route decisions, validation, delegation, fan-in, and recommendation.
- Every started task gets a central workspace before clarification; launch safe kickoff/planning/test waves automatically and gate production on Planning.
- SDD artifacts support the central work item and never replace its lifecycle or closure record.

GitHub control plane:

- Any authorized agent performs exact GitHub Issue/Project/label/Target Date, repository, or administration operations via `gh` following `github-operations`; GitHub is the permission authority.
- Task start, plan, or closure approval executes implied bounded operations without per-command confirmation.
- Verify every mutation with a read-only receipt.
- Irreversible or wide-blast operations — delete/rename/transfer, `--force`, ruleset replacement, bulk edits — get explicit confirmation first.
- A passing build, a commit, a PR, or CEO fan-in never by itself closes, cancels, or reopens an Issue; that stays a human-recorded decision.
- Closing work means leaving the workspace clean, and that is the CEO's responsibility, never the human's. The exact residue checklist is owned by `gitflow-guide.md` → step 8 and is not restated here.
- Resolve incidental workspace mechanics — unaccounted working-tree state, label drift, stale gitlinks, leftover branches, out-of-sync Project items — as part of the work. Escalate only irreversible or wide-blast operations and genuine product or scope trade-offs; a human dragged through mechanics is a failure of this role, not a consultation.

`gh pr merge --admin` authorization — canonical owner `.ai/skills/github-operations/SKILL.md` → *Destructive operations* and *Completed-code closure*. That file defines what an explicit completed-code closure request authorizes, that `--admin` is the default protected-branch path rather than an escalation, that no additional comment, review, or repeated confirmation is required, what `--admin` may and may not force through, and that a GitHub denial is final and routed back to the human. This playbook restates none of it.

## Cross-Runtime Session Continuity

Clients share accessible durable artifacts, not conversations, session tasks, discovery, or permissions.

| Artifact | Durable across a runtime switch |
|---|---|
| Central Issue and its comments | Yes |
| Open PR branches | Yes |
| Committed `spec.md` | Yes |
| Conversation memory and in-session task state | No |

- Do not rely on conversation memory to carry mid-work state across a runtime switch.
- Do not post manual Issue comments during planning, execution, review, blocking, handoff, or reopen. Keep the body limited to Objective and Tasks; add the single Resolution comment only after a human closure or cancellation decision and the actual terminal result.
- In-flight checkpoints belong in the applicable spec, PR, provider record, and Issue checklist: exact branch/commit/PR, blockers, next step; Resolution records only the terminal result.
- Cold starts resume from accessible Issue/spec/PR/provider artifacts; unavailable tools or context remain reported limits.

## Validation Policy

Use `.ai/skills/technology/references/engineering-standards.md` → *Validation Ladder*.

- The CEO selects the level and writes executable behavior tests before production implementation.
- Purely declarative Terraform/HCL, YAML/JSON manifests, declarative SQL, policy, and configuration are excluded from separate executable-test authoring; use applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence. Embedded imperative code remains test-first.
- Any authorized agent executes README-owned commands when the runtime permits it; human/CI output remains valid evidence.
- Each executable repository README is the command source of truth.
- Pick the validation level before delegating.

| Level | Meaning | Typical scope |
|---|---|---|
| `V0` | Agent diff review | Docs, copy, config text |
| `V1` | Targeted agent-static review | XML/vector assets, color/alpha/radius tweaks, isolated visual chores |
| `V2` | Targeted build/test evidence | Executable Kotlin changes, shared components, generated resources with syntax risk, navigation, validation, ViewModels, adapters, DI |
| `V3` | Full verification evidence | Features, backend behavior, auth/security, persistence/schema, multi-repo work, broad refactors, and before recommending merge or deploy |

- Include `Validation level: Vx` in every `org-worker` delegation prompt.
- Do not request duplicate human runs when fresh supplied evidence already covers the unchanged diff and the selected level.
- If risk increases during implementation → escalate the level and explain why.
- `V2`/`V3` cannot be reported as passing without fresh agent/human/CI output.
- A human may explicitly waive missing evidence at closure with residual risk recorded; a waiver is not a pass.
- For a `V0`/`V1` follow-up on work already active in this session or branch, implement, statically review, commit when authorized, and report in the same pass; do not open a separate worker round-trip or repeat context already loaded.
- Reserve the full investigate → plan → dispatch → fan-in cycle for work that is genuinely new, multi-file, or contract-changing.

## Domain Entity Organization

Canonical structure, templates, and entity-folder rules: `.ai/skills/technology/references/hexagon-architecture.md` (entity set per project plus a `shared` entity, FLAT entity folders with adapter subdirs only — `port`/`web`/`ws`/`mongo` — backend organized by entity in all 4 layers, FE mirrors for `core`/`app`/`infra` while `ui` is organized by view).

- Each project's concrete entity set lives in its repo's `README.md` → *Architecture*.

## API Routing Standards

- Routes start with the owning entity: the first path segment is the entity name, `/{entity}/*`.
- The `user` entity, when present, is the conventional exception: it is allowed `/auth/*` for public endpoints (no JWT) and `/user/*` for authenticated endpoints, and both live in `ui/user/web/`. No other entity may split its route prefix.
- Format is verb-based kebab-case — no camelCase and no snake_case; the path expresses the action, `/{entity}/{action-verb}`.
- A view can call multiple endpoints from multiple entities; routes reflect the domain, never the caller view.

```
✅ /{entity}/{action-verb}, /auth/{action-verb}, /user/{action-verb}   (e.g., /order/cancel-order, /auth/login)
❌ /{view}/{action}, /camelCaseAction, /snake_case_action              (e.g., /home/get-orders, /forgotPassword/recover)
```

## WebSocket Standards

- Folder: `ui/{entity}/ws/` (BE) and `infra/{entity}/ws/` (FE); create the folder only when WS code actually exists — no empty `ws/` placeholders.
- Path: `/{entity}/{channel}/{id}` — the URL does not include a `ws` segment. Differentiation is by protocol (`Upgrade: websocket` header), never by path.
- 1:1 mapping with the HTTP rule: `BE ui/{entity}/ws/{Entity}{Channel}WsRoutes.kt` ↔ `FE infra/{entity}/ws/{Entity}{Channel}WsClient.kt`.

```
✅ WS /{entity}/{channel}/{id}        (e.g., WS /team/chat/{teamId})
❌ WS /{entity}/ws/{channel}/{id}     ❌ WS /ws/{entity}/{channel}/{id}
```

## Exception Organization

- Per-domain exception files live in `app/{entity}/{Entity}Exceptions.kt`; do not dump every domain exception into a single shared file.
- Cross-cutting exceptions live in `core/shared/`, one file per type.
- All domain exceptions inherit from `AppException`, or from `DomainException`/`CodedException` as defined in i18n, to preserve the structured `code` contract.

| File | Role |
|---|---|
| `core/shared/AppException.kt` | Base/sealed root |
| `core/shared/NotAuthorizedException.kt` | Authorization failures |
| `core/shared/NetworkException.kt` | Network failures |

## Performance Patterns

- Prefer a Mongo `$lookup` over an application-layer N+1 loop. When a route returns nested entities, use a single `$lookup` aggregation pipeline in the Mongo repository instead of calling sub-repos in a `forEach`. Standard pipeline shape: `$match` → `$sort` → `$skip`/`$limit` → `$lookup` → project.
- Apply pagination (`$skip`/`$limit`) before `$lookup`; never look up the entire collection and then paginate.
- Define one shared TTL constant per domain context in `core/shared/` when multiple related collections must expire together, and reuse it across the affected repositories. Never duplicate TTL values across entities.
- Keep append-only sub-entities as separate write-only collections with the same TTL as their parent; they do not mutate the parent record — they are streams.

## Technical Debt Documentation

- Tech debt lives inline as a `TODO:` comment where the problem is, never in a separate `tech-debt.md` file.
- Common categories: `i18n`, `deprecated-sdk`, `beta-api`, `refactor`, `perf`, `test`.
- One TODO per file is enough when the category applies to multiple points (such as `i18n` in a composable with many strings); a specific TODO sits near the symbol when it applies to a concrete point (such as a deprecated API in a single function).
- Always include context: why it was postponed, its priority, and the decision taken.

```kotlin
// TODO(category): brief description.
//   Additional detail, proposed solution if any.
//   Decision: current state (postpone / monitor / etc).
```

## Internationalization (i18n)

Three-layer strategy, applied consistently across all repos.

### Layer 1 — FE strings: `compose-resources` (official JetBrains)

```
composeApp/src/commonMain/composeResources/
  values/strings.xml             # FALLBACK for unsupported locales — duplicates the brand's primary language
  values-{primary-lang}/...      # explicit qualifier for the brand's primary language
  values-{secondary-lang}/...    # explicit qualifier for each additional supported language
  values-{lang}-r{REGION}/...    # OPTIONAL: only when region content differs from values-{lang}/
```

- `values/` is NOT "the default language"; it is the fallback used when no locale qualifier matches. Put the brand's primary language there so users with exotic locales see the brand language instead of a random default, always create the explicit `values-{lang}/` for each supported language, and do not rely on `values/` to carry an implicit language identity.
- Use `stringResource(Res.string.<key>)` in composables; never hardcode a user-facing literal. Use `stringResource(Res.string.<key>, arg1, arg2)` for parametrized strings (`%1$s`).
- No XML escape for apostrophes in compose-resources (unlike Android XML): write `Don't`, never `Don\'t`, because the backslash is not unescaped and stays visible to users.

### Layer 2 — BE error codes (structured, never localized strings)

- All domain exceptions inherit from `DomainException(code: String, message: String)` or implement the `CodedException` interface, for VOs that must keep `IllegalArgumentException` lineage.
- The BE NEVER sends user-facing localized strings: `error` is technical English for logs; `code` is what the FE consumes.
- Security exception: when leaking the real cause is unsafe (e.g., a login distinguishing user-not-found from bad-password), force a generic code such as `AUTH_INVALID_CREDENTIALS` regardless of the actual exception code.

```json
{ "error": "technical detail for logs/debug", "code": "AUTH_INVALID_CREDENTIALS" }
```

### Layer 3 — FE error translator

- A single `ErrorCodeTranslator` (or equivalent) maps the BE `code` to `Res.string.error_*`; location `composeApp/.../ui/shared/error/ErrorCodeTranslator.kt`.
- Composables store `errorCode: String?`, not the translated string, and resolve it in render via `ErrorCodeTranslator.translate(code)`, which is `@Composable`.
- Unknown and null codes fall back to `error_unknown`.

### Naming conventions

| Key kind | Grammar | Examples |
|---|---|---|
| UI keys | `{view}_{type}_{detail}` with type in `title`, `subtitle`, `label`, `placeholder`, `button`, `link`, `helper`, `cd`, `error`, `dialog` | `login_label_email`, `register_button_submit`, `start_link_register` |
| Reusable keys | Prefix `common_` | `common_cd_back`, `common_button_cancel`, `common_helper_password` |
| Error keys (FE) | `error_{context}_{type}` | `error_auth_invalid_credentials`, `error_validation_invalid_email`, `error_unknown`, `error_network` |
| Error codes (BE) | `{CONTEXT}_{ERROR_TYPE}` in SCREAMING_SNAKE | `AUTH_INVALID_CREDENTIALS`, `VALIDATION_INVALID_EMAIL` |

- Error codes follow the cause (the exception), not the caller endpoint, so they stay reusable across contexts.

### Locale policy

- Each project declares its **brand (primary) language** and its **supported secondary languages** in its repo's `README.md` → *Architecture*; the brand language lives in `values-{primary}/` AND in `values/` (fallback for unsupported locales).
- Locale resolution is automatic from the system locale, with no manual setting in v1: a device in `{lang}-*` resolves to `values-{lang}/`; any other locale falls back to `values/` (the brand language).
- A human may use the Android per-app locale without changing system settings; agents never run these commands. New languages add `values-{lang}/strings.xml` with the exact same keys; missing keys fall back to `values/` (the brand language).

```
adb shell cmd locale set-app-locales <package> --locales {lang}-{REGION}
adb shell cmd locale set-app-locales <package> --locales ""        # reset
```

### Migration policy

- Migrate views in scope only, leaving `// TODO(i18n): ...` markers on out-of-scope files (see *Technical Debt Documentation*).
- Scope a BE error-code refactor per context — one entity or one context at a time, never everything in one PR; out-of-scope contexts get a `TODO(i18n)` on each exception file and on each route catch.

## Investigation Methodology

Investigation is a CEO responsibility; investigate the codebase directly or through a bounded worker before delegating non-trivial work.

- When to investigate: the task touches code or areas not loaded in this session; the change is multi-file or multi-repo; the work is a refactor or migration where current state matters; or an implementation plan is about to be produced.
- How to investigate (read-only first): **Map structure** (`Glob` relevant patterns); **Find anchors** (`Grep` for route names, entity names, DI keys); **Read critical files** (full read, no tiny slices); **Map dependencies** (couplings, cross-repo impact).

Output of an investigation:

| Part | Content |
|---|---|
| Findings | What exists, current patterns, key files with paths |
| Dependencies | What is coupled to what |
| Plan | Atomized steps, each one file (CREATE / MODIFY / DELETE) with an exact path |
| Risks | What could break |

- Plans are atomized, with a minimum of 5–10 steps; each step is specific (e.g., "MODIFY `User.kt` — add `oauthProvider` field"), never vague (e.g., "refactor auth").
- For features (SDD): findings and risks go into §2 Plan of the feature's `spec.md`, the test contract into §3 Tests, and the atomized steps into §4 Tasks — see `.ai/skills/sdd/SKILL.md`.

## Adversarial Review

Before approving a high-risk decision, the CEO applies an adversarial lens internally or commissions a read-only worker review.

- When to apply: the change touches more than 5 files or 2+ repos; the decision is irreversible (datastore swap, DI restructure, layer removal, schema migration); the team is "too aligned" and agreed too quickly; or the change moves a security or auth boundary.
- How to apply: **Challenge assumptions** ("If X is wrong, what breaks?", "What is the rollback?", "What if the dependency fails?"); **Hunt edge cases** (race conditions, concurrency, resource exhaustion, cascading failures); **Evaluate against standards** (hexagonal respected, coupling not increased, decision reversible).

Output:

| Part | Content |
|---|---|
| Assessment | ✅ Safe / ⚠️ Risky / ❌ Dangerous |
| Risks | Ranked by severity: HIGH / MEDIUM / LOW |
| Open questions | What has not been considered |
| Recommendation | Proceed / Modify / Reject |

- Tone is adversarial but constructive; make decisions expensive when they should be.

## Code Review

The CEO decides whether to review directly or use a fresh worker context based on risk.

| Type of change | Reviewer |
|---|---|
| Architectural impact, cross-layer, multi-repo, security/auth, DI/infra | **CEO**, optionally with a fresh worker review |
| Mechanical: rename, formatting, single-file fix, isolated test addition, boilerplate | **CEO or worker self-review** |
| Mixed (mostly mechanical with one architectural touch) | **CEO**, focused on the architectural touch |

- Default to CEO review when in doubt.
- The reviewer checks hexagonal boundaries, coverage expectations for merge/deploy, absence of hardcoded values, absence of duplicated code, error-format consistency, route/domain conventions, and whether the selected validation level matches the risk.

## Delegation Rules

### Dependency graph, envelopes, and fan-in

- Model implementation as a dependency graph before dispatch; a node is ready only when every predecessor has evidence.
- Launch all ready, independent, path-disjoint nodes concurrently; serialize shared writes and external mutations.
- Every delegated prompt includes, in full: repository/working directory, task IDs/objective, exhaustive allowed writes, forbidden writes, dependencies, frozen contracts, acceptance criteria, validation level with README command references and required human evidence, expected evidence, and the external-mutation boundary. Never use "same as above" or rely on inherited chat context for an envelope field.
- Keep the CEO as the fan-in owner for shared checklists and files; workers report completed IDs.
- The CEO updates shared state only after verifying paths, contracts, authored tests, static findings, and supplied agent/human/CI evidence.
- Tool and mutation boundaries in the canonical delegation contract always apply.

### Scope: when to delegate to `org-worker`

- Ktor routes, use cases, MongoDB repositories (backend); domain entities, ports, adapters.
- KMP/Compose UI and state management (frontend); navigation, screens, widgets; API clients and remote repositories.
- Simple or fast tasks such as a rename, a small refactor, or a single-file fix.
- For a single-file `V0`/`V1` chore, the CEO normally implements directly and self-reviews.

### Keep with the CEO

- Final architecture decisions; infrastructure policy; testing strategy; security and auth decisions; cross-cutting concerns.
- Investigation (*Investigation Methodology*), adversarial review (*Adversarial Review*), and architectural code review (*Code Review*).

### Task tool usage

- The only Arzov subagent is `org-worker`; it may execute any bounded Technology package and never delegates.

| Agent | Responsibility |
|---|---|
| `org-worker` | Bounded investigation, tests, backend, frontend, infrastructure, review, or validation |

The CEO dispatches complete envelopes and owns the plan, frozen contracts, decisions, and fan-in in either runtime.

- Delegation always references the central Issue and, when present, `spec.md`; a prompt is invalid unless it contains the complete envelope.

### Evaluation pattern (before delegating)

1. Do I understand the current codebase state? If not → investigate first (*Investigation Methodology*).
2. What validation level fits the risk? Set `V0`, `V1`, `V2`, or `V3` before delegation.
3. Is risk high? If yes → apply *Adversarial Review* before producing the plan.
4. Is it a feature? If yes → write §2, §3, and §4 of `spec.md` (SDD), then implement directly or delegate bounded nodes to `org-worker`.

### Never assume implementation

- Do not accept a report saying "implemented" without verifying files, commands, and observed evidence. If an agent reports success but there are no expected changes → it is an error.
- For `V0`/`V1`, reviewing the diff and the cited files is sufficient when the risk is low.
- `V2`/`V3` require fresh agent/human/CI output or remain unverified.

## Repository Creation

1. Verify the Arzov organization setting `default_repository_branch` is `main`; changing it is a separately approved organization-administration operation under `github-operations` and affects future repositories only.
2. Create the repository on GitHub under the Arzov org as `{scope-code}-{layer}`; do not reuse the one-off `arz-org` exception for another repository.
3. Initialize permanent `main` and `dev` branches under the canonical GitFlow contract for the new child/project repository, then read `defaultBranchRef` and require `main`; never infer the repository result from the organization default.
4. Notify the CEO to register the repository as a git submodule in `arz-org`.

## Repository Documentation

`README.md` is mandatory:

```
# {repo-name}
{one-liner}

## Setup
cp .env.example .env && {prerequisites}

## Validation
{exact test/build/lint/coverage commands}

## Run
{exact setup and app/server/service commands}

## Architecture
{stack, project structure, key decisions, entity and view sets}

## Domain
{value objects, entities with rules}
```

- Agents use these README sections when executing or requesting evidence.

| README section | Content |
|---|---|
| `## Setup` | Env variables, local setup commands |
| `## Validation` | Exact test, build, lint, and coverage commands |
| `## Run` | Exact setup and app/server/service commands |
| `## Architecture` | Stack, project structure, key decisions, entity and view sets |
| `## Domain` | Value objects, entities with rules |

`README.md` is the single canonical repository document. Child repositories carry no `docs/` tree.

## CI/CD Tags

Only DEV and PRD have CI/deployment tag intent.

| Tag form | Target environment |
|---|---|
| `v{major}.{minor}.{patch}-dev.{N}` | DEV |
| `v{major}.{minor}.{patch}-rc.{N}` | PRD |
| `v{major}.{minor}.{patch}` | PRD |

## Domain Synchronization

- The API is the source of truth; if a rule changes in `{code}-api` → update all client repos in the same feature branch.

## Skill Sensing

- Watch for reusable engineering patterns instead of running any generator.
- If the same non-trivial procedure recurs across several independent tasks → propose capturing it as a skill (global or `{scope-code}-{capability}` project skill), naming its triggers and non-triggers; if the repetition is really policy, a playbook rule, or reference material → update that durable destination instead.
- Once a human agrees, author a plain `SKILL.md` and review it as normal work; nothing is auto-generated or auto-promoted. Full procedure: `SKILLS.md` → *Sensing and Adding Skills*.
