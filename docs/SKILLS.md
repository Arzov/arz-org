# Arzov Skills

Skills are instruction entrypoints discovered by OpenCode. A skill is just a `SKILL.md` file with valid frontmatter — there is no generation pipeline, quarantine, or CLI. To add one, write the file; to change one, edit it.

## Active Discovery Boundaries

| Class | Location | Discovery |
|---|---|---|
| Global company skills | `.ai/skills/{name}/SKILL.md` | OpenCode default project discovery |
| Approved project skills | `projects/{project}/.opencode/skills/{scope-code}-{capability}/SKILL.md` | Registered explicitly in root `opencode.json` after review |

Root runtime discovery does not privilege ARZ, STG, or any other project-skill path. When an approved project skill exists, register its exact `projects/{project}/.opencode/skills/{scope-code}-{capability}/` folder in root `opencode.json` — this path deliberately keeps the `.opencode/` name (unlike project `specs/`/`knowledge/`, which moved to `.ai/`) because OpenCode's own skill auto-discovery only recognizes the literal `.opencode/skills/`/`.claude/skills/`/`.agents/skills/` directory names, at any nesting level, not a custom name. Runtime discovery must never recursively scan a parent project skill root, project root, submodule, completed company specs under `.ai/specs/org-*`, or ordinary `projects/{project}/.ai/specs/` directory. Specification placement and skill discovery are independent. Project skill folders and frontmatter names use exactly one scope-code prefix, such as `arz-{capability}` or `stg-{capability}`, never a company or department prefix.

An active entrypoint is named exactly `SKILL.md` and has valid YAML frontmatter whose lowercase hyphenated `name` matches its folder and whose `description` states what the skill does and when it triggers. A project skill may apply global policy only to genuine project context; it may not restate or own company policy, broaden runtime permissions, or weaken security, human approvals, TDD, or quality gates.

## Global Skills

| Skill | Purpose / trigger |
|---|---|
| `core` | Shared mission, terminology, leadership, language, and delegation references. |
| `sdd` | Spec → plan → tasks lifecycle for features. |
| `work-management` | Canonical request, planning, scheduling, review, closure, cancellation, and reopen workflow for code and non-code work. |
| `knowledge-management` | Manual source-manifest ingest, concern-routed wiki query, and provenance/frontmatter/link/scope/sensitivity lint for derived knowledge roots. |
| `org-ceo-playbook` | CEO strategy, central Issues, department routing, ready-node orchestration, fan-in. |
| `tch-cto-playbook` | Architecture, investigation, GitFlow, engineering plans, adversarial review, Technology fan-out/fan-in. |
| `tch-developer-playbook` | Technology leaf implementation for Ktor and KMP/Compose. |
| `grw-cgo-playbook` | Growth strategy, audiences, channels, experiments, metrics, and approval gates. |
| `grw-social-acquisition-playbook` | Listening, research, content pillars, daily calendars, drafts, funnels, UTM and evidence outputs. |
| `tch-quality` | Test-first human-in-the-loop TDD, human/CI clean ≥95% coverage and lint/compiler evidence, duplication, dead code, and truthful V2/V3 reporting. |
| `commit` | The single commit skill; use only for commit-message questions or an explicit commit request. |
| `github-operations` | GitHub CLI conventions for Arzov repositories, Issues, labels, and the organization Project, executed by the CTO with GitHub as the permission authority. |
| `project-context` | Read a project's authoritative README before acting inside it; when required context is missing, a leaf reports it as a blocker while a leader asks the human and captures the answer back into the README. |

`work-management` triggers when a request plans, creates, schedules/retargets, reviews, blocks/resumes, closes, cancels, or reopens operational work. Its canonical reference is [`.ai/skills/work-management/references/work-management.md`](../.ai/skills/work-management/references/work-management.md); role and project skills link to it rather than copying the full workflow.

The commit skill is non-authorizing. `github-operations` supplies GitHub CLI conventions: the user's approval of a plan, work start, or closure decision authorizes the implied `gh` operations, which the CTO executes without per-command confirmation while GitHub enforces the actual permissions of the authenticated user. The CEO and CGO route an authorized operation to the CTO; both leaves never touch Git or GitHub.

## Agent Mapping

- `org-ceo` loads `org-ceo-playbook` and applicable approved project skills.
- `tch-cto` loads `tch-cto-playbook` and applicable approved project skills.
- `tch-developer` loads `tch-developer-playbook`, `tch-quality` for executable work, and applicable project skills.
- `grw-cgo` loads `grw-cgo-playbook` and applicable approved project skills.
- `grw-social-acquisition` loads `grw-social-acquisition-playbook` and applicable approved project skills.

Agents load skills on demand; an agent prompt stays thin. `work-management` and `knowledge-management` load only when their triggers apply. Project skills may specialize but cannot weaken global policy, permissions, security, test-first human-in-the-loop TDD, or quality gates. Skills never authorize agents to execute project validation/run commands.

## Sensing and Adding Skills

Agents watch for reusable patterns instead of running a generator:

1. **Sense.** When the same non-trivial instruction or procedure recurs across several independent tasks, a leader proposes capturing it — naming the pattern, its triggers and non-triggers, and whether it is company-wide (global skill) or project-specific (`{scope-code}-{capability}` project skill).
2. **Route it to the right home first.** If the repetition is really policy, a playbook rule, or reference material, update that durable destination instead of creating a skill. A skill is for genuine contextual know-how that triggers on demand.
3. **Write it.** Once a human agrees, author the `SKILL.md` directly at the correct location with matching name/frontmatter. For a project skill, register its exact folder in root `opencode.json`.
4. **Review as normal work.** The change goes through the ordinary review/PR path; it must not weaken company policy, permissions, security, or quality gates. A `type:skill-candidate` Issue may track the proposal, but nothing is auto-generated or auto-promoted.

## Discovery Validation

After changing an active skill, its frontmatter, or registered paths, a human must restart OpenCode and run `opencode debug skill` from the workspace root. Agents do not run this discovery command. Verify the expected global and project skill names and folder alignment. Discovery proves loading only; it does not approve a skill.
