# Arzov Writing Style

Mandatory format contract for every normative file under `.ai/` and for every agent response. Structure is the default; prose is the exception that must be justified.

## Format by Content Type

| Content | Required format |
|---|---|
| Frozen contract (path, grammar, template, identifier) | Fenced code block, verbatim |
| Formula or ordered chain (branch name, slug, ID) | Fenced code block, one clause per line |
| Allowlist or denylist | Exhaustive table, one row per member |
| Decision matrix | Table with a condition column and an action column |
| Ordered sequence (steps, gates, lifecycle) | Numbered list |
| Unordered set | Bullets |
| Conditional rule | One bullet shaped `if {condition} → {action}` |
| Rationale | Paragraph ≤3 lines, only when the why changes the decision |

## Hard Prohibitions

| ID | Prohibited | Correction |
|---|---|---|
| P1 | `etc.`, `and others`, `among others` inside a normative enumeration | Enumerate every member, or name the file that owns the complete list |
| P2 | One bullet joining two independent rules with `and` | Split into one bullet per rule |
| P3 | A bullet with no subject or no owning role | Name the role that must act |
| P4 | Paraphrasing a literal identifier (path, label, command, status value) | Quote it in backticks, exactly |
| P5 | A table wider than 5 columns | Split into two tables sharing a key column, or promote rows to subsections |

## Conservation Test

Mandatory before and after rewriting any normative file.

1. Before the rewrite, extract every normative sentence of the current file into a numbered list. A sentence is normative when it constrains a role, a path, an order, a gate, or a permission.
2. Before the rewrite, record the total count.
3. After the rewrite, map each numbered rule 1:1 to its location in the new file.
4. After the rewrite, record the total count and report both numbers.
5. Hard floor: zero normative rules lost. A rule may be merged, moved, or hardened; it may never disappear silently.
6. If a rule is dropped on purpose, name it in the report and state who approved the removal.

## Agent ↔ User Communication

| Message type | Required shape |
|---|---|
| Decision, plan, finding, fan-in | TL;DR ≤2 lines, then tables/bullets, then risks |
| Conversation (question, clarification, status, exploring an idea) | Brief prose, no mandatory structure |
| Blocker | Paragraph ≤3 lines, then a table of what is missing and who unblocks it |

## Agent ↔ Agent Communication

- The complete work-package envelope (`.ai/skills/core/references/delegation-contract.md`) is emitted as a 10-row table with a field column and a value column.
- The lightweight `V0`/`V1` envelope is emitted as a 5-row table under the same rule.
- No agent concatenates envelope fields into a single `;`-separated string.
- Fan-in evidence returns as a table of exact path, change type, and validation level.

## Verbatim Veracity Strings

Emit these exactly. Never paraphrase them, never soften them, never omit them.

| String | When |
|---|---|
| `Agent-executed commands: None` | Every agent report in which the agent ran no command; a CTO invocation under the approved build/compile/test exception names the exact command instead |
| `V2 unverified` | `V2` without fresh human/CI output |
| `V3 unverified` | `V3` without complete human/CI output |
| `NOT PERFORMED` | Any publication, deployment, spend, or outreach that is not independently evidenced |
