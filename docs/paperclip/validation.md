# Clone-and-Configure Migration Evidence

## Approved Contract

| Concern | Result |
|---|---|
| Route | Existing ORG-280 worktree, `feat/org-280-port-paperclip`; no additional routes created |
| Skill naming | 15 organizational skills renamed to `arz-{department}-{capability}`; two `stg-tch-*` skills retain Streeling-only scope |
| Canonical source | `skills/arzov/{name}/SKILL.md`; folder, `name`, and explicit `arzov/{name}` key match |
| Agents | Existing CEO role `ceo`; three named workers role `general`, direct reports to CEO, shared `arz-str-worker` procedure |
| Tracking | Paperclip Task/plan owns status, evidence, acceptance and closure; obsolete GitHub taxonomy/work-item template removed; PR template links Paperclip |
| Worktrees | Only in repositories actually edited; no central configuration route for code work or read-only context |
| Skill changes | Manual human edits or explicit human request/Task only; removed prospective tool/skill registry and automatic promotion/synchronization |
| Installation | Clone/verify exact repository, then configure canonical agents/skills; no company import; local client adapters ignored |
| Superseded artifacts | Company-package manifest and root project-definition files removed; registry/context retained |
| User export | Structural reference only; no instructions, skills, models, permissions, runtime IDs, or work history adopted |

## Static Evidence

| Executor | Check | Observed result |
|---|---|---|
| Skill worker | Glob/Read/Grep and Git-native inventory | 17 skills: 15 `arz-*`, two `stg-*`; 40 canonical files; renamed identities/references aligned |
| Adapter worker | Native `diff` of name/description inventories and stub contents | 17 stubs per client, 51 total; discovery metadata and canonical pointers aligned |
| Adapter worker | `jq -e '. == {"$schema":"https://opencode.ai/config.json", "default_agent":"ceo"}' opencode.json` | `true` |
| CEO and fresh review worker | `git diff --check` | No whitespace diagnostics on tracked changes |
| CEO | `git diff --no-index --check` comparing empty former canonical roots with `skills/`, `agents/`, and all three stub trees | No whitespace diagnostics on new canonical/adapter files; exit 1 reflects different trees |
| CEO | `git diff --no-index --check /dev/null docs/paperclip/validation.md` | No whitespace diagnostics; exit 1 reflects the added file |
| CEO | Final Grep across Markdown, TOML, JSON, YAML | No old board name, old skill-path/key prefixes, removed package filenames, candidate-registry links, or `gh issue`/`gh project` commands found |
| CEO | `git ls-files --others --exclude-standard -- 'skills/arzov/*/SKILL.md'` with native line count | 17 |
| Fresh review worker | Read/Glob/Grep roles, references, policies, and inventory | Four agent entrypoints; matching worker role/reporting/skill declarations; no old board name found |
| Fresh review worker → CEO repair | Cross-policy review | Connector-first GCP wording and organizational Arzov project discovery corrected |

## Verification Limits

- Existing canonical migration and client adapter files remain untracked until an authorized commit; ordinary `git diff --check` alone does not cover them, so no-index whitespace checks supplement it. No claim of full schema or exhaustive automated link validation.
- Dedicated search and native checks replace unavailable `rg`; no Python or custom executable validation scripts used. No YAML/TOML parser installation or runtime launch performed.
- Agent/skill loading, supported Paperclip configuration APIs, approvals, effective grants, paused states, models, budgets, credentials, and connectors require separately authorized target checks. Source changes do not update runtime state automatically.
- Installed-client discovery/enforcement and Paperclip installation remain unverified. Reload affected clients; quit and restart OpenCode before checking discovery.
- Declarative changes only; existing Kotlin examples retain their behavior. V2 unverified; V3 unverified.
- Paperclip installation/configuration, account connections, deployment, publication, spend, outreach, remote board mutation, commit, and push: NOT PERFORMED.

Installation owner: [bootstrap](bootstrap.md). Lifecycle owner: [Task policy](../../skills/arzov/arz-str-work-management/references/task-policy.md). This evidence replaces the superseded package-import validation report.
