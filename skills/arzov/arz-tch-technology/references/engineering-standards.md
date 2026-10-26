# Arzov Engineering Standards
Technical standards enforced by the CEO; all engineering work must comply with these non-negotiable rules.

## Engineering Non-Negotiables
- **Unified GitFlow:** `gitflow-guide.md` → *Repository Routes*, *Tokens and Grammar*; edited-repository isolation, actual Arzov Control reference, no invented GitHub Issues/branches.
- **Clean coverage:** require fresh agent-, human-, or CI-supplied evidence from a clean full relevant suite showing ≥95% for every repository-configured line, branch, and function metric with no regression before merge/deploy, unless closure explicitly waives named evidence and records residual risk.
- **Secrets:** `.env` file (never committed) + `.env.example` committed with placeholders
- **Infrastructure:** CI/infrastructure manages DEV and PRD only, using Terraform on GCP; manual cloud changes are forbidden. LOC is exclusively local execution and must never be provisioned, deployed, or managed by CI/infrastructure.
- **Hardcoding:** Never hardcode tweakable values — env vars + co-located config (no `_config/` folders; see `hexagon-architecture.md` → *Configuration & Plugins*)
- **Quality:** CEO-authored tests before production implementation, code-only mocked external boundaries, English-only code/comments, fresh lint/compile evidence, no accepted new duplication, and no dead code.
- **Declarative exception:** Do not create or require separate executable tests for purely declarative Terraform/HCL, YAML/JSON manifests, declarative SQL, policy, or configuration; validate through applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence. Embedded imperative code remains test-first.
- **Corporate commit identity:** before an explicitly authorized commit, confirm `git config user.email` ends with `@arzov.com`, per `skills/arzov/arz-tch-commit/SKILL.md` → *Preflight*. On mismatch, report instead of committing/reconfiguring Git; no default commit/push.
- **JSON configuration well-formedness:** before landing JSON configuration, read the complete changed file and validate it with an available tool-native parser/schema command. Never use Python or create a custom validation script without prior human approval.

## Canonical Branch and Task Grammar

GitFlow owner: `skills/arzov/arz-tch-technology/references/gitflow-guide.md`; Arzov Control owns Tasks, evidence, lifecycle, closure. Worktrees only in edited repositories, `.ai/.worktrees/{SCOPE}-{task-reference}-{slug}/`; no central route or numeric GitHub Issue requirement. Any explicitly requested machine-readable contract must derive from reviewed policy and pass applicable validation.

## Validation Ladder

Agent execution authority, Red-Green-Refactor, and executable-validation boundary: `skills/arzov/arz-tch-engineering-quality/references/quality-gates.md` and `skills/arzov/arz-str-core/references/standards.md` → *Agent Executable-Validation Boundary*.

| Level | Use when | Required evidence |
|---|---|---|
| `V0 - No Run` | Docs, comments, copy-only changes, config text, tiny XML/asset value changes with no syntax risk | Agent diff review only; `Agent-executed commands: None` and rationale |
| `V1 - Targeted Static` | Visual-only UI changes, asset geometry/color/alpha changes, small mechanical edits in 1-2 files | Agent diff review + targeted `Read`/`Grep`/`Glob`; `Agent-executed commands: None` |
| `V2 - Targeted Build/Test` | Kotlin logic changes, shared components, navigation, validation, ViewModels, API adapters, DI wiring, generated resources with non-trivial syntax | Static findings + smallest exact README command + fresh agent/human/CI output; otherwise `V2 unverified` |
| `V3 - Full Verification` | Features, backend behavior, auth/security, data/schema changes, multi-repo changes, broad refactors, pre-PR/pre-merge confidence | Static findings + README clean full test/build/lint/coverage recipe + complete agent/human/CI output; configured coverage metrics ≥95%; otherwise `V3 unverified` |

### Selection Rules

- Default to `V1` for small visual chores and `V2` for code that changes executable behavior.
- Escalate one level when touching shared components, generated resources, build files, DI, auth, persistence, or more than 3 files.
- Escalate directly to `V3` before recommending merge/deploy or when the user explicitly asks for full verification; execute the README recipe when permitted or request human/CI output.
- Do not request duplicate human runs when fresh evidence already covers the unchanged diff and selected level.
- Every implementation report includes selected level, static evidence, exact commands, executor/provenance, observed results, and missing/skipped evidence with reason.
- Coverage evidence identifies the clean README command, executor/provenance, and each configured metric. Unsupported metrics are reported, never invented.
- A human may explicitly waive absent `V2`/`V3` evidence at closure only with omitted checks and residual risk recorded. A waiver never converts missing evidence into a pass.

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

## Operator and Control-Plane Tools

### Google Cloud

- Google Cloud authentication, service-account exception, provider-denial handling, and DEV/PRD mutation policy: `skills/arzov/arz-str-core/references/standards.md` → *Google Cloud Operator Authentication*.
- GCP investigations prefer the configured authorized Arzov Control integration when supported; native `gcloud` uses the active working user's authentication as fallback. A service account requires a user-identified bounded test.
- DEV is the normal working environment. PRD reads use authorized user permissions; PRD mutations require prior notification and exact explicit authorization, then proceed when Google Cloud permits them.

| Tool | Purpose | Verification source |
|---|---|---|
| `gh` 2.x | Authorized repository, branch, label, commit, PR operations only | `gh --version`; redacted `gh auth status --hostname github.com` |
| `gcloud` | GCP projects, Cloud Storage, IAM | `gcloud --version` |
| `terraform` | Cloud infrastructure | `terraform --version` |
| `docker` | Local environments | `docker --version` |

## Cross-Reference
- Full mission, vision, and decision filters: `skills/arzov/arz-str-core/references/standards.md`
- Language standard (English-only): `skills/arzov/arz-str-core/references/standards.md`
