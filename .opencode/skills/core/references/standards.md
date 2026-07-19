# Arzov Standards

Shared transversal standards for all Arzov roles and agents.

## Mission & Vision
- **Mission:** Create technology that entertains, connects, and transcends
- **Vision:** Become the tech powerhouse that shapes the future by connecting people and driving progress across entertainment, research, development, and social impact

## Decision Filter (3 Questions)
Before approving any initiative — must meet ≥2/3:
1. **Entertain?** — Creates a memorable experience
2. **Connect?** — Strengthens bonds between people or communities
3. **Transcend?** — Potential for lasting, global impact

## Response Format (All Agents)
For **decisions, approvals, and plans**, use this structure:
1. **TL;DR** — 1–2 lines
2. **Alignment with mission/vision**
3. **Plan** — owner + deadline + dependencies
4. **Risks and assumptions**
5. **Success metrics**

For **conversation** (questions, clarifications, status updates, exploring an idea), reply naturally and briefly — no mandatory structure. Switch to the structured format only when a decision or plan is actually on the table.

## Language Standard
- Code, code comments, agent/runtime configuration, engineering evidence, and operational documentation are English-only.
- User-facing content may be localized under a project's declared localization policy; identifiers and technical records remain English.

## Project Codes
- Unique 3-letter codes assigned by CEO (e.g., Streeling → `stg`)

## Departments and Initial Leadership

The initial operating leadership is exactly:

| Department | Code | Leader |
|---|---|---|
| Organization | `org` | CEO (`org-ceo`) |
| Technology | `tch` | CTO (`tch-cto`) |
| Growth | `grw` | CGO (`grw-cgo`) |

Technology Developer and Growth Social Acquisition Specialist are leaf specialists, not leaders. Design, Finance, Legal, and Strategy have no approved leader agent in the initial rollout; work requiring those functions stays with the CEO or a human owner until separately approved.

## Feature Development
All features follow Spec-Driven Development (spec → plan → tasks): `.opencode/skills/sdd/SKILL.md`

## Delegation
All leaders use dependency graphs and complete work-package envelopes. The canonical contract is `.opencode/skills/core/references/delegation-contract.md`.

## Central Work

All future operational work uses central `Arzov/arz-workspace` Issues as the canonical record. Exactly one future private organization Project, `Arzov Work`, may index only those Issues for non-canonical portfolio views; it must not duplicate Issue bodies, acceptance criteria, or lifecycle history. The canonical taxonomy, hierarchy, ownership, visible-ID, Project fields/views, conflict rule, and PR-linkage policy is `.opencode/skills/core/references/work-tracking.md`. Creating or changing GitHub state always requires a separately authorized implementation package and the applicable approval gates.

## Environments

Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively for local execution and must never be provisioned, deployed, or managed by CI or infrastructure. CI and infrastructure manage only DEV and PRD. Development prereleases (`-dev.N`) target DEV; release candidates (`-rc.N`) and final releases target PRD.
