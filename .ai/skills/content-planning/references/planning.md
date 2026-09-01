# Content Planning — Context, Pillars, Calendar

Craft reference: `craft.md`. Adapted from `coreyhaines31/marketingskills` (MIT), rewritten to the Arzov format contract.

| Reference | Canonical file |
|---|---|
| Format contract | `.ai/skills/core/references/writing-style.md` |
| Strategy, channels, metrics, approval gates | `.ai/skills/growth/references/strategy.md` |
| Listening, segments, funnel, UTM, evidence | `.ai/skills/social-acquisition/references/playbook.md` |
| Project README bootstrap | `.ai/skills/project-context/SKILL.md` |

## Marketing Context

One durable document per brand scope. Every content task reads it before questioning the human, and asks only for what it does not cover.

```
company (ARZ) → .ai/growth/marketing-context.md
project        → projects/{project}/.ai/growth/marketing-context.md
```

| Section | Content |
|---|---|
| Product | What it does, who it is for, current stage |
| Segments | Bounded potential-user segments; source: `social-acquisition` → *Potential-User Segment Research* |
| Positioning | Value proposition and message hypothesis per segment, plus the proof each claim requires |
| Voice | Tone, banned topics, terminology, localization policy |
| Proof | Approved claims, figures, testimonials, and destinations available for use |
| Constraints | Legal, brand, privacy, accessibility, and capacity limits |
| Accounts | The account registry below |

### Account Registry

One row per channel the scope operates. Without it no audit, calendar row, or UTM can name a real destination.

| Field | Required content |
|---|---|
| Platform and handle | Platform plus exact handle; `not created` when the account does not exist yet |
| URL | Public profile URL, or `not supplied` |
| Owner | Named human who holds the credentials and performs publication |
| Status | `active`, `dormant`, `not created`, or `retired` |
| Metrics source | Where its numbers come from: platform analytics export, API, or `public surface only` |

- Agents never request, store, or print credentials; the registry records who holds them, never the secret.
- An audit reads only the public surface unless the owner supplies an export or authorized API access. Separate `observed publicly` from `supplied by owner` in every finding.
- if a channel has no row → it cannot be planned against; add the row or record the channel as out of scope.

- if the document is absent → propose drafting it from repository READMEs and public assets, mark every field the repo cannot evidence as `not supplied`, and return it for human correction before content work proceeds.
- Never invent a segment, claim, figure, testimonial, or destination to fill a section.
- Record the document version and a dated changelog entry on every substantive change.

## Content Pillars

Three to five pillars per scope. A pillar is a message system, not a topic list.

| Field | Requirement |
|---|---|
| Pillar ID / name | Stable identifier and concise theme |
| Segment / problem | Bounded segment and evidenced need |
| Promise | Draft value proposition; label a hypothesis when unvalidated |
| Proof | Source-backed support, or `evidence required` |
| Funnel role | Awareness, consideration, activation/conversion, or retention, with rationale |
| Share of mix | Proposed percentage of published items |
| Formats / channels | Proposed format and channel fit |
| CTA / destination | One proposed action and destination; never claim it is live |
| Guardrails | Brand, legal, privacy, safety, localization, fatigue constraints |
| Learning question | What the pillar tests, and its metric |

Reference mix for an early-stage founder-led scope — a starting proposal, not a validated ratio:

| Pillar | Share | Typical topics |
|---|---|---|
| Industry insight | 30% | Trends, data, predictions |
| Behind the scenes | 25% | Building the company, lessons |
| Educational | 25% | How-tos, frameworks, tips |
| Personal | 15% | Stories, values, positions |
| Promotional | 5% | Product updates, offers |

- Promotional share above 5% requires a stated reason and a fatigue guardrail.
- if a pillar cannot name its segment, proof, and learning question → it is a topic, not a pillar; merge or drop it.

## Editorial Calendar

One calendar holds all rows for the scope. Cover every date in the requested period, including intentional no-post, listening, review, and decision days; a no-post day still states its rationale and expected evidence. Never silently omit a date.

| Field | Required content |
|---|---|
| Date / day / timezone | Calendar date, weekday, proposed time, timezone; time is a hypothesis unless evidenced |
| Channel / account | Proposed channel and account owner; never access or change the account |
| Segment / pillar | Segment ID, pillar ID, supporting source IDs |
| Objective / funnel stage | Learning or business objective and defined stage |
| Format / draft / asset | Format, draft ID, asset reference, and production brief ID when capture or editing is required |
| CTA / destination | Proposed action and destination status |
| Frequency / test | Cadence position, main test variable, comparison, fatigue guardrail |
| Metric | Primary metric plus diagnostic and guardrail metrics with definitions |
| Dependencies / owner | Required source, asset, review, human approver, authorized operator |
| Status | `DRAFT — NOT APPROVED/NOT PUBLISHED`, approval evidence if supplied, blocker |

Weekly shape — a starting proposal to adapt per scope, never a validated schedule:

| Day | LinkedIn | Twitter/X | Instagram |
|---|---|---|---|
| Mon | Industry insight | Thread | Carousel |
| Tue | Behind the scenes | Reply block | Story |
| Wed | Educational | Tips post | Reel |
| Thu | Story post | Thread | Educational |
| Fri | Position piece | Reply block | Story |

## Draft Packet

Per variant, in English unless the envelope supplies an approved locale:

- Draft ID · channel/format · segment · pillar · hook · body or script · CTA · proposed destination.
- Asset brief plus accessibility text; character and format check against `craft.md` → *Platform Limits*.
- Claim-to-source map; localization, legal, privacy, and brand review needs; test variable; status.

- Use named placeholders for missing approved claims, destinations, assets, handles, prices, testimonials, or dates.
- Never manufacture urgency, endorsements, or social proof.
- A supplied human approval may be recorded as `APPROVED FOR AUTHORIZED OPERATOR`; a planning package still neither schedules nor publishes it.

## Production Brief

One brief per calendar row needing capture or editing. The named human owner performs the work; agents plan it and never record, edit, upload, or claim an asset exists.

| Field | Required content |
|---|---|
| Brief ID | Stable identifier; matches the calendar row's draft ID |
| Capture | Exact shots or takes, setting, framing, props, on-screen text, spoken beats |
| Source material | Existing footage, screenshots, or assets to reuse; `to capture` when none exists |
| Edit | Cuts, subtitle pass, overlays, sound, aspect ratio, export format |
| Effort | Capture and edit estimates in minutes, stated separately and labelled a proposal |
| Owner | Named human performing capture and edit |
| Blocker | Missing asset, approval, location, or permission preventing production |

- Group capture across items into the fewest sessions: one setting and one wardrobe produce several videos.
- Sequence every brief so capture precedes its edit, and the edit precedes its calendar date with slack.
- if a row's asset cannot be produced before its date → move the date or swap in a reusable item; never leave a calendar row with an unproducible asset.

## Requested Plan Shapes

| Request | Deliverable |
|---|---|
| Weekly plan | Calendar rows for all seven dates · one draft packet per posting row · one production brief per row needing capture or editing · one batching session proposal |
| Monthly plan | Pillar mix for the month · calendar rows for every date · full draft packets for week one and outlines for the rest · production briefs grouped into weekly capture sessions · marked review and decision days |

- Both shapes state the human owner's total proposed capture and edit effort, so capacity is a visible input rather than a discovered surprise.

## Repurposing

One pillar piece yields many items. Extract self-contained atoms; each published item must work without its source.

| Atom | Signal to look for | Fits |
|---|---|---|
| Quotable moment | Bold claim or memorable line, 15–60 sec | Twitter/X, LinkedIn, TikTok |
| Story arc | Setup, conflict, resolution, 60–90 sec | Reels, TikTok, Shorts |
| Tactical tip | One how-to or framework, 30–60 sec | LinkedIn, Shorts |
| Contrarian take | Opinion that invites disagreement | Twitter/X, LinkedIn |
| Data callout | Surprising number or finding | LinkedIn carousel, Twitter/X |
| Behind the scenes | Unpolished, authentic moment | Stories, TikTok |

1. Produce the pillar piece (article, video, podcast, webinar, newsletter).
2. Extract five to ten atoms with timestamps or quotes.
3. Adapt each atom to one channel's format, length, and tone.
4. Write a standalone caption per item.
5. Spread across one to two weeks; never publish the full set at once.
6. Re-evaluate evergreen items for reuse after three to six months.

## Cadence and Batching

- Batch in one weekly session: review pillars · draft the week's items · brief assets · queue · reserve capacity for real-time response.
- Hold one to two weeks of queued items; review the queue weekly for relevance; leave deliberate gaps for reactive posts.
- Schedule core, evergreen, and long-form items. Keep reactive commentary, news response, and replies for live handling by the human owner.
- if evidence cannot support a cadence → propose the smallest reversible test and label every threshold a proposal.

## Engagement Boundary

| Action | Authority |
|---|---|
| Draft replies, comments, and DM copy | Content package; output is a draft |
| Publish or schedule any item | Human approval gate (`growth` → *Human Approval and Execution Gates*) |
| Comment or react on a third-party account | Human approval gate; direct user contact |
| Send a DM or any individual/mass outreach | Human approval gate; direct user contact |
| Follow, unfollow, or connect | Human approval gate; account mutation |

- Agents draft engagement; a human or an authorized operator performs it.
- Never present a drafted routine as an executed one; unperformed actions report `NOT PERFORMED`.
