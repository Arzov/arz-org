# Plan — Controlled GitHub Label Bootstrap

Status: approved · Owner: CTO

Central child: `proposed—not created`

## Approach

Add a least-privilege CTO-only bootstrap surface: one fixed receipt command and 25 exact `gh label create` permission entries derived from `.github/issue-taxonomy.json`. Extend `github-operations` with the matching one-label procedure while preserving default denial and all existing gates.

## Affected Repo

| Repo | Branch | Changes |
|---|---|---|
| `Arzov/arz-org` | No branch operation authorized | Update `.opencode/agents/tch-cto.md` and `.opencode/skills/github-operations/SKILL.md` only |

## Dependencies

- Approved `.opencode/specs/org-github-label-bootstrap/spec.md`.
- Current user authorization for this bounded local policy change.
- `.github/issue-taxonomy.json` remains the frozen source for all 25 tuples.

## Risks

- Permission patterns may accidentally admit near-miss commands → retain broad `gh *` denial and allow only complete exact shapes.
- Policy text may imply immediate mutation authority → require restart, accepted repository-identity migration evidence, per-command authorization/preview/confirmation/runtime `ask`/receipt, and perform no external operation now.
- Tuple drift may create incorrect labels → compare all 25 entries programmatically against the local taxonomy during V1 fan-in.

## Validation

V1 targeted static only: inspect frontmatter/Markdown, count and compare 25 exact tuples, and verify representative near-misses remain denied. Skip full suites, coverage, actionlint, Git, GitHub, and all external commands.
