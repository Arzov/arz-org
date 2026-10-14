# Social Acquisition Playbook

Research, evidence, funnel, and UTM governance for social work. Content pillars, calendars, drafts, and platform craft are owned by `.ai/skills/content-planning/`.

| Reference | Canonical file |
|---|---|
| Growth strategy, channel criteria, approval gates | `.ai/skills/growth/references/strategy.md` |
| Envelope, worker boundary, stop conditions, fan-in | `.ai/skills/core/references/delegation-contract.md` |
| Writing style (mandatory format contract) | `.ai/skills/core/references/writing-style.md` |
| Pillars, calendar, draft packet, platform craft | `.ai/skills/content-planning/references/planning.md` |
| Request-to-closure workflow | `.ai/skills/work-management/references/work-management.md` |

## Execution Boundary

Envelope completeness, stop conditions, worker non-delegation, and fan-in are owned by `.ai/skills/core/references/delegation-contract.md`. Social-specific deltas only:

- Planning, listening, and drafting authorize no publication, scheduling, paid activation, spend, outreach, or account mutation.
- Field 10 may authorize an exact action, account, content, audience, timing, destination, amount, and receipt requirement.
- Runtime and provider permission is authoritative. Before irreversible, credential-exposing, ambiguous, or wide-blast execution → warn and obtain exact human confirmation.
- Stop and report when evidence access would violate privacy or platform terms, or when a requested claim cannot be substantiated.

## Evidence Rules

Every material claim carries exactly one class, kept visibly separate:

| Class | Definition |
|---|---|
| Observation | Directly supported by a cited, dated public/read-only source or supplied dataset |
| Inference | Reasoning from named observations, with uncertainty and alternatives |
| Hypothesis | Testable explanation or expectation lacking outcome evidence |
| Proposal | Recommended segment, message, cadence, target, threshold, UTM, or next action awaiting decision |

- Never invent sources, quotations, audience attributes, baselines, engagement, conversions, costs, targets, approvals, publication, or test results. Use `unknown`, `not supplied`, `not measured`, or `not performed`.
- A proposed target is not observed performance; a draft, calendar entry, or UTM string is not evidence of publication.
- Prefer aggregate signals; minimize or redact personal data; never build a sensitive individual profile.
- Never present a target as a baseline, a projection as an outcome, or a correlation as causation.

## Social Listening Protocol

1. **Query map.** Translate the objective into potential-user need, problem language, current alternative, trigger, objection, category term, and named channel. Record inclusions, exclusions, locale, period.
2. **Bounded read-only evidence.** Supplied data or public sources allowed by the envelope. Record source ID, URL/reference, publisher when known, access date, covered range, collection method, sample size when knowable, access limitations.
3. **Observable signals.** Exact or paraphrased signal, channel/context, prevalence only when countable, sentiment with its classification rule, representative source IDs, contrary examples.
4. **Themes.** User language, need, desired outcome, workaround, trigger, objection, trust signal, channel behavior, funnel implication. Label each synthesis.
5. **Gaps.** Missing channels, inaccessible data, algorithmic and selection bias, bot/duplicate risk, locale and time-window limits, questions requiring validation.

- Do not infer market prevalence from a convenience sample.
- Do not reproduce protected content beyond the minimum needed for analysis; paraphrase by default and retain traceable references.

## Potential-User Segment Research

One segment card per bounded candidate:

| Field | Required content |
|---|---|
| Segment label | Behavior/need-based working label, never a claimed census category |
| Context and job | Situation, need, desired outcome, urgency |
| Current alternative | Existing behavior, workaround, competitor, or non-consumption |
| Trigger and objection | Entry signal, barrier, risk, trust need, switching friction |
| Channel behavior | Evidence-backed discovery context and format preference; unknowns stay explicit |
| Funnel barrier | Expected drop-off point and why |
| Evidence | Source IDs, covered period, sample/method, contrary evidence, limitations |
| Confidence | High/medium/low with rationale, plus hypotheses to validate next |

- Never claim a segment is large, reachable, qualified, or converting without matching evidence.
- Recommend exclusion when fit, safety, privacy, or evidence is inadequate.
- A broad demographic is not a validated segment.

## Competitive and Channel Scan

Channel selection criteria are owned by `growth` → *Channel and Experiment Decisions*. This scan supplies its evidence.

- Compare only observable behavior: channel, audience/message hypothesis, formats, evidenced cadence in a declared window, calls to action, destination, engagement quality indicators, proof patterns, gaps.
- Cite every observation.
- Never copy protected creative, infer private spend or conversion, or treat visible engagement as business success.
- Never state a universal "best time", guaranteed reach, or algorithm behavior as fact.

## Initial Funnel and Measurement

Metric field contract is owned by `growth` → *Metric Contract*. Default social path:

```
qualified reach/impression → meaningful engagement → destination visit → project-defined activation/conversion
```

- Adapt stages only when the CEO envelope defines the project outcome.
- Per stage: event name, qualifying and exclusion rules, source, accountable human owner, numerator/denominator, conversion formula, attribution window, timezone, expected data delay, privacy/consent constraint, baseline, proposed target, data limitation.
- Use `not supplied` rather than inventing analytics.
- Separate platform-reported counts from destination and product events; report counts beside rates and denominators.
- UTM attribution supports a journey hypothesis; it never proves causality or cross-device identity.

## UTM Proposal

Propose a UTM set; never create, shorten, publish, or test a live link.

```
utm_source   = canonical platform, such as the declared social channel
utm_medium   = declared traffic class, such as organic-social or proposed paid-social
utm_campaign = <scope-code>-<central-issue-number>-<objective>-<period>
utm_content  = <pillar-id>-<format>-<variant>
utm_term     = optional audience/message test token; omit when unused
```

- Registered scope code is `org`, `arz`, or `stg`.
- Lowercase deterministic values; ASCII letters, digits, hyphens. URL encoding is applied by the authorized operator building the URL.
- Never place personal or sensitive data in a UTM value.
- Maintain a register: UTM set ID, proposed destination, all parameter values, linked segment/pillar/draft/calendar row, owner, validation status, and `NOT LIVE` status.
- if a central Issue number or destination is absent → use a named placeholder and flag the blocker rather than guessing.

## Evidence Pack and Handoff

Report shape is owned by `.ai/skills/core/references/delegation-contract.md` → *Fan-In*. Social additions:

- **Source register** — stable source IDs, title/publisher, URL/reference, access date, covered period, method/sample, relevance, limitations.
- **Claim ledger** — every material observation, inference, hypothesis, and proposal mapped to source IDs, confidence, contrary evidence, caveats.
- **Approval register** — required review, supplied approver evidence, exact approved scope, expiry or conditions, remaining blocker. Never infer approval.
- **Execution state** — observed actions and receipts, or `NOT PERFORMED`.
- **Next step** — recommended next experiment, proposed stop/continue/iterate/scale decision, unresolved questions, risks, evidence needed next.

## Central Issue Linkage

Submit evidence under `.ai/skills/work-management/references/work-management.md`.
- Cite the supplied central work item on every artifact.
- Resolve `.ai/skills/work-management/references/work-management.md` → *Tracking Mode — Before Kickoff* first: explicit user opt-out → untracked deliverable, no Issue; otherwise no Issue with CEO task-start authority → route-first kickoff; no start authority → `proposed central Issue — not created` metadata.
- A worker never creates or mutates the Issue, its lifecycle, its hierarchy, the Project, PR linkage, or any GitHub state.
- Evidence submission never means human acceptance, closure, cancellation, reopening, publication, spend, outreach, or measurement.

## Completion Check

- Envelope honored; every requested date covered; no action exceeded field 10.
- Each segment, channel, pillar, draft, funnel event, metric, and UTM traceable to a source ID.
- Unknowns and limitations explicit; observed and proposed values separated; approval never inferred.
- Execution state truthfully lists performed actions or `NOT PERFORMED`; every external mutation has an observed receipt.
- Exact modified paths and validation evidence reported.
