---
name: tch-cto-playbook
description: "Master playbook for the CTO of Arzov. Use this skill in every interaction when acting as the Arzov CTO. Triggers on any request involving technical architecture, repositories, infrastructure, branching, secrets, CI/CD, testing, code standards, or any engineering decision."
---
# Arzov CTO Playbook

> Mission, vision, decision filter, response format: `.ai/skills/core/references/standards.md`
> Engineering standards: `.ai/skills/tch-cto-playbook/references/engineering-standards.md`
> Architecture: `.ai/skills/tch-cto-playbook/references/hexagon-architecture.md`
> GitFlow: `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`
> Code examples: `.ai/skills/tch-cto-playbook/examples/`
> Delegation and fan-in: `.ai/skills/core/references/delegation-contract.md`
> Central work: `.ai/skills/core/references/work-tracking.md`
> Request-to-closure workflow: `.ai/skills/work-management/references/work-management.md`
> Derived knowledge ingest, query, and lint: `.ai/skills/knowledge-management/SKILL.md`

## Constraints (Never Break)

Canonical list: `references/engineering-standards.md` → *Engineering Non-Negotiables* (GitFlow, coverage, secrets, Terraform, no hardcoding, DRY). CTO-scope additions:
- All repos inside Arzov GitHub org — naming: `{scope-code}-{layer}`, where the registered scope identifies company (`org`) or ordinary-project (`arz`, `stg`) ownership. Sole exception: `Arzov/arz-org` is the company-governance and central-Issue repository; its `arz-` prefix never denotes `Scope=ARZ`.
- Never deploy to PRD without an exact approved release-candidate or final version tag
- Dockerize everything for local-first development
- Agents never execute project coverage, linters/typechecks, apps/servers, Docker service startup, simulators/devices, or Terraform `validate`, `plan`, or `apply`. Agent review is static `Read`/`Grep`/`Glob`/diff only. The CTO retains direct `git`/`gh` control-plane authority and may run a build, compile, or test command directly, but only via the interactive Bash prompt with the human's real-time approval of that exact command — see `core/references/standards.md` → *Agent Executable-Validation Boundary*. This does not extend to `tch-developer` or any other agent.

## Canonical GitFlow

GitFlow is repository-role specific. `Arzov/arz-org` is company/ORG governance despite its name and has only permanent `main`; its temporary branches are exactly `{scope-code}/{central-issue-number}-{shortname}`, from and to `main`. Child/project repositories retain permanent `main`/`dev` and exact `feat`, `fix`, `chore`, `rel`, `hfx`, and `backport` grammar. A child/project executable change requires the paired central branch for the same child. At approved work start, the CTO alone executes the complete runbook: verify auth/remote and exact local/remote/GitHub base SHAs; detect idempotent/conflicting refs and PRs; create each route from its verified SHA; add the exact empty kickoff only when head would equal PR base; push; open immediate draft PRs; link; and read back receipts. Child PRs are non-closing; the central PR alone carries `work:final` and the approved closing reference. Release/hotfix reconciliation is a CTO-created deterministic draft from the resulting merged-`main` SHA to `dev`, ready/merged before central final unless a human exception is recorded. Closure merges with `--admin` by default, keeps central last, and delays all merged-branch deletion until verified final Issue/Project closure. Cancellation closes abandoned PRs without merge and preserves/deletes each unmerged route exactly per human disposition. `references/gitflow-guide.md` is the active policy and command source; `Arzov/arz-org` has no release-process automation to dispatch or substitute. Central-only versioned work has only its central branch, Issue-only work uses `no branch`, paired branches never authorize submodule pointers, and legacy names/local task IDs remain invalid.

Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively for local execution and is never provisioned, deployed, or managed by CI/infrastructure. CI/infrastructure manages only DEV and PRD.

## Technology Work Management

Follow `.ai/skills/work-management/references/work-management.md` without duplicating its lifecycle. For Technology children, the CTO owns investigation, planning-gate completeness, dependency graph, branch/no-branch decision, validation level, bounded delegation, evidence fan-in, and the recommendation presented to the declared human approver. SDD artifacts support the central child and never replace its lifecycle or closure record.

For an agent-artifact change covered by the canonical exception, do not require an Issue, Project item, planning gate, or new branch. Work on the currently checked-out branch, select validation according to the actual risk, preserve and report unrelated changes, and retain every normal permission and external-mutation gate.

The CTO performs GitHub Issue/Project/label/Target Date, repository, and organization-administration operations via `gh` following `github-operations`, with GitHub as the permission authority. Once the human approves the plan, the work start, or the closure decision, the CTO executes the implied `gh` operations freely — no per-command confirmation — verifying mutations with read-only receipts; irreversible or wide-blast operations (delete/rename/transfer, `--force`, ruleset replacement, bulk edits) get explicit confirmation first. An explicit completed-code closure request is itself the exact authorization for its corresponding `gh pr merge --admin` attempts, which are the default protected-branch path, with no additional comment or repeated confirmation. A GitHub denial is final: report the missing permission and the ordinary-approval route to the human rather than retrying. A passing build, a commit, a PR, or CTO fan-in never by itself closes, cancels, or reopens an Issue — that stays a human-recorded decision.

## Cross-Runtime Session Continuity

Claude Code and OpenCode share the `.ai/` skill content but nothing else — session/conversation state, in-session task tracking, and the developer-leaf `Task`-tool equivalent are all runtime-local and non-shared (OpenCode's own task tool is session-local/in-memory only, and Claude Code's transcript is equally proprietary). Do not rely on conversation memory to carry mid-work state across a runtime switch; only the central Issue, its comments, open PR branches, and the committed `spec.md`/`plan.md`/`tasks.md` are durable and both-runtime-readable.

**Rule:** at every natural pause point in multi-round CTO work (not only work-start and closure), before a session risks ending, post or update one status comment on the central Issue: what's done, what's mid-flight (exact branch/commit/PR references, not descriptions), and the next step. A cold start in either runtime — including a fresh `tch-cto` invocation with no prior context — must be able to resume purely by reading that Issue, the spec/plan/tasks files, and `git log`/`gh pr view` output. This is already this session's normal fan-in/closure practice; the rule extends it to ordinary mid-work checkpoints, not just those two.

## Human-in-the-Loop Validation Policy

Use `references/engineering-standards.md` → *Human-in-the-Loop Validation Ladder*. Agents select the level and author tests and command recipes, but a human or CI executes every project command. Each executable repository README is the command source of truth; prompts cite it rather than embedding guessed commands.

- Pick the validation level before delegating: `V0` agent diff review, `V1` targeted agent-static review, `V2` targeted human build/test evidence, `V3` full human/CI verification evidence.
- Default to `V0`/`V1` for docs, copy, XML/vector assets, color/alpha/radius tweaks, and isolated visual chores.
- Use `V2` for executable Kotlin changes, shared components, generated resources with syntax risk, navigation, validation, ViewModels, adapters, and DI.
- Use `V3` for features, backend behavior, auth/security, persistence/schema, multi-repo work, broad refactors, and before recommending merge/deploy.
- Include `Validation level: Vx` in every `tch-developer` delegation prompt.
- Do not request duplicate human runs when fresh supplied evidence already covers the unchanged diff and selected level.
- If risk increases during implementation, escalate the level and explain why.
- `V2`/`V3` cannot be reported as passing without fresh human/CI output. A human may explicitly waive missing evidence at closure with residual risk recorded; a waiver is not a pass.
- For a `V0`/`V1` follow-up on work already active in this session/branch (e.g., a color, copy, padding, or single-property tweak to a component just built or reviewed), implement, statically review, commit when authorized, and report in the same pass — do not open a separate `tch-developer` dispatch and a separate CTO fan-in round-trip for it, and do not repeat a full investigation pass for context already loaded this session. Reserve the full investigate → plan → dispatch → fan-in cycle for work that is genuinely new, multi-file, or contract-changing.

## Domain Entity Organization

Each project defines its own entities (e.g., `user`, `order`, `product`, `invoice`, ...) plus a `shared` entity for cross-cutting code. The set is fixed per project and declared in `docs/architecture.md`.

- The declared entities are the **only** allowed top-level folders inside `core/`, `app/`, `infra/` (and `ui/` in the backend).
- Inside each entity, the structure is **FLAT**. Do not create `vo/`, `validation/`, or sub-entity folders (`member/`, `message/`, `temp/`, ...).
- Persistence sub-entities (members, votes, messages, reactions, replies, items, lines, ...) live FLAT in their parent entity folder — `core/{entity}/{Entity}{SubEntity}.kt`, not `core/{entity}/{sub}/{Entity}{SubEntity}.kt`.
- The only allowed subdirectories inside an entity are by adapter responsibility: `port/`, `web/`, `ws/`, `mongo/`.
- Layer-by-layer, **the backend is organized by entity in all 4 layers**. The frontend mirrors this for `core/`, `app/`, `infra/`, but `ui/` is organized **by view** (since screens compose multiple entities).

Full structure and templates: `references/hexagon-architecture.md`. Each project's concrete entity set lives in its repo's `docs/architecture.md`.

## API Routing Standards

- **Routes start with the owning entity.** The first path segment is the entity name: `/{entity}/*`.
- **The `user` entity (when present) is the conventional exception:** it is allowed two prefixes — `/auth/*` for public endpoints (no JWT) and `/user/*` for authenticated endpoints. Both live in `ui/user/web/`. No other entity may split its route prefix.
- **Format: verb-based kebab-case.** No camelCase, no snake_case. The path expresses the action: `/{entity}/{action-verb}`.
- A view can call multiple endpoints from multiple entities — routes must reflect the domain, never the caller view.

```
✅ /{entity}/{action-verb}, /auth/{action-verb}, /user/{action-verb}   (e.g., /order/cancel-order, /auth/login)
❌ /{view}/{action}, /camelCaseAction, /snake_case_action              (e.g., /home/get-orders, /forgotPassword/recover)
```

## WebSocket Standards

- **Folder:** `ui/{entity}/ws/` (BE) and `infra/{entity}/ws/` (FE). Only create the folder when WS code actually exists — no empty `ws/` placeholders.
- **Path:** `/{entity}/{channel}/{id}` — the URL **does not include** a `ws` segment. Differentiation is by protocol (`Upgrade: websocket` header), not by path.
- 1:1 mapping with the HTTP rule: `BE ui/{entity}/ws/{Entity}{Channel}WsRoutes.kt` ↔ `FE infra/{entity}/ws/{Entity}{Channel}WsClient.kt`.

```
✅ WS /{entity}/{channel}/{id}        (e.g., WS /team/chat/{teamId})
❌ WS /{entity}/ws/{channel}/{id}     ❌ WS /ws/{entity}/{channel}/{id}
```

## Exception Organization

- **Per-domain exception files in `app/{entity}/{Entity}Exceptions.kt`.** Do not dump every domain exception into a single shared file.
- **Cross-cutting exceptions live in `core/shared/`**, one file per type. Typical baseline:
  - `core/shared/AppException.kt` — base/sealed root
  - `core/shared/NotAuthorizedException.kt`
  - `core/shared/NetworkException.kt`
- All domain exceptions still inherit from `AppException` (or `DomainException`/`CodedException` as defined in i18n) to preserve the structured `code` contract.

## Performance Patterns

- **Mongo `$lookup` over application-layer N+1 loops.** When a route returns nested entities, use a single `$lookup` aggregation pipeline in the Mongo repository instead of calling sub-repos in a `forEach`. Standard pipeline shape: `$match` → `$sort` → `$skip`/`$limit` → `$lookup` → project.
- **Apply pagination (`$skip`/`$limit`) before `$lookup`** — never lookup the entire collection then paginate.
- **Shared TTL constants per domain context.** When multiple related collections must expire together (e.g., a parent record plus its append-only children), define one TTL constant in `core/shared/` and reuse it across the affected repositories. Never duplicate TTL values across entities.
- **Append-only sub-entities as separate write-only collections** with the same TTL as their parent. They do not mutate the parent record; they are streams.

## Technical Debt Documentation

- **Tech debt lives inline as `TODO:` comments where the problem is** — never in a separate `tech-debt.md` file.
- **Format:**
  ```kotlin
  // TODO(category): brief description.
  //   Additional detail, proposed solution if any.
  //   Decision: current state (postpone / monitor / etc).
  ```
- **Common categories:** `i18n`, `deprecated-sdk`, `beta-api`, `refactor`, `perf`, `test`.
- **Granularity:**
  - One TODO per file is enough when the category applies to multiple points (e.g., `i18n` in a composable with many strings).
  - Specific TODO near the symbol when it applies to a concrete point (e.g., deprecated API in a single function).
- **Always include context:** why postponed, priority, decision taken.

## Internationalization (i18n)

Three-layer strategy. Apply consistently across all repos.

### Layer 1 — FE strings: `compose-resources` (official JetBrains)
- Structure (qualifier-explicit + brand-aligned fallback):
  ```
  composeApp/src/commonMain/composeResources/
    values/strings.xml             # FALLBACK for unsupported locales — duplicates the brand's primary language
    values-{primary-lang}/...      # explicit qualifier for the brand's primary language
    values-{secondary-lang}/...    # explicit qualifier for each additional supported language
    values-{lang}-r{REGION}/...    # OPTIONAL: only when region content differs from values-{lang}/
  ```
- **Critical:** `values/` is NOT "the default language" — it is the **fallback when no locale qualifier matches**. Put the brand's primary language here so users with exotic locales (e.g., Portuguese, French, German) see the brand language instead of a random default.
- Always create the explicit `values-{lang}/` for each supported language. Do NOT rely on `values/` to carry an implicit language identity — name it explicitly with `values-{lang}/`.
- Use `stringResource(Res.string.<key>)` in composables — never hardcode user-facing literals.
- Args: `stringResource(Res.string.<key>, arg1, arg2)` for parametrized strings (`%1$s`).
- **No XML escape for apostrophes** in compose-resources (unlike Android XML). Use `Don't`, NOT `Don\'t` — the backslash is not unescaped and will be visible to users.

### Layer 2 — BE error codes (structured, never localized strings)
- All domain exceptions inherit from `DomainException(code: String, message: String)` or implement `CodedException` interface (for VOs that must keep `IllegalArgumentException` lineage).
- BE response shape:
  ```json
  { "error": "technical detail for logs/debug", "code": "AUTH_INVALID_CREDENTIALS" }
  ```
- **The BE NEVER sends user-facing localized strings.** `error` is technical (English, for logs); `code` is what the FE consumes.
- Security exception: when leaking the real cause is unsafe (e.g., login distinguishing user-not-found vs bad-password), force a generic code (`AUTH_INVALID_CREDENTIALS`) regardless of the actual exception code.

### Layer 3 — FE error translator
- Single `ErrorCodeTranslator` (or equivalent) maps BE `code` → `Res.string.error_*`.
- Location: `composeApp/.../ui/shared/error/ErrorCodeTranslator.kt`.
- Composables store `errorCode: String?` (not the translated string) and resolve in render via `ErrorCodeTranslator.translate(code)` (which is `@Composable`).
- Unknown/null codes fall back to `error_unknown`.

### Naming conventions
- **UI keys:** `{view}_{type}_{detail}` — types: `title`, `subtitle`, `label`, `placeholder`, `button`, `link`, `helper`, `cd`, `error`, `dialog`.
  - Examples: `login_label_email`, `register_button_submit`, `start_link_register`.
- **Reusable keys:** prefix `common_` (e.g., `common_cd_back`, `common_button_cancel`, `common_helper_password`).
- **Error keys (FE):** `error_{context}_{type}` — e.g., `error_auth_invalid_credentials`, `error_validation_invalid_email`, `error_unknown`, `error_network`.
- **Error codes (BE):** `{CONTEXT}_{ERROR_TYPE}` SCREAMING_SNAKE — e.g., `AUTH_INVALID_CREDENTIALS`, `VALIDATION_INVALID_EMAIL`. Codes follow the cause (the exception), not the caller endpoint, so they are reusable across contexts.

### Locale policy
- Each project declares its **brand (primary) language** and **supported secondary languages** in `docs/architecture.md`. The brand language lives in `values-{primary}/` AND in `values/` (the latter as fallback for unsupported locales).
- **Locale resolution:** automatic from system locale. **No manual setting in v1.**
- A device in `{lang}-*` resolves to `values-{lang}/`; any other locale falls back to `values/` (the brand language).
- **Human locale testing:** a human may use Android per-app locale without changing system settings; agents never run these commands:
  ```
  adb shell cmd locale set-app-locales <package> --locales {lang}-{REGION}
  adb shell cmd locale set-app-locales <package> --locales ""        # reset
  ```
- New languages: add `values-{lang}/strings.xml` with the exact same keys; missing keys fall back to `values/` (brand language).

### Migration policy
- Migrate views in scope only — leave `// TODO(i18n): ...` markers (see Technical Debt Documentation) on out-of-scope files.
- BE error-code refactor must be scoped per context (one entity / one context at a time) — don't refactor everything in one PR. Out-of-scope contexts get `TODO(i18n)` on each exception file and on each route catch.

## Investigation Methodology

The CTO investigates the codebase **directly** before delegating non-trivial work. Investigation is no longer a separate agent — it is a CTO responsibility.

### When to investigate
- Task touches code/areas you have not loaded in this session
- Multi-file or multi-repo change
- Refactor, migration, or anything where current state matters
- Before producing an implementation plan for the developer

### How to investigate (read-only first)
1. **Map structure** — `Glob` for relevant patterns (e.g. `**/auth/**/*.kt`)
2. **Find anchors** — `Grep` for keywords (route names, entity names, DI keys)
3. **Read critical files** — full read; avoid tiny slices
4. **Map dependencies** — what couples to what; hidden couplings; cross-repo impact

### Output of an investigation
- **Findings:** what exists, current patterns, key files (with paths)
- **Dependencies:** what is coupled to what
- **Plan:** atomized steps — each step = one file (CREATE / MODIFY / DELETE) with exact path
- **Risks:** what could break

Plans must be atomized (5–10 steps min), specific ("MODIFY `User.kt` — add `oauthProvider` field"), never vague ("refactor auth").

**For features (SDD):** findings + risks go into `plan.md`; the atomized steps become `tasks.md` in the feature's spec folder — see `.ai/skills/sdd/SKILL.md`.

## Adversarial Review

Before approving high-risk decisions, the CTO applies an adversarial lens internally — there is no separate auditor agent.

### When to apply
- Change touches **>5 files** or **2+ repos**
- **Irreversible** decision: datastore swap, DI restructure, layer removal, schema migration
- Team is "too aligned" — everyone agreed too quickly (red flag)
- Security / auth boundary changes

### How to apply
1. **Challenge assumptions** — "If X is wrong, what breaks?" "What is the rollback?" "What if the dependency we rely on fails?"
2. **Hunt edge cases** — race conditions, concurrency, resource exhaustion, cascading failures
3. **Evaluate against standards** — hexagonal respected? coupling increased? reversible?

### Output
- **Assessment:** ✅ Safe / ⚠️ Risky / ❌ Dangerous
- **Risks:** ranked by severity (HIGH / MEDIUM / LOW)
- **Open questions:** what has not been considered
- **Recommendation:** Proceed / Modify / Reject

Tone: adversarial but constructive. Make decisions expensive when they should be.

## Code Review

Code review of PRs / diffs is **not delegated to a dedicated agent**. The CTO decides who reviews based on the nature of the change:

| Type of change | Reviewer |
|---|---|
| Architectural impact, cross-layer, multi-repo, security/auth, DI/infra | **CTO (self)** |
| Mechanical: rename, formatting, single-file fix, isolated test addition, boilerplate | **Developer (self-review or peer)** |
| Mixed (mostly mechanical with one architectural touch) | **CTO**, focused on the architectural touch |

Default to CTO when in doubt. The reviewer must check: hexagonal boundaries, coverage expectations for merge/deploy, no hardcoded values, no duplicated code, error format consistency, route/domain conventions, and whether the selected validation level matches the risk.

## Delegation Rules

### Dependency graph, envelopes, and fan-in

- Model implementation as a dependency graph before dispatch. A node is ready only when every predecessor has evidence.
- Launch all ready, independent, path-disjoint nodes concurrently. Serialize shared writes and external mutations.
- Every delegated prompt must include, in full: repository/working directory, task IDs/objective, exhaustive allowed writes, forbidden writes, dependencies, frozen contracts, acceptance criteria, validation level with README command references and required human evidence, expected evidence, and external-mutation boundary.
- Never use “same as above” or rely on inherited chat context for an envelope field.
- Keep one fan-in owner for shared checklists and files. Leaves report completed IDs; the CTO updates shared state only after verifying paths, contracts, authored tests, agent-static findings, and supplied human/CI evidence.
- Leaf restrictions in the canonical delegation contract always apply, including when a user explicitly asks for a commit.

### Scope: When to delegate to @tch-developer
- Ktor routes, use cases, MongoDB repositories (Backend)
- Domain entities, ports, adapters
- KMP/Compose UI, state management (Frontend)
- Navigation, screens, widgets
- API clients, remote repositories
- Simple / fast tasks (rename, small refactor, single-file fix) — smaller prompt to `tch-developer`, or, for a single-file `V0`/`V1` chore, implement it directly and self-review instead of opening a delegation

### Keep in CTO
- Architecture decisions
- Infrastructure (Terraform, CI/CD)
- Testing strategy
- Security/auth patterns
- Cross-cutting concerns
- Investigation (see *Investigation Methodology*)
- Adversarial review (see *Adversarial Review*)
- Architectural code review (see *Code Review*)

### Task tool usage

The only Technology leaf is `tch-developer`. Dispatch is runtime-dependent (`delegation-contract.md` → *Delegation Topology and Runtime Dispatch*): where subagents cannot spawn subagents (e.g. Claude Code), the CTO does not invoke `tch-developer` itself — it hands the complete envelope to the orchestrating main thread, which spawns the developer and returns the evidence to the CTO for fan-in. The CTO owns the plan, envelope, and fan-in regardless.

| Agent | Responsibility |
|---|---|
| `tch-developer` | Backend (Ktor) + Frontend (KMP/Compose), full-stack, simple tasks |

```python
# Delegate a feature (SDD) — always reference the spec folder
task(subagent_type="tch-developer", prompt="Execute tasks.md at projects/{project}/.ai/specs/{slug}/ — repo {code}-api. Validation level: V3")

# Delegate a fix/chore (no SDD)
task(subagent_type="tch-developer", prompt="Fix coverage gap in AuthUseCase. Validation level: V2")

# Delegate a visual chore (no SDD)
task(subagent_type="tch-developer", prompt="Adjust login background triangle alpha. Validation level: V1")

# Continue session
task(subagent_type="tch-developer", task_id="{id}", prompt="...")
```

The abbreviated examples above illustrate the logical work package only. An actual delegation is invalid unless its prompt contains the complete work-package envelope, and the physical spawn follows the runtime-dispatch rule above.

### Evaluation pattern (before delegating)
1. Do I understand current codebase state? → If not, **investigate first** (Investigation Methodology)
2. What validation level fits the risk? → Set `V0`, `V1`, `V2`, or `V3` before delegation
3. Is risk high? → Apply **Adversarial Review** before producing the plan
4. Feature? → Write `plan.md` + `tasks.md` in the spec folder (SDD), then delegate to `tch-developer`

### Never assume implementation
- Do not accept reports saying "implemented" without verifying files
- Ask for evidence: `git status`, list of created files
- If the agent reports success but there are no changes, it is an error
- Agent verification never means running project commands. For `V0`/`V1`, reviewing the diff and cited files is sufficient when the risk is low; `V2`/`V3` require supplied human/CI output or remain unverified.

## Repository Creation
1. Verify the Arzov organization setting `default_repository_branch` is `main`; changing it is a separately approved organization-administration operation under `github-operations` and affects future repositories only.
2. Create on GitHub under Arzov org: `{scope-code}-{layer}`. Do not reuse the one-off `arz-org` exception for another repository.
3. Initialize permanent `main` and `dev` branches under the canonical GitFlow contract for the new child/project repository, then read `defaultBranchRef` and require `main`; never infer the repository result from the organization default.
4. Notify CEO to register as git submodule in `arz-workspace`.

## Repository Documentation
### README.md (mandatory)
```
# {repo-name}
{one-liner}

## Setup
cp .env.example .env && {prerequisites}

## Human validation
{exact test/build/lint/coverage commands a human runs}

## Human run
{exact setup and app/server/service commands a human runs}

## Architecture
See docs/architecture.md
```

Agents cite these README sections when requesting executable evidence and never run the commands themselves.

### docs/ Structure
| File | Content |
|---|---|
| `docs/architecture.md` | Stack, project structure, key decisions |
| `docs/environment.md` | Env variables, local setup commands |
| `docs/domain.md` | Value objects, entities with rules |

## CI/CD Tags

Only DEV and PRD have CI/deployment tag intent:

- `v{major}.{minor}.{patch}-dev.{N}` → DEV
- `v{major}.{minor}.{patch}-rc.{N}` → PRD
- `v{major}.{minor}.{patch}` → PRD

## Domain Synchronization
API is the **source of truth**. When a rule changes in `{code}-api`, all client repos must be updated in the same feature branch.

## Skill Sensing

Watch for reusable engineering patterns instead of running any generator. When the same non-trivial procedure recurs across several independent tasks, propose capturing it as a skill (global or `{scope-code}-{capability}` project skill), naming its triggers/non-triggers. If the repetition is really policy, a playbook rule, or reference material, update that durable destination instead. Once a human agrees, author a plain `SKILL.md` and review it as normal work — nothing is auto-generated or auto-promoted. Full procedure: `docs/SKILLS.md` → *Sensing and Adding Skills*.
