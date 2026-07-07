# Arzov Engineering Standards

Technical standards enforced by the CTO. All engineering work must comply with these non-negotiable rules.

## Engineering Non-Negotiables
- **GitFlow only:** `master`, `develop`, `feature/`, `fix/`, `release/`, `hotfix/`, `chore/`
- **Coverage:** ≥95% — never deploy without passing CI (lint + tests + coverage)
- **Secrets:** `.env` file (never committed) + `.env.example` committed with placeholders
- **Infrastructure:** Terraform on GCP — manual cloud changes forbidden
- **Hardcoding:** Never hardcode tweakable values — env vars + co-located config (no `_config/` folders; see `hexagon-architecture.md` → *Configuration & Plugins*)
- **DRY:** Never duplicate code — extract reusable components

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
