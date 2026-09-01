# Streeling — Marketing Context

Shared positioning context read by `content-planning` and `social-acquisition` before any content task. Contract: `.ai/skills/content-planning/references/planning.md` → *Marketing Context*.

**Document version:** 0.1 — agent draft, awaiting human correction.
**Status:** every field is either sourced from a cited repository file or marked `not supplied`. Nothing here is invented. No field has been validated against a user, a customer, or a metric.

| Source ID | File | Access date |
|---|---|---|
| S1 | `projects/streeling/README.md` | 2026-08-31 |
| S2 | `.ai/skills/core/references/standards.md` | 2026-08-31 |

## Product

Sourced from S1.

- Football social network for organizing matches, managing teams, and connecting players in their local community.
- Mobile app, Kotlin Multiplatform, Android and iOS (`stg-app`); Ktor REST backend (`stg-api`).
- **Chat-first**: once a match or team exists, the chat is the home surface. Structured information sits behind the header and is opened by tapping it.
- Four screens: **Play** (entry to both modes), **Teams** (list, create, team chat, invite), **Matches** (active matches, edit when/where, enable player slots), **Requests** (incoming match requests, transfer offers).

| Play mode | Behaviour |
|---|---|
| Individual | Join-only. The user fills an open slot in a nearby match (*parchar*). A solo user never creates a match. |
| Desafío | The user takes their own team and challenges a nearby rival team. **The only way a match is created** — the match chat appears when the rival accepts. |

- Only members of the two teams in dispute edit when/where a match is played; players who joined through a slot (*parches*) cannot edit.

**Mission fit** (S2 decision filter): Entertain ✅ · Connect ✅ · Transcend `not assessed`. Two of three — clears the filter.

## Segments

`not supplied` — no potential-user research has been performed. No segment may be treated as validated until `social-acquisition` → *Potential-User Segment Research* produces evidenced segment cards.

Open hypotheses to test, derived from S1, none validated:

| Hypothesis | Basis |
|---|---|
| Solo players who want a game but have no team reach the product through Individual mode | S1 names join-only as a distinct mode with its own entry point |
| Team captains and organisers are the users who create matches | S1: Desafío is the only creation path, and only team members edit match details |
| The market is Spanish-speaking | *parchar*, *parches*, *Desafío* appear as untranslated product vocabulary in S1 — an inference from terminology, not a declared market |

## Positioning

`not supplied` — no positioning statement, value proposition, or message hypothesis exists in the repository. Required before any promotional or conversion-oriented content is drafted.

Product differentiators observable in S1, offered as raw material for positioning, not as approved claims:

- Coordination happens in the chat rather than in forms; structured data is one tap behind the header.
- Matches are created by team-versus-team challenge, not by open pickup listings.
- Open slots let an existing match absorb solo players, so a short-handed match still gets played.

## Voice

`not supplied` — no tone, banned topics, terminology guide, or style rules are recorded anywhere in the repository.

- Localization policy: `not supplied`. S2 permits localized user-facing content only under a project's declared policy; Streeling has not declared one. Until it does, content locale is a human decision per item.
- Product vocabulary observed in S1 and worth preserving verbatim if the market is confirmed Spanish-speaking: `parchar`, `parches`, `Desafío`.

## Proof

`not supplied` — the repository contains no user count, download figure, retention number, testimonial, press mention, award, or endorsement.

- No claim about traction, popularity, or results may appear in any draft until an approved, sourced figure exists here.
- Product capability statements are safe to make from S1; performance and adoption statements are not.

## Constraints

| Constraint | State |
|---|---|
| Launch stage | `not supplied` — repositories and DEV/PRD environments exist (S1), which evidences engineering readiness, not public availability |
| App store presence | `not supplied` — no App Store or Google Play listing URL recorded; ASO work is blocked until supplied |
| Legal and privacy review | `not supplied` |
| Brand assets | `not supplied` — no logo, palette, typography, or template location recorded |
| Accessibility | `not supplied` |
| Human capacity for capture and editing | `not supplied` — required input for any weekly or monthly plan |

## Accounts

No social account is declared anywhere in the repository. Every row is a placeholder awaiting the human owner.

| Platform | Handle | Owner | Status | Metrics source |
|---|---|---|---|---|
| `not supplied` | `not created` | `not supplied` | `not created` | `not supplied` |

- Until at least one row is real, no calendar row can name a channel, no UTM can name a destination, and no account audit is possible.

## Blockers Before Content Work

| # | Missing input | Unblocked by |
|---|---|---|
| 1 | Account registry — which channels exist or will be opened | Human owner |
| 2 | Launch stage and app store URLs | Human owner |
| 3 | Confirmed market and locale | Human owner, or `social-acquisition` listening package |
| 4 | Voice and banned topics | Human owner |
| 5 | Weekly capture and editing capacity | Human owner |
| 6 | Approved proof claims, if any promotional content is wanted | Human owner |

- Items 1, 3 and 5 block a first weekly plan. Items 2, 4 and 6 block publication but not planning.

## Changelog

| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-08-31 | Agent draft from S1 and S2. Every unevidenced field marked `not supplied`. No human validation yet. |
