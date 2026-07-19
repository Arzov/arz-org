# Skill Candidate Quarantine

This directory is a non-discoverable quarantine for generated proposals. It is not an active skill location.

| State | Path | Entrypoint | OpenCode discovery |
|---|---|---|---|
| Approved project skill | `projects/arzov/.opencode/skills/arz-{capability}/` | Reviewed `SKILL.md` required | Exact stable skill folder registered only after explicit approval and review |
| Quarantined candidate | `projects/arzov/.opencode/skill-candidates/arz-{capability}/` | `SKILL.md` forbidden | Never registered or discovered |

No ARZ project-skill path is privileged or pre-registered by company identity. This quarantine belongs only to the ordinary ARZ project. A future active skill must contain genuine ARZ-specific context; company policy, global playbooks, and shared governance remain root-owned durable destinations.

Candidate generation may write only `candidate.json` and `PROPOSAL.md`. It fails closed if the path is non-canonical, traverses a symlink or workspace boundary, or contains an active skill entrypoint. It never moves a proposal, writes `SKILL.md`, edits OpenCode configuration, opens a PR, or promotes a skill.

## Evidence Gate

Generation requires structured evidence for one normalized pattern from at least three independent work items and three corresponding evidence sources. Do not provide credentials, tokens, environment values, signing material, or other secrets; secret-bearing input is rejected.

Each evidence entry records its work item, repository, repeated pattern, source, and one classification. The only classifications are:

- policy;
- playbook;
- reference;
- script/CI;
- temporary instruction; and
- contextual skill.

Policy, playbook, reference, script/CI, and temporary instruction repetition is routed to its proper durable destination without creating a candidate. Only contextual skill evidence may create a quarantined proposal.

Generated metadata records owner, scope, triggers, non-triggers, examples, validation expectations, requested and forbidden permissions, pending review checks, and the non-automatic promotion boundary. Generated files must not contain secrets.

## Manual Promotion Gate

Promotion is manual and requires:

1. the accountable owner accepts ownership;
2. bounded project scope is confirmed;
3. triggers and non-triggers are reviewed;
4. examples are representative and non-secret;
5. validation commands and expected evidence are verified;
6. requested and forbidden permissions receive least-privilege security review;
7. company policy, security, and quality gates are confirmed unchanged or stronger;
8. a valid active `SKILL.md` is authored under `projects/arzov/.opencode/skills/arz-{capability}/` with matching name/frontmatter;
9. that exact stable skill folder is explicitly approved and registered in root runtime discovery without a parent skill-root, project-root, candidate, spec, or submodule scan;
10. the promotion and discovery change are reviewed in a PR; and
11. required CI passes.

Only the reviewed PR may perform the file move/addition and approved discovery change. Passing generation is evidence for review, not approval. Never register the candidate directory as a skill path or promote automatically. Discovery starts only after approved merge and OpenCode restart. Rejected and superseded proposals may remain quarantined as evidence or be removed in a reviewed change.
