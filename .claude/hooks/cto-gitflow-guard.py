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
GRADLE_ALLOWED_MARKERS = (
    "test",
    "check",
    "lint",
    "detekt",
    "kover",
    "jacoco",
    "assemble",
    "build",
)
MUTATING_TASK_MARKERS = ("publish", "deploy", "upload", "release")
NPM_RUN_TASKS = ("test", "lint", "typecheck", "check", "build", "coverage")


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


def is_developer_validation(tokens: list[str] | None) -> bool:
    if not tokens:
        return False

    executable = tokens[0]
    arguments = tokens[1:]
    lowered_arguments = [argument.lower() for argument in arguments]

    if executable == "./gradlew":
        if not arguments or any(
            marker in argument
            for argument in lowered_arguments
            for marker in MUTATING_TASK_MARKERS
        ):
            return False
        return any(
            marker in argument
            for argument in lowered_arguments
            for marker in GRADLE_ALLOWED_MARKERS
        )

    if executable == "node":
        return bool(arguments) and (
            arguments[0].startswith("--test")
            or (
                arguments[0] == "--experimental-test-coverage"
                and len(arguments) > 1
                and arguments[1].startswith("--test")
            )
        )

    if executable == "npm":
        if not arguments or any(
            marker in argument
            for argument in lowered_arguments
            for marker in MUTATING_TASK_MARKERS
        ):
            return False
        if lowered_arguments[0].startswith("test"):
            return True
        return (
            len(lowered_arguments) > 1
            and lowered_arguments[0] == "run"
            and lowered_arguments[1].startswith(NPM_RUN_TASKS)
        )

    if executable.startswith("pytest"):
        return True

    if executable == "python" and len(arguments) > 1:
        return arguments[0] == "-m" and arguments[1].startswith("pytest")

    if executable == "go" and arguments:
        return arguments[0] in {"test", "vet", "build"}

    if executable == "cargo" and arguments:
        return arguments[0] in {"test", "check", "clippy", "build"}

    if executable == "terraform" and arguments:
        if arguments[0] in {"validate", "test"}:
            return True
        return arguments[0] == "fmt" and "-check" in arguments[1:]

    return False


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
        return 0

    if agent_type == DEVELOPER_AGENT and is_developer_validation(tokens):
        return 0

    if agent_type == DEVELOPER_AGENT:
        reason = "Developer Bash is limited to direct local validation command families."
    elif agent_type:
        reason = "Bash is denied for this agent type; route Git/GitHub to tch-cto."
    else:
        reason = "Bash is denied without a tch-cto subagent agent_type."
    emit_decision("deny", reason)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
