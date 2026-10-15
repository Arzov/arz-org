# Specification — Avatar/Team Logo Taps Open Profile

Slug: `stg-223-avatar-tap-profile`
Central work: `Arzov/arz-org#223`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | approved |

## 1. Intent — WHAT/WHY

### Problem
Tapping a user avatar or team logo has inconsistent behavior across the app: some already open the read-only visitor profile, some are dead taps, some do something else entirely (edit avatar, remove a substitute). This makes navigation unpredictable and hides a useful feature (viewing who you're looking at) behind screen-by-screen luck.

### Decision Filter
Entertain: yes (small friction removed everywhere) · Connect: yes (players can look up anyone/any team consistently) · Transcend: no (consistency fix, not a differentiator)

### Requirements
- R1: Every user avatar defaults to opening that user's `VisitorProfileScreen` (`VisitorProfileDestination.VisitorUser`) in view mode.
- R2: Every team logo defaults to opening that team's `VisitorProfileScreen` (`VisitorProfileDestination.VisitorTeam`) in view mode.
- R3: When a logo/avatar sits inside a larger clickable card/row (e.g. a match card, a list row), the logo/avatar's own tap target wins for opening the profile; the surrounding card/row keeps its own separate action.
- R4: Named exceptions keep their current, different behavior instead of opening a profile:
  - Kickoff team selection (`KickoffScreen`, team-to-challenge picker) — selects the team, does not open its profile.
  - Match chat header team logos (`MatchChatScreen`) — no action (already the current behavior; explicitly not wired to open a profile).
  - Match Info substitute slot avatar when the slot is removable (`SubstituteAvatarSlot`'s `onRemove` usage) — removes the substitute; this coexists with a plain, non-removable substitute-info display elsewhere opening the profile instead (see R5).
  - Any avatar/logo already used to edit the viewer's own content (own avatar edit in `UserProfileContent`, own team logo edit in `TeamProfileContent`) — keeps editing, since it's the owner's own profile screen, not a "look at someone else" tap.
- R5: `MatchDetailScreen`'s substitute-options bottom sheet avatar (currently a no-op `onClick = {}`) becomes a real profile-opening tap — it was never a genuine exception, just unwired.
- R6: Post-match feedback (`MatchResultPromptBottomSheet`) avatars/logos are excluded from this default (kept as static, non-tappable identity rows) — navigating away mid-feedback risks losing the in-progress rating/comment draft. This is an assumption-based call (no data signal on how often this would actually happen); flagged for human review after delivery rather than blocking kickoff on it.
- R7: `TeamChatScreen`'s header team logo keeps its current behavior (already opens `TeamProfileScreen`) — confirmed with the human this is not an exception despite the original phrasing, since it already matches the new default.

Resolved with the human: reuse the existing `VisitorProfileScreen` as the destination (R1/R2); `TeamChatScreen`'s header logo is not an exception and keeps navigating (R7); the Match Info substitute "remove" avatar stays an exception (R4); a logo/avatar inside a bigger clickable card wins over the card's own click (R3).

### Done When
- [ ] AC1: Given any user avatar not listed as an exception, when tapped, then it opens that user's visitor profile.
- [ ] AC2: Given any team logo not listed as an exception, when tapped, then it opens that team's visitor profile.
- [ ] AC3: Given the Kickoff team selector, when a team logo is tapped, then the team is selected and no profile opens.
- [ ] AC4: Given `MatchChatScreen`'s header, when a team logo is tapped, then nothing happens (unchanged).
- [ ] AC5: Given a removable substitute slot in Match Info, when its avatar is tapped, then the substitute is removed and no profile opens; given a non-removable substitute display (the options bottom sheet), when its avatar is tapped, then the user's profile opens.
- [ ] AC6: Given a match card/row whose logo also opens a profile, when the logo specifically is tapped, then the profile opens instead of the card/row's own action; tapping elsewhere on the card/row still triggers that action.
- [ ] AC7: Given the human reviews the shipped behavior, when feedback-form avatars (R6) or any other judgment call turns out wrong, then it is reported back for a follow-up adjustment (not silently reverted by the implementer).

### Not Included
- Building a new profile screen or changing `VisitorProfileScreen`'s own content/layout.
- Any change to what a profile shows once opened.
- Automated UI/navigation tests — this codebase has no Compose UI test harness (established precedent from STG-218); evidence is static code review plus human manual verification in the running app.
- Deployment, release promotion, publication, spend, or outreach.

## 2. Delivery Plan — HOW

### Approach
Single repo (`stg-app`), single work package: wire each audited call site's `onClick`/`Modifier.clickable` to navigate to `VisitorProfileDestination.VisitorUser(userId)` or `.VisitorTeam(teamId)` through whatever navigation callback chain each screen already uses to reach `MainNavState`/`MainScreen`'s existing visitor-profile navigation (already used by `RequestsScreen`, `SearchUserScreen`, `TeamOpinionsPresentation`). For a site with no existing callback parameter reaching that navigation, thread one through from the nearest ancestor that already has it, following the same pattern as the existing correct call sites — do not invent a second navigation mechanism.

Audited call sites and their target behavior:

| File | Element | Current state | Target |
|---|---|---|---|
| `RequestsScreen.kt` (~748, 854, 872) | team logo / user avatar | Already opens profile | No change |
| `SearchUserScreen.kt` (~366) | user avatar | Already opens profile | No change |
| `TeamOpinionsPresentation.kt` (~206) | user avatar | Already opens profile | No change |
| `TeamProfileContent.kt` (~238) | member user avatar | Already opens profile (`onOpen`) | No change |
| `TeamChatScreen.kt` (~553) | header team logo | Already opens team profile | No change (R7) |
| `PlayerOpinionsSection.kt` (~159) | opinion author avatar | No action | Wire to open user profile |
| `StgChatBubble.kt` (~122) | message author avatar | No action | Wire to open user profile |
| `StgChatReactionDetailModal.kt` (~112) | reactor avatar | No action | Wire to open user profile |
| `TeamsScreen.kt` (~177) | team logo (list item leading) | Row opens chat; logo has no own click | Logo opens team profile, overriding row (R3) |
| `StgMatchCard.kt` (~587, ~619) | team logo in match card | Card opens match detail; logo has no own click | Logo opens team profile, overriding card (R3) |
| `StgMatchVersus.kt` (~161) | team logo | `onClick` param already exists | Confirmed dead code — no live callers anywhere in `commonMain` (`HistoryScreen.kt` even comments its former usage as removed); nothing to wire |
| `SubstituteBottomSheet.kt` (~198) | team logo | No action | Wired with an `onOpenTeam` param defaulting to a no-op — confirmed this composable also has no live callers yet; ready for whoever adds the first caller to pass `openVisitorTeam` |
| `MatchDetailScreen.kt` (~1401, substitute-options sheet) | user avatar | No-op `onClick = {}` | Wire to open user profile (R5) |
| `MatchDetailScreen.kt` (~1601, participant card) | user avatar | No action (built in STG-218) | Wire to open user profile |
| `MatchDetailScreen.kt` (~1685, removable substitute slot) | user avatar | `onRemove` | Exception — keep as-is (R4) |
| `KickoffScreen.kt` (~339, team-to-challenge selector) | team logo | Selects the team (click lives on the surrounding `Column`, not the logo) | Exception — keep as-is (R4); corrected from the original table, which had this row and the next one swapped |
| `KickoffScreen.kt` (~461, rival-team search results) | team logo | Already opens team profile via `onTeamClick` → `openVisitorTeam` | Already correct, no change needed |
| `MatchChatScreen.kt` (~839, ~856) | header team logos | No action | Exception — keep as-is (R4) |
| `MatchResultPromptBottomSheet.kt` (~847, ~991, ~1155) | feedback target logo/avatar | No action | Exception — keep as-is (R6) |
| `UserProfileContent.kt` (~87) | own avatar | Edit-gated | No change (owner's own screen) |
| `TeamProfileContent.kt` (~177) | own team logo | Edit-gated | No change (owner's own screen) |

### Artifacts and External Actions
| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Avatar/logo tap wiring | `Arzov/stg-app` | `feat/stg-223-avatar-tap-profile` → `dev` |
| Central coordination/spec | `Arzov/arz-org` | `stg/223-avatar-tap-profile` → `main` |

### Dependencies and Risks
| Dependency/risk | Mitigation or evidence |
|---|---|
| R6 (feedback-form exclusion) is an assumption, not a confirmed human decision | Flagged explicitly in the Issue/PR for human review after delivery; easy follow-up if wrong |
| Nested-clickable override (R3) needs Compose's inner-consumes-first click behavior to actually work per site | Verify per site that the logo's own `Modifier.clickable`/`onClick` sits on the logo composable itself, not swallowed by an outer `clickable` with no `mergeDescendants`/pass-through issue |
| No Compose UI test harness | Evidence is code review + human manual pass per screen touched |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1-AC6 | Static code review of each wired call site against the table above | `stg-app` diff | V1 |
| E2 | AC1-AC6 | Human manual pass in the running app across the touched screens | Human report | V1/V2 |
| E3 | AC7 | Human review after delivery; any correction handled as a follow-up | Issue #223 / new comment | V1 |

### Technology Tests
Executable applicability: no — this is declarative navigation wiring in Compose UI with no existing test harness for click/navigation behavior in this codebase (STG-218 precedent). Evidence is code review plus human manual verification per touched screen.

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | org-worker | none | All rows in the Delivery Plan table above, in `stg-app`, on `feat/stg-223-avatar-tap-profile` in the worktree at `.ai/.worktrees/STG-223-avatar-tap-profile/stg-app` | Static/manual evidence only; PR `Arzov/stg-app#42` |
