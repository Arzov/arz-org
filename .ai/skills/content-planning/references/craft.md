# Content Craft — Platforms, Hooks, Templates, Scripts

Planning reference: `planning.md`. Adapted from `coreyhaines31/marketingskills` (MIT), rewritten to the Arzov format contract.

Every figure below is a starting proposal from the source library, not an Arzov-observed result. Platform limits and algorithm behavior change without notice — re-verify against the platform's own documentation before a claim depends on one.

## Platform Fit

| Platform | Best for | Proposed cadence | Primary format |
|---|---|---|---|
| LinkedIn | B2B, thought leadership | 3–5x/week | Carousels, story posts |
| Twitter/X | Tech, real-time, community | 3–10x/day | Threads, short takes |
| Instagram | Visual brands, lifestyle | 1–2 posts + Stories daily | Reels, carousels |
| TikTok | Awareness, younger audiences | 1–4x/day | Short-form video |
| Facebook | Communities, local business | 1–2x/day | Groups, native video |

| Platform | Works | Fails |
|---|---|---|
| LinkedIn | Personal story with a business lesson · contrarian take · original data · document posts | External link in the body · corporate voice · generic motivation |
| Twitter/X | Threads that teach · quote-post with added insight · replies | Pure self-promotion · thread with a weak first post |
| Instagram | Reels · value carousels · interactive Stories | Low-quality visuals · text-heavy images · promotional-only feed |
| TikTok | Native, unpolished · trending sound · education inside entertainment | Over-produced cuts · hard selling · repurposed horizontal video |
| Facebook | Groups · native and live video · discussion prompts | External links · cross-posts without adaptation |

## Platform Limits

| Platform | Max chars | Visible before fold | Hashtags: max · recommended |
|---|---|---|---|
| Instagram | 2,200 | ~125 | 5 · 3–5 |
| Facebook | 63,206 | 40–80 ideal | no official limit · 1–2 |
| TikTok | 4,000 | ~150 | 5 · 3–5 |
| LinkedIn | 3,000 | ~210 | no official limit · 3–5 |
| Twitter/X | 280 standard · 25,000 Premium+ | full post at 280 | no official limit · 1–2 |
| YouTube | 100 title · 5,000 description | ~100 | 15 · 3–5 |
| Pinterest | 100 title · 500 description | ~50 desktop | 20 · 2–5 |
| Threads | 500 · 10,500 with text attachment | first 1–2 lines | 1 · 1 |

- Hashtags count against the character limit on every platform.
- Front-load the message before the fold.
- YouTube ignores **all** hashtags when the description exceeds 15; the first 3 render above the title.
- LinkedIn hashtags perform better at the end than inline; Pinterest has deprioritized them in favor of keywords in natural sentences.

## Hooks

The first line decides whether the rest is read. Patterns are literals — adapt the bracketed slots, keep the shape.

| Family | Best for | Patterns |
|---|---|---|
| Curiosity | Engagement | `I was wrong about [common belief].` · `The real reason [outcome] happens isn't what you think.` · `Nobody talks about [insider knowledge].` |
| Story | Watch time | `Last week, [unexpected thing] happened.` · `I almost [big mistake].` · `3 years ago, I [past state]. Today, [current state].` |
| Value | Saves | `How to [desirable outcome] (without [common pain]):` · `[Number] [things] that [outcome]:` · `Stop [common mistake]. Do this instead:` |
| Contrarian | Comments | `Unpopular opinion: [bold statement]` · `[Common advice] is wrong. Here's why:` · `Everyone says [X]. The truth is [Y].` |
| Social proof | Credibility | `We [achieved result] in [timeframe]. Here's the full story:` · `[Number] people asked me about [topic]. Here's my answer:` |

- A social-proof hook requires an approved, sourced claim; without one it is unusable, never a placeholder to fill later.

## Post Templates

LinkedIn — story:

```
[Hook: unexpected outcome or lesson]
[Set the scene: when/where]
[The challenge]
[What you tried / what happened]
[The turning point]
[The result]
[The lesson for readers]
[Question to prompt engagement]
```

LinkedIn — contrarian:

```
[Unpopular opinion stated boldly]
Here's why:
[Reason 1]
[Reason 2]
[Reason 3]
[What you recommend instead]
[Invite discussion]
```

LinkedIn — how-to:

```
How to [achieve outcome] in [timeframe]:
Step 1: [Action]
  ↳ [Why this matters]
Step 2: [Action]
  ↳ [Key detail]
Step 3: [Action]
  ↳ [Common mistake to avoid]
[Result you can expect]
[CTA or question]
```

Twitter/X — tutorial thread:

```
Post 1: [Hook + promise of value]
Posts 2-7: [One step each, with detail]
Final post: [Summary + CTA]
```

Twitter/X — breakdown thread:

```
Post 1: [Subject] just [did thing]. Here's why it works:
Posts 2-6: [Analysis points]
Post 7: [Key takeaway + CTA]
```

## Carousel Frameworks

Instagram carousels and LinkedIn document posts. Pick the framework before writing slides — each is a different reason to keep swiping.

| Framework | Use when content is | Arc |
|---|---|---|
| Value-Stack | A list of resources, tools, or tips | Exact count + exact deliverable on the cover · one item per slide · action close |
| Problem-Proof | A personal result with a system behind it | Result claim · reframe the problem · named mechanism · the literal detail · the receipt |
| Hack List | Several named techniques on one theme | Contrarian stat · why the common approach fails · one named hack per slide · synthesis |
| Rant Callout | A strong position on a common practice | Provocative claim · escalating specifics · fairness pivot · signed close |
| Demo Walkthrough | A product or workflow you can show | Finished result · the pain · step overview · one screenshot per step · result + positioning |

- **Slide 1 is the thumbnail.** It competes in the feed alone; write and design it as a standalone scroll-stopper.
- **One visual template per carousel.** Same layout, type scale, palette on every interior slide.
- Value-Stack: an exact count is a checkable promise — a tight 8 beats a padded 14; never pad to reach a bigger number.
- Problem-Proof: the middle slides must name real tools and steps, or the proof slide reads as luck.
- Hack List: name every technique; two hacks that collapse into one idea get merged.
- Rant Callout: the fairness pivot is mandatory — without it the post reads as bitterness and invites pile-ons.
- Demo Walkthrough: show the step overview before the detail; crop every screenshot to the action.

## Short-Form Video

TikTok, Reels, Shorts. Vertical `9:16` only.

| Platform | Proposed length | Character |
|---|---|---|
| TikTok | 15–60 sec | Trending sound, raw feel |
| Reels | 15–30 sec | Polished, rewards saves and shares |
| Shorts | 30–60 sec | YouTube search applies; titles are searchable |

Three hooks fire simultaneously inside the first second:

```
[VISUAL HOOK] + [VERBAL HOOK] + [TEXT OVERLAY]
```

Structures:

```
Problem-Solution (15-30 sec)
  [0-3s]   Hook: state the problem
  [3-10s]  Agitate: why it matters
  [10-25s] Solution: the method or tip
  [25-30s] CTA

List (30-60 sec)
  [0-3s]   Hook: "[N] [things] that [outcome]"
  [3-50s]  Items, one every 5-8 sec
  [50-60s] CTA

Tutorial (30-60 sec)
  [0-3s]   Hook: show the end result first
  [3-8s]   Overview
  [8-50s]  Steps, quick and clear
  [50-60s] Result + CTA
```

Script packet per video:

```
Platform: TikTok | Reels | Shorts
Length:   [seconds]
Format:   [talking head | slideshow | demo | screen recording]

Hook (0-3 sec)
  Visual:       [what the viewer sees]
  Audio:        [what they hear]
  Text overlay: [on-screen text]

Body ([start]-[end] sec)
  [timestamp] - [beat]

CTA (final 3-5 sec)
  Verbal: [what you say]
  Text:   [on-screen text]
```

Captions and subtitles — most short-form video is watched without sound:

- Max 2 lines on screen · 3–5 words per line · timing matched to speech.
- Bold sans-serif with a black outline; key words highlighted in a second colour.

| Failure | Correction |
|---|---|
| Slow hook | State the point first; delete the build-up |
| No text overlay | Add subtitles; assume sound is off |
| Poor audio | Re-record; bad audio ends retention faster than bad video |
| Over-length | Cut to the shortest version that still lands |
| No CTA | Name one action |
