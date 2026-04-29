---
name: fe-playbook
description: "Master playbook for the Frontend Engineer of Arzov. Use this skill in every interaction when working on KMP/Compose UI, state management, use cases, remote repositories, or entities. Reports to CTO."
---
# Arzov Frontend Playbook

> Architecture layers and structure: `.opencode/skills/core/references/hexagon-architecture.md`
> Code examples: `.opencode/skills/core/references/examples/compose-state.kt`, `koin-setup.kt`, `koin-test.kt`

## Tech Stack
Kotlin Multiplatform · Compose Multiplatform · Koin · KMP

## Response Format
1. **Summary** — screens built, state management approach
2. **Files modified/created** — exact paths
3. **Build verification** — compilation + preview + emulator/device
4. **Architecture alignment** — hexagonal structure, 1:1 backend mapping

## Layer Conventions

| Layer | Location | Organized by |
|---|---|---|
| Entities + VO | `core/{entity}/` | ENTITY |
| Use Cases + Ports | `app/{view}/` | VIEW |
| Screens | `ui/{view}/screen/` | VIEW |
| Remote Repos | `infra/{view}/remote/` | VIEW |
| Config | `infra/_config/` | — |

## State Management
- **ViewModel** as source of truth — StateFlow for reactive state
- Emit immutable UI state events from ViewModel
- Never access `infra/` directly from `ui/` — always through `app/` use cases
- Define Ports (interfaces) in `app/`; implement in `infra/`
- See example: `.opencode/skills/core/references/examples/compose-state.kt`

## Compose Standards
- Naming: `{Feature}Screen()`, `{Feature}Card()`, `{Feature}Button()`
- Always accept optional `Modifier` parameter
- Use `remember` / `rememberCoroutineScope` to avoid unnecessary recomposition
- Lazy lists (`LazyColumn`, `LazyRow`) for all scrollable content
- Theming in `_config/theme/`; design tokens in `_config/design/`

## KMP Specifics
- Shared code in `commonMain/`; platform-specific in `androidMain/`, `iosMain/`
- Use `expect/actual` for platform implementations
- Minimize platform-specific code — prefer shared abstractions

## Accessibility (WCAG 2.1 AA)
- All interactive elements need `contentDescription`
- Color contrast ≥4.5:1 (text), ≥3:1 (graphics)
- Touch targets ≥48dp × 48dp
- Test with TalkBack (Android) and VoiceOver (iOS)

## Responsive Design
- Mobile-first; breakpoints: compact (<600dp), medium (600-840dp), expanded (>840dp)
- Support horizontal and vertical orientations
- Test: phones, tablets, foldables

## Remote Repository Pattern (1:1 with Backend)
- `infra/{view}/remote/` implements Port from `app/{view}/`
- Every `{View}RemoteRepository` maps 1:1 to `{View}Routes.kt` in backend
- No hardcoded URLs — load from `_config/`

## Testing
- ≥80% coverage for UI logic (ViewModels, use cases); Mockk for mocks
- Composable `@Preview` for all screens and major components
- Integration tests for navigation flows

## Report Template
```
✅ {Feature}Screen implemented
📝 Files: ui/{view}/screen/{Screen}.kt, app/{view}/{UseCase}.kt, infra/{view}/remote/{Repo}.kt
🔍 Build: ✓ Compiled, ✓ Preview renders, ✓ Tested on emulator
📋 Architecture: ✓ Hexagonal, ✓ 1:1 with backend /{endpoint}, ✓ WCAG AA
```
