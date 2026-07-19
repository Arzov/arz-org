---
name: work-management
description: "Work planning and human-gated lifecycle policy. Use when a request asks to plan, create, schedule, review, close, cancel, or reopen work; this skill provides policy and routing and never implies GitHub mutation authority."
---
# Work Management

Use `.opencode/skills/work-management/references/work-management.md` as the single canonical request-to-closure workflow for code and non-code work.

This skill applies to work intake, planning, scheduling and `Target Date`, lifecycle review, evidence, closure, cancellation, and reopening. It also applies when deciding whether work needs an initiative, executable child Issue, repository, branch, SDD artifacts, or Growth execution gate.

Do not use this skill as authorization to create or mutate Issues, Projects, branches, PRs, publications, deployments, spend, outreach, or any other external state. Follow the current role boundary and route any separately authorized GitHub operation through the narrow `github-operations` procedure.

Adjacent procedures remain authoritative for their own concerns:

- Central identity, taxonomy, and portfolio fields: `.opencode/skills/core/references/work-tracking.md`
- Complete delegation envelopes: `.opencode/skills/core/references/delegation-contract.md`
- Feature artifacts: `.opencode/skills/sdd/SKILL.md`
- Technology branches and PRs: `.opencode/skills/tch-cto-playbook/references/gitflow-guide.md`
- Executable quality evidence: `.opencode/skills/tch-quality/SKILL.md`
