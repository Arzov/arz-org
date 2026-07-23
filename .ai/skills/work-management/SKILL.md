---
name: work-management
description: "Work planning and human-gated lifecycle policy. Use when a request asks to plan, create, schedule, review, close, cancel, or reopen work; this skill provides policy and routing and never implies GitHub mutation authority."
---
# Work Management

Use `.ai/skills/work-management/references/work-management.md` as the single canonical request-to-closure workflow for code and non-code work.

This skill applies to work intake, planning, scheduling and `Target Date`, lifecycle review, evidence, closure, cancellation, and reopening. It also applies when deciding whether work needs an initiative, executable child Issue, repository, branch, SDD artifacts, or Growth execution gate.

This skill is policy and routing, not authorization by itself: the user's approval of a plan, work start, or closure decision is what authorizes the implied GitHub operations, which the CTO executes following `github-operations`. Publication, deployment, spend, and outreach remain separately authorized.

Adjacent procedures remain authoritative for their own concerns:

- Central identity, taxonomy, and portfolio fields: `.ai/skills/core/references/work-tracking.md`
- Complete delegation envelopes: `.ai/skills/core/references/delegation-contract.md`
- Feature artifacts: `.ai/skills/sdd/SKILL.md`
- Technology branches and PRs: `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`
- Executable quality evidence: `.ai/skills/tch-quality/SKILL.md`
