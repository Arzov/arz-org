# Arzov Org design system

Operator tool: calm, dense, legible. Neutral graphite surfaces, one brand blue, color only for meaning. Adapted from the shadcn new-york theme used by Paperclip; reviewed with `arz-dsn-impeccable`.

| Rule | Detail |
|---|---|
| Single source | Values live only in `src/design/tokens.css`; components read semantic tokens, never palette ramps or literals |
| Themes | Light default; dark via `data-theme="dark"`; both define the same semantic names |
| No browser defaults | Select, checkbox, menu, dialog, scrollbars, selection, focus and date fields are themed |
| Icons | `lucide-react`, 14–18px, `aria-hidden`; icon-only buttons need `aria-label` |
| Color is never the only signal | Badges, meters and statuses always carry text |

## Palette

OKLCH ramps. Graphite is neutral with a faint cool tint (hue 265); Arzov blue is the only brand hue (262).

| Ramp | Steps | Use |
|---|---|---|
| `--gray-*` | 0, 50, 100, 150, 200, 300, 400, 450, 500, 600, 700, 800, 850, 900, 925, 950, 975 | Surfaces, lines, text |
| `--blue-*` | 50–900 | Brand: focus, selection, links, active marks, meters |
| `--red-*` | 50, 200, 300, 500, 600, 900, 950 | Errors, destructive actions, danger meters |
| `--green-*` | 50, 300, 500, 600, 950 | Success, done |
| `--amber-*` | 50, 300, 500, 600, 950 | Warnings, in progress, warning meters |
| `--orange-500`, `--violet-400/500` | — | Blocked, in review |

## Semantic tokens

| Token | Light | Dark | Meaning |
|---|---|---|---|
| `--canvas` | gray-0 | gray-950 | Page background |
| `--surface` | gray-0 | gray-925 | Cards, inputs, dialogs |
| `--raised` | gray-0 | gray-850 | Popovers, menus |
| `--sidebar` | gray-50 | gray-975 | Sidebar, lanes, table headers |
| `--subtle` / `--hover` / `--selected` | gray-100 / 150 / 200 | gray-850 / 800 / 700 | Fills by interaction depth |
| `--line` / `--strong-line` | gray-200 / 300 | white 9% / 16% | Dividers / control borders |
| `--text` / `--muted` / `--faint` | gray-975 / 500 / 450 | gray-50 / 400 / 500 | Primary / secondary / meta text |
| `--accent` / `--inverse` | gray-900 / gray-50 | gray-100 / gray-900 | Primary button fill / its text |
| `--brand` / `--brand-soft` | blue-600 / blue-50 | blue-400 / blue 16% | Brand text / brand fill |
| `--link` / `--focus` / `--selection` | blue-600 / 500 / 500 18% | blue-300 / 400 / 400 30% | Links, focus ring, text selection |
| `--error-*`, `--success-*`, `--warning-*` | text 600, bg 50 | text 300, bg 950 | Feedback (`-text`, `-bg`, `-line`) |
| `--meter-track/fill/warning/danger` | gray-150, blue-500, amber-500, red-500 | gray-800, blue-400, amber-500, red-500 | Usage meters |
| `--status-<status>` | see tokens | see tokens | Task workflow dots |

## Typography

Inter Variable for interface text; platform monospace for identifiers, keys, hashes and code.

| Role | Token | Size / weight | Used for |
|---|---|---|---|
| Page title | `--text-xl` | 22 / 600, tracking -0.02em | The page's only `h1` |
| Dialog / empty state | `--text-lg` | 18 / 600 | Modal titles, "What should we work on?" |
| Section / card title | `--text-md` | 15 / 600 | `h2` in cards and sections |
| Body | `--text-base` | 14 / 400, leading 1.55 | Paragraphs, inputs, chat |
| Control / dense | `--text-sm` | 13 / 500 | Buttons, labels, rows, nav |
| Caption | `--text-xs` | 12 / 400–500 | Meta, hints, timestamps |
| Micro | `--text-2xs` | 11 / 500 | Badges, chips, hashes |
| Mono | `--font-mono` | 0.92em | Keys, identifiers, code |

## Space, radius, elevation, motion

| Scale | Values |
|---|---|
| `--space-*` | 1=4, 2=8, 3=12, 4=16, 5=20, 6=24, 8=32, 10=40, 12=48 px |
| `--radius-sm/-/-lg/-full` | 6, 8, 12, 999 px: controls, popovers, cards, pills |
| `--shadow-sm/-/-lg` | Inputs, popovers, dialogs; cards use borders, not shadows |
| `--duration`, `--ease` | 160ms, ease-out-quint; animations respect `prefers-reduced-motion` |

## Components

React primitives live in `src/ui/`; class names are the styling contract.

| Component | File / class | Rules |
|---|---|---|
| Button | `ui/Button.tsx`, `button` + `.primary` `.ghost` `.danger` `.icon-button` | One primary per view; secondary is the default; ghost for toolbars; danger for destructive, `.solid` only in the confirmation |
| Badge | `ui/Badge.tsx`, `.badge.is-{solid,brand,success,warning,danger}` | Short state or classification; text always present |
| Notice | `ui/Notice.tsx`, `.notice`, `.notice.is-*`, `.error` | Inline feedback; errors use `role="alert"` |
| Page header | `ui/PageHeader.tsx`, `.page-header` | Title, one-line purpose, actions on the right |
| Field | `ui/Field.tsx`, `.field` | Label above control; hint below via `aria-describedby` |
| Select | `ui/Select.tsx` (Radix) | All selects; `compact` pills in the composer |
| Checkbox | `ui/Checkbox.tsx` (Radix) | Always with a visible label |
| Menu | `ui/Menu.tsx` (Radix) | Row/entity actions behind `…`; destructive items marked |
| Modal / sheet | `Modal.tsx` | Focus trapped; Escape closes unless busy; sheet for task details |
| Organization switcher | `OrganizationSwitcher.tsx`, `.organization-switcher` | Sidebar brand: active organization and your role; Radix radio menu when you belong to several or may create one (admins, instance owner): "Create organization" opens a dialog and switches to the new organization |
| Member row | `Members.tsx`, `.member-list > .member-row` | Name, email, "You", joined date; admins get a role select and a `…` remove action with confirmation |
| Card | `.card`, `.card-title`, `.card-description`, `.card-section`, `.card-label`, `.card-actions` | Bordered, radius-lg; actions in a bottom row |
| Chip | `.chip-list > .chip` | Mono identifiers (skills) |
| Tabs | `.tabs > [role="tab"]` | Sections of one page (Skills: Organization · Mine · Built-in); active tab underlined in brand, count in `.tab-count` |
| Definition editors | `Definitions.tsx` (`MarkdownField`, `Confirm`, `VersionHistory`) | Markdown with Edit/Preview, destructive confirmation keeping the server's refusal in the dialog, version list; success notices name the recorded `ORG` task |
| Branch model editor | `BranchModel.tsx`, `.branch-model-editor`, `.branch-rows` | No model by default; optional rows of pattern, purpose, base, target |
| Usage meter | `ui/UsageMeter.tsx` | `role="meter"`; warning ≥75%, danger ≥90% |
| Connector card | `ui/ConnectorCard.tsx` | Icon, title, state badge, body, provider usage |
| Work block | `ChatThread.tsx`, `.work-block` | Collapsible run log: thinking, tools, delegation |

## Writing

Sentence case. Labels name the thing ("What it does"), buttons name the action ("Submit for review"). Errors say what happened and what to do. No internal jargon ("slice", "snapshot") outside metadata.
