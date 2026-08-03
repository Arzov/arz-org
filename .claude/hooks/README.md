# Claude Code CTO GitFlow Guard

`cto-gitflow-guard.py` is the project `PreToolUse` guard for the `Bash` tool. Project settings hooks also run for subagent tool calls, and Claude Code supplies the subagent's frontmatter `name` as the top-level `agent_type` field.

## Policy

| Runtime identity | Bash result |
|---|---|
| `tch-cto` subagent, direct single `git` or `gh` command | Hook returns `allow`; normal approved-work and GitHub authority contracts still apply |
| `tch-cto` subagent, recognized build/compile/test command (Gradle/Maven/Make/npm-yarn-pnpm build or test/cargo/go/swift/xcodebuild/tsc) | Hook returns `ask`; the human's real-time approval of that exact invocation is what actually enables execution |
| `tch-cto` subagent, any other command | Hook returns `deny` |
| `tch-developer` subagent, any command | Hook returns `deny` |
| Main session, CEO, Growth, unknown agent, or missing `agent_type` | Hook returns `deny` |

Executable validation is human-in-the-loop. Agents never execute coverage, linters/typechecks, applications/servers, Docker service startup, simulators/devices, or Terraform `validate`, `plan`, or `apply`. The Developer has no Bash tool and the hook independently denies every Developer Bash attempt. The CTO keeps direct, single-command `git`/`gh` control-plane access, plus one narrow exception: a recognized build/compile/test command gets `ask` instead of a hard deny, so the human's real-time approval of that exact invocation is what actually enables it — this never extends to any other agent and satisfies only that specific build/compile or test evidence. Every other CTO Bash command is denied. Shell composition, substitution, redirection, and malformed quoting fail closed.

## Secret-free payload checks

The following human-only payload simulations can be used after a policy change. `allow` and `deny` cases emit a documented `hookSpecificOutput`; the guard does not execute the command text contained in the JSON.

```sh
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-cto","tool_input":{"command":"git status"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-cto","tool_input":{"command":"gh issue list"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-cto","tool_input":{"command":"python3 -m json.tool .claude/settings.json"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-cto","tool_input":{"command":"./gradlew build"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-cto","tool_input":{"command":"./gradlew test"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-developer","tool_input":{"command":"./gradlew test"}}' | python3 .claude/hooks/cto-gitflow-guard.py
printf '%s\n' '{"tool_name":"Bash","agent_type":"tch-developer","tool_input":{"command":"npm run lint"}}' | python3 .claude/hooks/cto-gitflow-guard.py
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
- The Developer agent definition omits Bash and this hook denies every Developer Bash attempt as defense in depth. This repository policy is not an OS sandbox or immutable managed policy.
- Direct CTO `git`/`gh` means one shell command without shell composition, substitution, or redirection. A recognized build/compile/test command instead gets `ask`, gated on the human's real-time approval. Every other CTO Bash command is denied, including coverage/lint/run commands.
- Project hooks are repository policy, not immutable managed policy. A local user can edit or disable project configuration, and an administrator can set `allowManagedHooksOnly`. Organization-enforced immutability requires managed settings outside this repository.
