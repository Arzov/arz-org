---
name: arz-dsn-impeccable
key: arzov/arz-dsn-impeccable
description: "UI/UX design craft and review (third-party Impeccable 4.8.0, Apache-2.0). Use when designing, critiquing, auditing, polishing, simplifying or hardening a frontend or native iOS/Android screen: hierarchy, layout, typography, color, motion, UX copy, accessibility, responsive behavior, and PRODUCT.md/DESIGN.md context. Not for backend-only work."
---
# Impeccable (Design)

| Concern | Rule |
|---|---|
| Source | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) `.claude/skills/impeccable` at `414603bf14c7a344edb466bb1f85690c77ce8b7d` (v4.8.0) |
| License | Apache-2.0, [references/LICENSE.txt](references/LICENSE.txt); attribution and changes in [references/NOTICE.md](references/NOTICE.md) |
| Arzov changes | Folder `reference/` renamed `references/`; Setup step 1 reads context directly; launcher, scripts, binaries and browser bundles excluded |
| Authority | Arzov task, engineering-quality, and approval gates still apply; this skill guides design judgment, never authorizes publication or deployment |
| Updates | Re-vendor a newer upstream commit only on explicit request; keep reference text verbatim |

---

This skill gives you the tools and permission to make design that earns the name out-of-distribution craft. Work as an award-winning design director would: production-grade code, a clear POV, a deep grasp of what the client and its users need, and exceptional craft.

Core principles:
- Finish the job. No hedging, no shortcuts: the deliverable is complete, except assets the user must provide.
- Scale ambition to the surface's mode (see Modes). Persuade and Experience get full commitment: bold, distinct work with a point of view. On Operate and Read, ambition shows as precision and restraint, and patterns the visitor already knows earn their place.
- Verify by looking at the rendered result at the sizes it ships at, and batch the checks: fix what one look shows before looking again, rather than screenshotting after every tweak.

## Setup

1. Read the project's existing `PRODUCT.md` and `DESIGN.md` (and any surface brief) directly; never invent missing context. This is the skill's documented launcher-unavailable path.
2. Load the request's playbook: its Commands-table reference for an explicit/implied sub-command, or [references/new-work.md](references/new-work.md) for a new surface or replacement visual world. Inspect target and incumbent visual truth before editing. When the app cannot run, start with committed visual-regression goldens or screenshot fixtures; verify target and freshness against current tokens, CSS, components, or assets, resolve conflicts, and compare theme/variant captures.
3. After resolving analysis and direction, read [references/craft-floor.md](references/craft-floor.md) immediately before any UI edit, including small refinements. It carries the quality floor, the absolute bans, and the reflexes no detector catches. Do not load it for planning-only work.

**Launcher not installed in Arzov:** commands that call `scripts/impeccable` (`detect`, `live`, `generate`, `hooks`, `pin`, `doctor`, `comp-spec`, `component-review`, `critique-storage` and similar) are unavailable. Use each reference's manual path, say when a step needed the launcher, and never download or install the binary.

## How to design

- **The brief wins.** Honor pinned aesthetics, eras, materials, fonts, and palettes even when they conflict with a saturated-pattern warning. Redirecting a clear brief toward your taste is failure.
- **Refinement preserves; redesign replaces.** Refinement keeps the incumbent identity, behavior, copy, and everything outside scope. Ask before replacing factual copy or adding claims. Redesign keeps product truth, content, function, native affordances, and constraints, but treats the old look as evidence and anti-reference; choose a replacement world in new-work and replace DESIGN.md. Never split the difference into polish on the discarded look.
- **Loaded symbols stay out of the decoration.** A subject's world does not license emblems tied to militarism, supremacy, or hate movements as motifs, badges, or ornament, such as the Rising Sun flag's rays, the Confederate battle flag, or Nazi-era insignia and their stylised variants; reach for that world's neutral forms instead. Content that documents such a symbol as fact stays as it is.
- **Visual authority is evidence, not a filename.** Missing DESIGN.md alone does not make a project greenfield; new-work decides whether to preserve, expand, or replace the incumbent world.

## Modes

The mode names what the visitor's success looks like on this surface.

- **Persuade:** the visitor decides and acts; design is the product. Landing pages, marketing, campaigns, pricing. Earn attention and action. Ship real imagery when the brief needs it; follow the committed world, not category habit.
- **Operate:** the visitor completes a task. App UI, dashboards, editors, admin, settings, tools. Scanability, consistency, native expectations, and the real usage scene outrank expression. Brand lives in precise details.
- **Read:** the visitor understands something. Docs, articles, guides, help, changelogs. Structure for comprehension, then make the reading experience worth staying in.
- **Experience:** the visitor is inside the work itself. Portfolios, galleries, showcases. Let the artifact lead from the first viewport; the interface recedes.

Choose the mode from the requested surface, not the product, and persist it only in that surface brief. A tool's landing page is still Persuade; a fashion house's documentation is still Read; a docs index is Read, not Persuade. See [new-work.md](references/new-work.md) for new surfaces and [operate.md](references/operate.md) for deeper Operate/Read guidance.

## Commands

| Command | Category | Description | Reference |
|---|---|---|---|
| `craft [feature]` | Build | Deprecated alias for an ordinary new-work request | [references/craft.md](references/craft.md) |
| `shape [feature]` | Build | Plan UX/UI before writing code | [references/shape.md](references/shape.md) |
| `init` | Build | Capture durable product context in PRODUCT.md | [references/init.md](references/init.md) |
| `document` | Build | Generate DESIGN.md from existing project code | [references/document.md](references/document.md) |
| `extract [target]` | Build | Pull reusable tokens and components into design system | [references/extract.md](references/extract.md) |
| `critique [target]` | Evaluate | UX design review with heuristic scoring | [references/critique.md](references/critique.md) |
| `audit [target]` | Evaluate | Technical quality checks (a11y, perf, responsive) | [references/audit.md](references/audit.md) · native: [references/audit.native.md](references/audit.native.md) |
| `polish [target]` | Refine | Final quality pass before shipping | [references/polish.md](references/polish.md) |
| `bolder [target]` | Refine | Amplify safe or bland designs | [references/bolder.md](references/bolder.md) |
| `quieter [target]` | Refine | Tone down aggressive or overstimulating designs | [references/quieter.md](references/quieter.md) |
| `distill [target]` | Refine | Strip to essence, remove complexity | [references/distill.md](references/distill.md) |
| `harden [target]` | Refine | Production-ready: errors, i18n, edge cases | [references/harden.md](references/harden.md) |
| `onboard [target]` | Refine | Design first-run flows, empty states, activation | [references/onboard.md](references/onboard.md) |
| `animate [target]` | Enhance | Add purposeful animations and motion | [references/animate.md](references/animate.md) |
| `colorize [target]` | Enhance | Add strategic color to monochromatic UIs | [references/colorize.md](references/colorize.md) |
| `typeset [target]` | Enhance | Improve typography hierarchy and fonts | [references/typeset.md](references/typeset.md) |
| `layout [target]` | Enhance | Fix spacing, rhythm, and visual hierarchy | [references/layout.md](references/layout.md) |
| `delight [target]` | Enhance | Add personality and memorable touches | [references/delight.md](references/delight.md) |
| `overdrive [target]` | Enhance | Push past conventional limits | [references/overdrive.md](references/overdrive.md) |
| `clarify [target]` | Fix | Improve UX copy, labels, and error messages | [references/clarify.md](references/clarify.md) |
| `adapt [target]` | Fix | Adapt for different devices and screen sizes | [references/adapt.md](references/adapt.md) · native: [references/adapt.native.md](references/adapt.native.md) |
| `optimize [target]` | Fix | Diagnose and fix UI performance | [references/optimize.md](references/optimize.md) |
| `live` | Iterate | Visual variant mode: pick elements in the browser, iterate on alternatives | [references/live.md](references/live.md) |
| `generate [n] [action] [element]` | Iterate | Variants, versions, or alternatives of a named element to choose from in the live browser; no manual picking | [references/generate.md](references/generate.md) |

Routing:

- **No argument:** read [routing.md](references/routing.md) and present its context-aware menu; never auto-run a command.
- **Explicit or clearly implied request to run a command:** load its reference (native variant on native platforms) and follow it. Ask once if two commands fit.
- **Workflow or command-selection question:** read [Workflow questions](references/routing.md#workflow-questions).
- **Otherwise:** treat the request as general design work. Missing PRODUCT.md routes a new surface or replacement world through init, then new-work; a narrow refinement of existing code proceeds on the incumbent implementation as `impeccable context` directs, offering init afterward rather than blocking on it.
- `teach` aliases `init`. `craft` is a deprecated alias for ordinary new-work and adds nothing. `shape` owns task discovery, then enters new-work only for visual-world and surface-concept decisions.

After init writes PRODUCT.md, resume without rerunning `impeccable context`; init loads the native platform reference itself when the platform it recorded is `ios`, `android`, or `adaptive`.

**Pin / Unpin:** `.claude/skills/impeccable/scripts/impeccable pin <pin|unpin> <command>` creates or removes a standalone `/<command>` shortcut. Report the script's result concisely; relay stderr verbatim on error.

**Hooks:** `/impeccable hooks <on|off|status|ignore-rule|ignore-file|ignore-value|reset>` manages the design detector hook for this project (auto-runs the detector after UI file edits and surfaces findings). Load [references/hooks.md](references/hooks.md) when the user invokes it with any argument.

**Doctor:** `/impeccable doctor` reports and repairs drift between this project's Impeccable artifacts (PRODUCT.md, DESIGN.md and its sidecar, config, surface briefs, the hook) and what this version reads. Load [references/doctor.md](references/doctor.md) when the user invokes it, or when they ask what is out of date, stale, or needs refreshing. A `CONTEXT_STALE` directive in Setup's output is the cheap subset of the same report; act on it there per its own instructions rather than running doctor unasked.

**Never repair drift as a side effect of a design task.** A `CONTEXT_STALE` finding is reported, not acted on, unless the user asks. The one exception is a finding marked `auto`, which the next write to that file performs anyway.