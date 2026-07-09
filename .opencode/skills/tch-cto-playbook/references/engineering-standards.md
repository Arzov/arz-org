# Arzov Engineering Standards

Technical standards enforced by the CTO. All engineering work must comply with these non-negotiable rules.

## Engineering Non-Negotiables
- **GitFlow only:** `master`, `develop`, `feature/`, `fix/`, `release/`, `hotfix/`, `chore/`
- **Coverage:** ≥95% before merge/deploy - never deploy without passing CI (lint + tests + coverage)
- **Secrets:** `.env` file (never committed) + `.env.example` committed with placeholders
- **Infrastructure:** Terraform on GCP — manual cloud changes forbidden
- **Hardcoding:** Never hardcode tweakable values — env vars + co-located config (no `_config/` folders; see `hexagon-architecture.md` → *Configuration & Plugins*)
- **DRY:** Never duplicate code — extract reusable components

## Local Validation Ladder

Local iteration must use the fastest validation that gives enough confidence for the actual risk. CI/coverage gates remain mandatory before merge/deploy, but not every local edit requires a full build.

| Level | Use when | Required evidence |
|---|---|---|
| `V0 - No Run` | Docs, comments, copy-only changes, config text, tiny XML/asset value changes with no syntax risk | Diff review only; state that no command was run and why |
| `V1 - Targeted Static` | Visual-only UI changes, asset geometry/color/alpha changes, small mechanical edits in 1-2 files | Diff review + targeted read/grep; no Gradle unless syntax risk is material |
| `V2 - Targeted Build/Test` | Kotlin logic changes, shared components, navigation, validation, ViewModels, API adapters, DI wiring, generated resources with non-trivial syntax | Smallest relevant compile/test command, preferably module-specific or test-specific |
| `V3 - Full Verification` | Features, backend behavior, auth/security, data/schema changes, multi-repo changes, broad refactors, pre-PR/pre-merge confidence | Full relevant test/build/lint/coverage commands available for the repo |

### Selection Rules

- Default to `V1` for small visual chores and `V2` for code that changes executable behavior.
- Escalate one level when touching shared components, generated resources, build files, DI, auth, persistence, or more than 3 files.
- Escalate directly to `V3` before recommending merge/deploy or when the user explicitly asks for full verification.
- Do not run duplicate builds/tests if another agent already ran the same command successfully in the same task and the risk has not changed.
- Every implementation report must include: selected level, evidence collected, commands run if any, and skipped commands with reason.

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
| `gh` | GitHub repos, branches, PRs | `gh --version` |
| `gcloud` | GCP projects, Cloud Storage, IAM | `gcloud --version` |
| `terraform` | Cloud infrastructure | `terraform --version` |
| `docker` | Local environments | `docker --version` |

## Cross-Reference
- Full mission, vision, and decision filters: `.opencode/skills/core/references/standards.md`
- Language standard (English-only): `.opencode/skills/core/references/standards.md`
