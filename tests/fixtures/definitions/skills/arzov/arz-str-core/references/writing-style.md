# Arzov Writing Style

Format contract for every normative file under `.ai/` and `skills/arzov/` and every agent response. Structure default, prose the justified exception. Maximum rule per character.

Every user-facing agent reply is one short paragraph (≤2–3 lines) followed by a table or bullet list. Long prose blocks are forbidden in user-facing replies; rationale prose is ≤3 lines and only when the why changes the decision.

## Rules

| ID | Rule | Detail |
|---|---|---|
| D1 | Table beats bullets | ≥3 rules sharing a subject or trigger → table; fewer → bullets |
| D2 | Telegraphic voice | `CEO · fan-in · verify paths`, never `The CEO must verify the exact paths during fan-in` |
| D3 | Header carries the subject | Rows never repeat the role; unrecoverable owner = invalid |
| D4 | One row per trigger | Shared trigger → one row, actions split by `·`; unrelated triggers never share one |
| D5 | Delete rationale and restating examples | Keep only a why that changes the decision, ≤3 lines |
| D6 | Link the owner, never restate it | `path` + anchor; never repeat a rule another file owns |
| D7 | Never paraphrase a literal | Identifiers (path, label, command, status value), frozen blocks, and veracity strings stay verbatim, in backticks |
| P1 | No `etc.`, `and others`, `among others` in a normative enumeration | Enumerate every member, or name the file owning the list |
| P2 | No table wider than 5 columns | Split on a shared key column, or promote rows to subsections |
| F1 | Frozen contract or ordered chain (path, grammar, template, identifier, formula, slug) | Fenced block, verbatim, one clause per line |
| F2 | Allowlist, denylist, decision matrix | Exhaustive table; one row per member; condition · action |
| F3 | Ordered sequence (steps, gates, lifecycle) | Numbered list |
| F4 | Conditional rule | `if {condition} → {action}` |

## Conservation Test

| Step / Metric | Requirement — mandatory before and after any normative rewrite |
|---|---|
| Before | Number every normative sentence; normative = constrains a role, path, order, gate, or permission. Record rules, lines, words |
| After | Map each rule 1:1 to its new location. Record the same three, report all pairs with the delta |
| Lines · Words | Strictly lower. A file that did not shrink is a failed pass, never justified |
| Normative rules | Equal or higher, zero lost. Merge, move, or harden — never silently drop |
| Deliberate drop or amendment | Named in the report with the approving human |
| Hard floor | Frozen blocks make the target unreachable → report the floor as a number |

## Communication

| Message type | Shape |
|---|---|
| Decision, plan, finding, fan-in | TL;DR ≤2 lines · tables · risks |
| Conversation (question, clarification, status, idea) | Brief prose, no mandatory structure |
| Blocker | ≤3 lines · table of what is missing and who unblocks it |
| Work-package envelope | 10-row table, field · value (`skills/arzov/arz-str-core/references/delegation-contract.md`); `V0`/`V1` → 5-row variant; never `;`-concatenated |
| Fan-in evidence | Table: exact path · change type · validation level |
| User-facing agent reply | ≤2–3 line intro paragraph · then a table or bullets · no long prose blocks |

## Skill and Agent Instruction Style

- `SKILL.md` and agent instruction bodies (prose after frontmatter in `.opencode/agents/**`, `.claude/agents/**`) follow the same density rules as normative files: bullets/tables default; prose the justified exception (D5: a why that changes a decision, ≤3 lines).
- One core idea per bullet; keywords not sentences; telegraphic voice (D2): `CEO · fan-in · verify paths`, never `The CEO must verify the exact paths during fan-in`.
- Lowercase `if` is the Arzov telegraphic marker — preserve it, do not "fix" to `If`.
- No prose walls: >3 consecutive prose sentences is invalid; collapse to bullets.
- Frozen content stays verbatim (D7): frontmatter `name`/`description`, OpenCode `permission` YAML, Claude `tools:` lines, fenced code/templates, identifiers, veracity strings.
- Cross-reference owners instead of restating (D6): one pointer line to the canonical file/anchor.
- A skill or agent instruction that does not shrink under rewrite fails the Conservation Test unless it reports a hard floor.

## Verbatim Veracity Strings

| String — emit exactly, never paraphrase, soften, or omit | When |
|---|---|
| `Agent-executed commands: None` | Agent ran no command; under the approved build/compile/test exception the CEO names it |
| `V2 unverified` | `V2` without fresh required agent/human/CI output |
| `V3 unverified` | `V3` without complete required agent/human/CI output |
| `NOT PERFORMED` | Any publication, deployment, spend, or outreach not independently evidenced |
