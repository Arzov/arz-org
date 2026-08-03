#!/usr/bin/env python3
"""Enforce Arzov's Claude Code Bash role boundary."""

from __future__ import annotations

import json
import shlex
import sys
from typing import Any


CTO_AGENT = "tch-cto"
DEVELOPER_AGENT = "tch-developer"
SHELL_MARKERS = ("$(", "${", "`", "\n", "\r")
SHELL_CONTROL_TOKENS = {";", "&", "&&", "|", "||", "|&", "<", ">", "(", ")"}

# Recognized build/compile entry points. Only these tools, and only with a
# build/compile-shaped subcommand, qualify for the "ask" path below — every
# other non-git/gh CTO command stays a hard deny.
BUILD_TOOL_TOKENS = {"gradle", "mvn", "mvnw", "make", "cargo", "go", "npm", "yarn", "pnpm", "swift", "xcodebuild", "tsc"}
BUILD_SUBCOMMANDS = {"build", "compile", "assemble", "package"}


def is_build_command(tokens: list[str]) -> bool:
    head = tokens[0]
    if head.endswith("gradlew"):
        return True
    if head in {"gradle", "make", "xcodebuild", "tsc"}:
        return True
    if head in {"mvn", "mvnw", "cargo", "go", "swift"}:
        return len(tokens) > 1 and tokens[1] in BUILD_SUBCOMMANDS
    if head in {"npm", "yarn", "pnpm"}:
        if len(tokens) < 2:
            return False
        if tokens[1] == "run":
            return len(tokens) > 2 and tokens[2] in BUILD_SUBCOMMANDS
        return tokens[1] in BUILD_SUBCOMMANDS
    return False


def emit_decision(decision: str, reason: str) -> None:
    json.dump(
        {
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": decision,
                "permissionDecisionReason": reason,
            }
        },
        sys.stdout,
    )
    sys.stdout.write("\n")


def parse_direct_command(command: Any) -> list[str] | None:
    if not isinstance(command, str) or not command.strip():
        return None
    if any(marker in command for marker in SHELL_MARKERS):
        return None

    try:
        lexer = shlex.shlex(command, posix=True, punctuation_chars=";&|<>()")
        lexer.whitespace_split = True
        lexer.commenters = ""
        tokens = list(lexer)
    except ValueError:
        return None

    if not tokens or any(
        token in SHELL_CONTROL_TOKENS
        or any(character in token for character in ";&|<>()")
        for token in tokens
    ):
        return None
    return tokens


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except (json.JSONDecodeError, OSError):
        emit_decision("deny", "Malformed Bash hook input; failing closed.")
        return 0

    if not isinstance(payload, dict):
        emit_decision("deny", "Malformed Bash hook input; failing closed.")
        return 0

    if payload.get("tool_name") != "Bash":
        return 0

    agent_type = payload.get("agent_type")
    tool_input = payload.get("tool_input")
    command = tool_input.get("command") if isinstance(tool_input, dict) else None
    tokens = parse_direct_command(command)

    if agent_type == CTO_AGENT:
        if tokens and tokens[0] in {"git", "gh"}:
            emit_decision(
                "allow",
                "Direct CTO Git/GitHub operation; approved work authority still applies.",
            )
        elif tokens and is_build_command(tokens):
            emit_decision(
                "ask",
                "Build/compile command: deferred to the human's real-time approval for this exact invocation.",
            )
        else:
            emit_decision(
                "deny",
                "CTO Bash is restricted to direct Git/GitHub control-plane commands and human-approved build/compile commands.",
            )
        return 0

    if agent_type == DEVELOPER_AGENT:
        reason = "Developer Bash is completely denied; executable validation is human-run."
    elif agent_type:
        reason = "Bash is denied for this agent type; route Git/GitHub to tch-cto."
    else:
        reason = "Bash is denied without a tch-cto subagent agent_type."
    emit_decision("deny", reason)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
