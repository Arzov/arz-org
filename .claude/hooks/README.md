# Claude Code CTO GitFlow Guard

`cto-gitflow-guard.py` is the project `PreToolUse` guard for the `Bash` tool. Project settings hooks also run for subagent tool calls, and Claude Code supplies the subagent's frontmatter `name` as the top-level `agent_type` field.

## Policy

| Runtime identity | Bash result |
|---|---|
| `tch-cto` subagent, direct single `git` or `gh` command | Hook returns `allow`; normal approved-work and GitHub authority contracts still apply |
| `tch-cto` subagent, any other command | No hook decision; normal permission flow applies |
| `tch-developer` subagent, direct bounded validation family | No hook decision; the normal permission prompt still applies |
| `tch-developer` subagent, any other command | Hook returns `deny` |
| Main session, CEO, Growth, unknown agent, or missing `agent_type` | Hook returns `deny` |

The developer families mirror the OpenCode leaf boundary: Gradle test/check/lint/detekt/coverage/assemble/build tasks; Node test; npm test/lint/typecheck/check/build/coverage scripts; pytest; Go test/vet/build; Cargo test/check/clippy/build; and Terraform format-check/validate/test. Shell composition, substitution, redirection, malformed quoting, and Gradle/npm publish/deploy/upload/release task markers fail closed. An allowed validation tool must never be used as a mutation wrapper.

## Secret-free payload checks

Run the guard directly and inspect stdout. `allow` and `deny` cases emit a documented `hookSpecificOutput`; no-decision cases emit nothing and continue through Claude Code's normal permission flow.

```sh
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-cto","tool_input":{"command":"git status"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-cto","tool_input":{"command":"gh issue list"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-cto","tool_input":{"command":"python3 -m json.tool .claude/settings.json"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-developer","tool_input":{"command":"./gradlew test"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-developer","tool_input":{"command":"npm run lint"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-developer","tool_input":{"command":"pytest tests/unit"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-developer","tool_input":{"command":"git status"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-developer","tool_input":{"command":"curl https://example.com"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","tool_input":{"command":"git status"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"grw-cgo","tool_input":{"command":"pwd"}}' | python3 .claude/hooks/cto-gitflow-guard.py
```

These are JSON payload simulations: the `git` and `gh` text is input data and is not executed by the guard.

## Authoritative references

- [Claude Code hooks](https://code.claude.com/docs/en/hooks): project settings hooks run in subagents; common hook input includes `agent_type`; command hooks receive JSON on stdin; `args` selects exec form; and `PreToolUse` can return `allow` or `deny`.
- [Claude Code subagents](https://code.claude.com/docs/en/sub-agents): project agent frontmatter, tool restrictions, `name` to `agent_type`, and settings hooks inside subagents.
- [Claude Code settings](https://code.claude.com/docs/en/settings): project/local settings scope, merging, and settings reload behavior.
- [Claude Code permissions](https://code.claude.com/docs/en/permissions): session-wide permission rules, deny/ask/allow precedence, and hook interaction.
- [OpenCode permissions](https://opencode.ai/docs/permissions/): per-agent permission overrides and last-matching-rule behavior.

## Residual limits

- Claude Code permission arrays are session-wide, not role-scoped. This project therefore has no global `git` or `gh` allow; the hook emits the narrow CTO-only allow decision. A matching permission `deny` or `ask`, including managed policy, still takes precedence and can block or prompt the CTO.
- The settings hook identifies a spawned subagent through `agent_type`. A main session launched directly with `claude --agent tch-cto` does not provide a subagent `agent_type` to this settings hook, so Bash fails closed. Use the `tch-cto` subagent from the orchestrating session for control-plane work.
- The hook observes Claude Code `Bash` calls, not subprocesses hidden inside an allowed validation executable. Gradle, npm scripts, test plugins, compilers, or similar tools can invoke Git indirectly. The developer's normal permission prompt, bounded envelope, no-wrapper contract, repository review, and trusted build definitions remain necessary; this hook is not an OS sandbox.
- Direct CTO `git`/`gh` means one shell command without shell composition, substitution, or redirection. More complex CTO Bash receives no hook decision and follows normal permission flow.
- Project hooks are repository policy, not immutable managed policy. A local user can edit or disable project configuration, and an administrator can set `allowManagedHooksOnly`. Organization-enforced immutability requires managed settings outside this repository.
