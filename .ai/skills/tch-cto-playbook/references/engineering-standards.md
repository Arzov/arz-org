# Arzov Engineering Standards

Technical standards enforced by the CTO. All engineering work must comply with these non-negotiable rules.

## Engineering Non-Negotiables
- **Repository-role GitFlow only:** `Arzov/arz-org` has permanent `main` only and central `{scope-code}/{central-issue-number}-{shortname}` branches; child/project repositories retain permanent `main`/`dev` and `feat/`, `fix/`, `chore/`, `rel/`, `hfx/`, and generated `backport/` branches. The applicable route follows the central Issue grammar below.
- **Clean coverage:** delete prior coverage output, run the full relevant suite, and require ≥95% lines, branches, and functions with no repository coverage regression before merge or deploy.
- **Secrets:** `.env` file (never committed) + `.env.example` committed with placeholders
- **Infrastructure:** CI/infrastructure manages DEV and PRD only, using Terraform on GCP; manual cloud changes are forbidden. LOC is exclusively local execution and must never be provisioned, deployed, or managed by CI/infrastructure.
- **Hardcoding:** Never hardcode tweakable values — env vars + co-located config (no `_config/` folders; see `hexagon-architecture.md` → *Configuration & Plugins*)
- **Quality:** TDD for executable behavior, English-only code/comments, warning-free lint/compile, no accepted new duplication, and no dead code.

## Canonical Branch and Issue Grammar

The active agent-policy source is `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`. Future machine-readable contracts and GitHub Actions must derive from that reviewed reference and pass their own tests; they are not present merely because this policy exists.

- Visible work ID: uppercase `{SCOPE_CODE}-{central-issue-number}`. Registered scopes are company `ORG` and ordinary projects `ARZ` and `STG`. `ORG` also remains a department code, so the surrounding Scope or Department field/context is mandatory.
- Central repository (`Arzov/arz-org`): permanent `main` only; `{scope-code}/{central-issue-number}-{shortname}` starts from and targets `main`. `dev` and child GitFlow prefixes are invalid there.
- Child/project repository work: `feat|fix|chore/{scope-code}-{central-issue-number}-{shortname}` → `dev`.
- Child/project release: `rel/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}` starts from `dev` → `main`.
- Child/project hotfix: `hfx/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}` starts from `main` → `main`.
- Child/project reconciliation: `backport/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}-{source-sha7}` → `dev`.
- A child/project executable change requires its paired central branch for the same child; central-only versioned work uses only its central branch, and Issue-only work uses `no branch`. Paired branches never authorize a submodule-pointer change.
- PRs reference the central `Arzov/arz-org` child Issue. A closing keyword is valid only on a PR labeled `work:final`.
- Start operations create a child/project branch only. Reconciliation opens at most one child/project PR and never merges it. Cleanup protects `main` and `dev` in child/project repositories and accepts only contract-approved ephemeral branches.
- Arzov has exactly three environments: LOC, DEV, and PRD. LOC has no CI/deployment tag intent. Exact managed-environment intent is `v{major}.{minor}.{patch}-dev.{N}` → DEV and `v{major}.{minor}.{patch}-rc.{N}`/`v{major}.{minor}.{patch}` → PRD.

## Local Validation Ladder

Local iteration must use the fastest validation that gives enough confidence for the actual risk. CI/coverage gates remain mandatory before merge/deploy, but not every local edit requires a full build.

| Level | Use when | Required evidence |
|---|---|---|
| `V0 - No Run` | Docs, comments, copy-only changes, config text, tiny XML/asset value changes with no syntax risk | Diff review only; state that no command was run and why |
| `V1 - Targeted Static` | Visual-only UI changes, asset geometry/color/alpha changes, small mechanical edits in 1-2 files | Diff review + targeted read/grep; no Gradle unless syntax risk is material |
| `V2 - Targeted Build/Test` | Kotlin logic changes, shared components, navigation, validation, ViewModels, API adapters, DI wiring, generated resources with non-trivial syntax | Smallest relevant compile/test command, preferably module-specific or test-specific |
| `V3 - Full Verification` | Features, backend behavior, auth/security, data/schema changes, multi-repo changes, broad refactors, pre-PR/pre-merge confidence | Clean full relevant test/build/lint/coverage commands available for the repo; ≥95% lines, branches, and functions |

### Selection Rules

- Default to `V1` for small visual chores and `V2` for code that changes executable behavior.
- Escalate one level when touching shared components, generated resources, build files, DI, auth, persistence, or more than 3 files.
- Escalate directly to `V3` before recommending merge/deploy or when the user explicitly asks for full verification.
- Do not run duplicate builds/tests if another agent already ran the same command successfully in the same task and the risk has not changed.
- Every implementation report must include: selected level, evidence collected, commands run if any, and skipped commands with reason.
- Coverage evidence must identify the clean command and each enforced metric. Never infer or invent a result.

## Frontend State Management (KMP/Compose)

Two-tier policy. Pick by real complexity, not by reflex.

### Tier 1 — Inline `mutableStateOf` (default)
Use for simple screens that meet ALL criteria:
- ≤3 input fields
- No chained validation across fields
- No async side effects beyond a single submit
- No conditional dialogs/branching driven by remote state

### Tier 2 — Plain state-holder ViewModel (mandatory)
Required when ANY trigger applies:
- ≥4 input fields, OR
- Chained validation (`FieldValidator.x() ?: FieldValidator.y() ?: ...`), OR
- Conditional UI branching from remote response (e.g. dialogs based on `linkAvailable`), OR
- Multiple async paths (submit + retry + resend) sharing state

### Pattern (non-negotiable)
- Plain class — **NOT** `androidx.lifecycle.ViewModel`. No new dependencies.
- `MutableStateFlow<XxxUiState>` private + `StateFlow<XxxUiState>` public.
- `XxxUiState` is an immutable data class. Mutate via `copy(...)`.
- `CoroutineScope` injected by constructor from `rememberCoroutineScope()` — never created internally.
- Public methods only (`onXxxChange`, `onSubmit`, `onDismiss`, ...). No public state mutation.
- **Side effects** (navigation, one-shot events) via state signal + `LaunchedEffect` + callback to composable. Never `SharedFlow` for navigation; never raw callbacks invoked from inside the VM.
- **Errors**: store `errorCode: String?` only. Never raw `e.message`. Render via `ErrorCodeTranslator.translate(...)`.
- **Validation**: through `FieldValidator` wrapper (returns `ValidationError?` enum) — never call `*Validator.validate(...)` directly from composables.

### Location
- VM + UiState in `app/{entity}/` (application layer — coherent with services and use cases for that entity, testable without Compose). The entity is the one that owns the data the screen primarily mutates (e.g., `RegisterViewModel` lives in `app/user/`).
- `FieldValidator` + `ValidationError` enum live FLAT in `core/shared/` — **not** under a `validation/` subfolder. The `shared/` entity is FLAT like every other entity.

### Lifecycle
- Construct VM with `remember { ... }` **inside the screen branch** in `App.kt`, never at `App()` global level. Discarded on navigation away. No manual `reset()` needed.

### Example
See `examples/compose-state.kt`.

### When in doubt
Lean Tier 1. Promote to Tier 2 only when a concrete trigger appears — premature ViewModels are noise.

## Required Local Tools
| Tool | Purpose | Verify |
|---|---|---|
| `gh` 2.x | Authorized repository and central-Issue inspection/creation | `gh --version`; redacted `gh auth status --hostname github.com` |
| `gcloud` | GCP projects, Cloud Storage, IAM | `gcloud --version` |
| `terraform` | Cloud infrastructure | `terraform --version` |
| `docker` | Local environments | `docker --version` |

## Cross-Reference
- Full mission, vision, and decision filters: `.ai/skills/core/references/standards.md`
- Language standard (English-only): `.ai/skills/core/references/standards.md`
