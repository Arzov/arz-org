import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const canonicalWorkManagementReference =
  ".opencode/skills/work-management/references/work-management.md";

const agentPaths = [
  ".opencode/agents/tch-cto.md",
  ".opencode/agents/org-ceo.md",
  ".opencode/agents/grw-cgo.md",
  ".opencode/agents/tch-developer.md",
  ".opencode/agents/grw-social-acquisition.md",
];

const approvedMutations = [
  "gh issue comment '42' --repo Arzov/arz-workspace --body-file '/tmp/approved-comment.md'",
  "gh issue edit '42' --repo Arzov/arz-workspace --remove-label 'state:review' --add-label 'state:done'",
  "gh issue close '42' --repo Arzov/arz-workspace --reason completed --comment 'Human acceptance recorded.'",
  "gh issue close '42' --repo Arzov/arz-workspace --reason 'not planned' --comment 'Cancelled with approved rationale.'",
  "gh issue reopen '42' --repo Arzov/arz-workspace --comment 'Reassessment approved.'",
  "gh project field-create '7' --owner Arzov --name Scope --data-type SINGLE_SELECT --single-select-options CMP,ARZ,STG --format json",
  "gh project field-create '7' --owner Arzov --name 'Target Date' --data-type DATE --format json",
  "gh project item-edit --id 'PVTI_item' --project-id 'PVT_project' --field-id 'PVTF_date' --date '2026-08-15' --format json",
];

const forbiddenNearMisses = [
  "gh api repos/Arzov/arz-workspace/issues/42",
  "gh issue comment '42' --repo Arzov/other --body-file '/tmp/approved-comment.md'",
  "gh issue comment '42' --repo Arzov/arz-workspace --body 'inline comment'",
  "gh issue edit '42' --repo Arzov/arz-workspace --remove-label 'priority:P1' --add-label 'priority:P2'",
  "gh issue edit '42' --repo Arzov/arz-workspace --add-label 'state:done'",
  "gh issue close '42' --repo Arzov/arz-workspace --reason completed",
  "gh issue close '42' --repo Arzov/other --reason completed --comment 'Accepted.'",
  "gh issue reopen '42' --repo Arzov/arz-workspace",
  "gh issue delete '42' --repo Arzov/arz-workspace",
  "gh project field-create '7' --owner Arzov --name Project --data-type SINGLE_SELECT --single-select-options ARZ,STG --format json",
  "gh project field-create '7' --owner Arzov --name Scope --data-type SINGLE_SELECT --single-select-options ARZ,STG --format json",
  "gh project field-create '7' --owner Arzov --name Scope --data-type SINGLE_SELECT --single-select-options CMP,ARZ,STG,ORG --format json",
  "gh project field-create '7' --owner Arzov --name 'Due Date' --data-type DATE --format json",
  "gh project field-create '7' --owner Arzov --name 'Target Date' --data-type TEXT --format json",
  "gh project item-edit --id 'PVTI_item' --project-id 'PVT_project' --field-id 'PVTF_date' --clear --format json",
  "gh project item-edit --id 'PVTI_item' --project-id 'PVT_project' --field-id 'PVTF_date' --text '2026-08-15' --format json",
  "gh project delete '7' --owner Arzov",
];

function readAgent(path) {
  return readFileSync(path, "utf8");
}

function parseBashPermission(source) {
  const frontmatter = source.match(/^---\n([\s\S]*?)\n---/)?.[1];
  assert.ok(frontmatter, "agent must contain YAML frontmatter");

  const lines = frontmatter.split("\n");
  const bashIndex = lines.findIndex((line) => /^  bash:(?:\s|$)/.test(line));
  assert.notEqual(bashIndex, -1, "agent must define a bash permission");

  const scalar = lines[bashIndex].match(/^  bash:\s+(allow|ask|deny)$/)?.[1];
  if (scalar) return { scalar, rules: [] };

  const rules = [];
  for (const line of lines.slice(bashIndex + 1)) {
    if (/^  \S/.test(line)) break;
    const match = line.match(/^    ("(?:[^"\\]|\\.)*"):\s+(allow|ask|deny)$/);
    if (match) rules.push({ pattern: JSON.parse(match[1]), action: match[2] });
  }

  assert.ok(rules.length > 0, "mapped bash permission must contain rules");
  return { scalar: null, rules };
}

function wildcardRegex(pattern) {
  const escaped = pattern.replace(/[|\\{}()[\]^$+?.]/g, "\\$&");
  return new RegExp(`^${escaped.replaceAll("*", ".*")}$`);
}

function resolve(permission, command) {
  if (permission.scalar) return permission.scalar;

  let result = "deny";
  for (const rule of permission.rules) {
    if (wildcardRegex(rule.pattern).test(command)) result = rule.action;
  }
  return result;
}

test("all agents point to canonical work management", () => {
  for (const path of agentPaths) {
    assert.match(readAgent(path), new RegExp(canonicalWorkManagementReference.replaceAll(".", "\\.")), path);
  }
});

test("CTO resolves only the approved work-management mutation shapes to ask", () => {
  const permission = parseBashPermission(readAgent(agentPaths[0]));

  for (const command of approvedMutations) {
    assert.equal(resolve(permission, command), "ask", command);
  }

  for (const command of forbiddenNearMisses) {
    assert.equal(resolve(permission, command), "deny", command);
  }
});

test("CTO broad GitHub denies precede every narrow work-management exception", () => {
  const { rules } = parseBashPermission(readAgent(agentPaths[0]));
  const allIndex = rules.findIndex(({ pattern }) => pattern === "*");
  const githubDenyIndex = rules.findIndex(({ pattern }) => pattern === "gh *");
  const approvedIndexes = approvedMutations.map((command) =>
    rules.findLastIndex(({ pattern }) => wildcardRegex(pattern).test(command)),
  );

  assert.equal(allIndex, 0);
  assert.ok(githubDenyIndex > allIndex);
  for (const index of approvedIndexes) {
    assert.ok(index > githubDenyIndex, "narrow exception must follow gh * deny");
    assert.equal(rules[index].action, "ask");
  }
});

test("last matching CTO rule wins for fixed receipts and existing narrow operations", () => {
  const permission = parseBashPermission(readAgent(agentPaths[0]));
  const commands = [
    "gh issue view '42' --repo Arzov/arz-workspace --json number,title,state,url,labels,assignees,body,comments,closed,closedAt",
    "gh project field-list '7' --owner Arzov --limit 100 --format json",
    "gh project item-list '7' --owner Arzov --limit 100 --format json",
    "gh project item-edit --id 'PVTI_item' --project-id 'PVT_project' --field-id 'PVTF_priority' --single-select-option-id 'PVTSSF_P1' --format json",
  ];

  for (const command of commands) assert.equal(resolve(permission, command), "ask", command);
  assert.equal(resolve(permission, "gh repo delete Arzov/arz-workspace --yes"), "deny");
});

test("CEO, CGO, and both leaves remain denied from every approved mutation", () => {
  for (const path of agentPaths.slice(1)) {
    const permission = parseBashPermission(readAgent(path));
    for (const command of approvedMutations) {
      assert.equal(resolve(permission, command), "deny", `${path}: ${command}`);
    }
  }
});
