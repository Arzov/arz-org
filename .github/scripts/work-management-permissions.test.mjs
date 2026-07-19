import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const canonicalWorkManagementReference =
  ".opencode/skills/work-management/references/work-management.md";
const taxonomyPath = ".github/issue-taxonomy.json";
const fixedLabelReceipt =
  "gh label list --repo Arzov/arz-org --limit 100 --json name,color,description";

const agentPaths = [
  ".opencode/agents/tch-cto.md",
  ".opencode/agents/org-ceo.md",
  ".opencode/agents/grw-cgo.md",
  ".opencode/agents/tch-developer.md",
  ".opencode/agents/grw-social-acquisition.md",
];

const approvedMutations = [
  "gh issue comment '42' --repo Arzov/arz-org --body-file '/tmp/approved-comment.md'",
  "gh issue edit '42' --repo Arzov/arz-org --remove-label 'state:review' --add-label 'state:done'",
  "gh issue close '42' --repo Arzov/arz-org --reason completed --comment 'Human acceptance recorded.'",
  "gh issue close '42' --repo Arzov/arz-org --reason 'not planned' --comment 'Cancelled with approved rationale.'",
  "gh issue reopen '42' --repo Arzov/arz-org --comment 'Reassessment approved.'",
  "gh project field-create '7' --owner Arzov --name Scope --data-type SINGLE_SELECT --single-select-options ORG,ARZ,STG --format json",
  "gh project field-create '7' --owner Arzov --name 'Target Date' --data-type DATE --format json",
  "gh project item-edit --id 'PVTI_item' --project-id 'PVT_project' --field-id 'PVTF_date' --date '2026-08-15' --format json",
];

const taxonomy = JSON.parse(readFileSync(taxonomyPath, "utf8"));
const canonicalLabelCommands = taxonomy.labels.map(
  ({ name, color, description }) =>
    `gh label create '${name}' --repo Arzov/arz-org --color '${color}' --description '${description}'`,
);

const [firstLabel] = taxonomy.labels;
const firstLabelCommand = canonicalLabelCommands[0];
const labelForbiddenNearMisses = [
  `gh label create '${firstLabel.name}-changed' --repo Arzov/arz-org --color '${firstLabel.color}' --description '${firstLabel.description}'`,
  `gh label create '${firstLabel.name.toUpperCase()}' --repo Arzov/arz-org --color '${firstLabel.color}' --description '${firstLabel.description}'`,
  `gh label create '${firstLabel.name}' --repo Arzov/arz-org --color '000000' --description '${firstLabel.description}'`,
  `gh label create '${firstLabel.name}' --repo Arzov/arz-org --color '${firstLabel.color}' --description '${firstLabel.description} changed'`,
  `gh label create '${firstLabel.name}' --repo Arzov/other --color '${firstLabel.color}' --description '${firstLabel.description}'`,
  `gh label create '${firstLabel.name}' --color '${firstLabel.color}' --repo Arzov/arz-org --description '${firstLabel.description}'`,
  `${firstLabelCommand} --help`,
  `${firstLabelCommand} --force`,
  `gh label edit '${firstLabel.name}' --repo Arzov/arz-org --color '${firstLabel.color}' --description '${firstLabel.description}'`,
  `gh label delete '${firstLabel.name}' --repo Arzov/arz-org --yes`,
  `gh label clone Arzov/other --repo Arzov/arz-org --force`,
  "gh api repos/Arzov/arz-org/labels",
  "gh api graphql -f query='mutation { createLabel(input: {}) { label { id } } }'",
  "node .github/scripts/sync-labels.mjs --apply",
  `for label in '${firstLabel.name}'; do ${firstLabelCommand}; done`,
  `${firstLabelCommand} | tee /tmp/label-receipt`,
  `${firstLabelCommand} && gh label list --repo Arzov/arz-org`,
  `gh label create '${firstLabel.name}' '${taxonomy.labels[1].name}' --repo Arzov/arz-org --color '${firstLabel.color}' --description '${firstLabel.description}'`,
  `sh -c "${firstLabelCommand}"`,
  `LABEL_COMMAND="${firstLabelCommand}"; $LABEL_COMMAND`,
  `$(printf "%s" "${firstLabelCommand}")`,
  `${firstLabelCommand} > /tmp/label-receipt`,
  `gh alias set bootstrap-label "${firstLabelCommand}"`,
];

const forbiddenNearMisses = [
  "gh api repos/Arzov/arz-org/issues/42",
  "gh issue comment '42' --repo Arzov/other --body-file '/tmp/approved-comment.md'",
  "gh issue comment '42' --repo Arzov/arz-org --body 'inline comment'",
  "gh issue edit '42' --repo Arzov/arz-org --remove-label 'priority:P1' --add-label 'priority:P2'",
  "gh issue edit '42' --repo Arzov/arz-org --add-label 'state:done'",
  "gh issue close '42' --repo Arzov/arz-org --reason completed",
  "gh issue close '42' --repo Arzov/other --reason completed --comment 'Accepted.'",
  "gh issue reopen '42' --repo Arzov/arz-org",
  "gh issue delete '42' --repo Arzov/arz-org",
  "gh project field-create '7' --owner Arzov --name Project --data-type SINGLE_SELECT --single-select-options ARZ,STG --format json",
  "gh project field-create '7' --owner Arzov --name Scope --data-type SINGLE_SELECT --single-select-options ARZ,STG --format json",
  "gh project field-create '7' --owner Arzov --name Scope --data-type SINGLE_SELECT --single-select-options ORG,ARZ,STG,TCH --format json",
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

test("canonical label taxonomy identifies exactly 25 tuples for Arzov/arz-org", () => {
  assert.equal(taxonomy.repository, "Arzov/arz-org");
  assert.equal(taxonomy.labels.length, 25);
  assert.equal(new Set(taxonomy.labels.map(({ name }) => name)).size, 25);
  assert.ok(taxonomy.labels.some(({ name }) => name === "work:final"));
  for (const tuple of taxonomy.labels) {
    assert.deepEqual(Object.keys(tuple), ["name", "color", "description"]);
    assert.match(tuple.name, /^[a-z0-9-]+:[a-z0-9-]+$/);
    assert.match(tuple.color, /^[0-9A-F]{6}$/);
    assert.ok(tuple.description.length > 0);
  }
});

test("CTO has one fixed receipt and exactly 25 literal canonical label-create rules", () => {
  const { rules } = parseBashPermission(readAgent(agentPaths[0]));
  const receiptRules = rules.filter(({ pattern }) => pattern === fixedLabelReceipt);
  const createRules = rules.filter(({ pattern }) => pattern.startsWith("gh label create "));

  assert.deepEqual(receiptRules, [{ pattern: fixedLabelReceipt, action: "ask" }]);
  assert.equal(createRules.length, 25);
  assert.deepEqual(
    createRules.map(({ pattern }) => pattern),
    canonicalLabelCommands,
  );
  assert.ok(createRules.every(({ action }) => action === "ask"));
  assert.equal(
    rules.some(
      ({ pattern, action }) =>
        action === "ask" && pattern.startsWith("gh label create ") && pattern.includes("*"),
    ),
    false,
  );
});

test("all canonical label commands and the fixed receipt resolve to CTO ask", () => {
  const permission = parseBashPermission(readAgent(agentPaths[0]));

  assert.equal(resolve(permission, fixedLabelReceipt), "ask");
  for (const command of canonicalLabelCommands) {
    assert.equal(resolve(permission, command), "ask", command);
  }
});

test("label mutation near misses and alternate execution surfaces resolve to CTO deny", () => {
  const permission = parseBashPermission(readAgent(agentPaths[0]));

  for (const command of labelForbiddenNearMisses) {
    assert.equal(resolve(permission, command), "deny", command);
  }
});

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

test("CTO broad GitHub deny precedes the fixed receipt and every literal label exception", () => {
  const { rules } = parseBashPermission(readAgent(agentPaths[0]));
  const githubDenyIndex = rules.findIndex(({ pattern }) => pattern === "gh *");
  const commands = [fixedLabelReceipt, ...canonicalLabelCommands];

  assert.notEqual(githubDenyIndex, -1);
  for (const command of commands) {
    const index = rules.findIndex(({ pattern }) => pattern === command);
    assert.ok(index > githubDenyIndex, command);
    assert.equal(rules[index].action, "ask");
  }
});

test("last matching CTO rule wins for fixed receipts and existing narrow operations", () => {
  const permission = parseBashPermission(readAgent(agentPaths[0]));
  const commands = [
    "gh issue view '42' --repo Arzov/arz-org --json number,title,state,url,labels,assignees,body,comments,closed,closedAt",
    "gh project field-list '7' --owner Arzov --limit 100 --format json",
    "gh project item-list '7' --owner Arzov --limit 100 --format json",
    "gh project item-edit --id 'PVTI_item' --project-id 'PVT_project' --field-id 'PVTF_priority' --single-select-option-id 'PVTSSF_P1' --format json",
  ];

  for (const command of commands) assert.equal(resolve(permission, command), "ask", command);
  assert.equal(resolve(permission, "gh repo delete Arzov/arz-org --yes"), "deny");
});

test("CEO, CGO, and both leaves remain denied from every approved mutation", () => {
  for (const path of agentPaths.slice(1)) {
    const permission = parseBashPermission(readAgent(path));
    for (const command of [fixedLabelReceipt, ...approvedMutations, ...canonicalLabelCommands]) {
      assert.equal(resolve(permission, command), "deny", `${path}: ${command}`);
    }
  }
});
