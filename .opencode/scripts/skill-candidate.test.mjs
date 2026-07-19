import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, test } from "node:test";

import {
  CLASSIFICATIONS,
  CandidateValidationError,
  MIN_INDEPENDENT_WORK_ITEMS,
  buildCandidate,
  candidateRelativePath,
  classifyEvidence,
  generateCandidate,
  runCli,
  writeCandidate,
} from "./skill-candidate.mjs";

const temporaryDirectories = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

async function temporaryWorkspace() {
  const path = await mkdtemp(join(tmpdir(), "project-skill-candidate-"));
  temporaryDirectories.push(path);
  return path;
}

function evidence(classification = "contextual skill", overrides = {}) {
  return [1, 2, 3].map((number) => ({
    workItem: `STG-${100 + number}`,
    repository: `Arzov/stg-repository-${number}`,
    pattern: number === 2 ? "  Verify repeated   release evidence " : "Verify repeated release evidence",
    source: `Arzov/arz-workspace#${100 + number}`,
    classification,
    ...overrides,
  }));
}

function validInput(classification = "contextual skill") {
  return {
    project: "streeling",
    projectCode: "stg",
    capability: "release-evidence",
    owner: "tch-cto",
    scope: "Validate repeated release evidence without performing a release.",
    triggers: ["A release-evidence review is requested."],
    nonTriggers: ["A release or deployment is requested."],
    examples: ["Review evidence for STG-101."],
    validation: {
      commands: ["node --test release-evidence.test.mjs"],
      expected: ["All evidence checks pass."],
    },
    permissions: {
      read: [".github/gitflow/**"],
      write: ["docs/evidence/**"],
      bash: ["node --test *"],
      forbidden: [".git/**", "**/.env*", "release and deployment commands"],
    },
    evidence: evidence(classification),
  };
}

function captureIo() {
  const lines = [];
  return { lines, io: { log: (value) => lines.push(value) } };
}

describe("root runtime skill discovery", () => {
  test("allows exact stable project skill folders without broad or quarantine paths", async () => {
    const config = JSON.parse(await readFile(new URL("../../opencode.json", import.meta.url), "utf8"));
    const configuredPaths = config.skills?.paths ?? [];
    const exactProjectSkillFolder = /^projects\/[^/]+\/\.opencode\/skills\/[a-z]{3}-[a-z0-9]+(?:-[a-z0-9]+)*\/?$/;

    assert.equal(
      configuredPaths.some((path) => /^projects\/[^/]+\/\.opencode\/skills\/?$/.test(path)),
      false,
    );
    for (const path of configuredPaths.filter((value) => value.includes("/.opencode/skills/"))) {
      assert.match(path, exactProjectSkillFolder);
    }
    assert.equal(
      configuredPaths.some((path) => /skill-candidates|specs|history/.test(path)),
      false,
    );
  });
});

describe("evidence classification", () => {
  test("requires the independent-work-item threshold", () => {
    assert.equal(MIN_INDEPENDENT_WORK_ITEMS, 3);
    assert.throws(
      () => classifyEvidence(evidence().slice(0, 2)),
      (error) => error instanceof CandidateValidationError && /at least 3 entries/.test(error.message),
    );
  });

  test("classifies every supported evidence category", () => {
    assert.deepEqual(CLASSIFICATIONS, [
      "policy",
      "playbook",
      "reference",
      "script/CI",
      "temporary instruction",
      "contextual skill",
    ]);
    for (const classification of CLASSIFICATIONS) {
      assert.equal(classifyEvidence(evidence(classification)).classification, classification);
    }
  });

  test("rejects duplicate work items or sources, unrelated patterns, and mixed classifications", () => {
    const duplicates = evidence().map((item) => ({ ...item, workItem: "STG-101" }));
    assert.throws(() => classifyEvidence(duplicates), /independent work items/);

    const duplicateSources = evidence().map((item) => ({
      ...item,
      source: "Arzov/arz-workspace#101",
    }));
    assert.throws(() => classifyEvidence(duplicateSources), /independent evidence sources/);

    const patterns = evidence();
    patterns[2] = { ...patterns[2], pattern: "A different behavior" };
    assert.throws(() => classifyEvidence(patterns), /one repeated pattern/);

    const mixed = evidence();
    mixed[2] = { ...mixed[2], classification: "reference" };
    assert.throws(() => classifyEvidence(mixed), /agree on one classification/);
  });

  test("rejects malformed and unsupported evidence", () => {
    assert.throws(() => classifyEvidence("not-an-array"), /at least 3 entries/);
    assert.throws(() => classifyEvidence([null, {}, {}]), /evidence\[0\] must be an object/);
    assert.throws(
      () => classifyEvidence(evidence("unknown")),
      /classification is not supported/,
    );
    const missingSource = evidence();
    missingSource[0] = { ...missingSource[0], source: "" };
    assert.throws(() => classifyEvidence(missingSource), /source must be a non-empty string/);
  });
});

describe("candidate planning", () => {
  test("uses exactly one project-code prefix and quarantine path", () => {
    const plan = buildCandidate(validInput(), { now: () => "2026-07-18T12:00:00.000Z" });
    assert.equal(plan.eligible, true);
    assert.equal(plan.candidatePath, "projects/streeling/.opencode/skill-candidates/stg-release-evidence");
    assert.equal(
      candidateRelativePath({ project: "streeling", name: "stg-release-evidence" }),
      plan.candidatePath,
    );
    assert.equal(plan.metadata.name, "stg-release-evidence");
    assert.equal(plan.metadata.generatedAt, "2026-07-18T12:00:00.000Z");
    assert.equal(plan.metadata.status, "quarantined");
    assert.equal(plan.metadata.discoverable, false);
    assert.equal(plan.metadata.capability, "release-evidence");
    assert.deepEqual(plan.files, ["candidate.json", "PROPOSAL.md"]);
    assert.equal(plan.files.includes("SKILL.md"), false);
  });

  test("records permission review and manual promotion metadata", () => {
    const plan = buildCandidate(validInput());
    assert.match(plan.metadata.generatedAt, /^\d{4}-\d{2}-\d{2}T/);
    assert.deepEqual(plan.metadata.permissions.requested, {
      read: [".github/gitflow/**"],
      write: ["docs/evidence/**"],
      bash: ["node --test *"],
    });
    assert.deepEqual(plan.metadata.permissions.forbidden, [
      ".git/**",
      "**/.env*",
      "release and deployment commands",
    ]);
    assert.equal(plan.metadata.permissions.reviewRequired, true);
    assert.equal(plan.metadata.permissions.reviewStatus, "pending");
    assert.deepEqual(plan.metadata.review, {
      status: "pending",
      checks: {
        owner: "pending",
        scope: "pending",
        triggers: "pending",
        nonTriggers: "pending",
        examples: "pending",
        validation: "pending",
        permissions: "pending",
        security: "pending",
        pullRequest: "pending",
        ci: "pending",
      },
      sensitiveContent: {
        status: "passed",
        secretMaterialStored: false,
      },
    });
    assert.deepEqual(plan.metadata.promotion, {
      automatic: false,
      ownerReviewRequired: true,
      permissionReviewRequired: true,
      securityReviewRequired: true,
      pullRequestRequired: true,
      ciRequired: true,
    });
  });

  test("routes non-contextual classifications without creating candidate plans", () => {
    const expected = new Map([
      ["policy", "company policy"],
      ["playbook", "role playbook"],
      ["reference", "reference material"],
      ["script/CI", "tested automation"],
      ["temporary instruction", "bounded work item"],
    ]);
    for (const [classification, phrase] of expected) {
      const plan = buildCandidate(validInput(classification));
      assert.equal(plan.eligible, false);
      assert.equal(plan.candidatePath, null);
      assert.deepEqual(plan.files, []);
      assert.match(plan.disposition, new RegExp(phrase));
    }
  });

  test("rejects invalid identity and incomplete proposal metadata", () => {
    assert.throws(() => buildCandidate(null), /input must be an object/);
    assert.throws(() => buildCandidate({ ...validInput(), project: "../streeling" }), /project has an invalid format/);
    assert.throws(() => buildCandidate({ ...validInput(), projectCode: "STG" }), /projectCode has an invalid format/);
    assert.throws(() => buildCandidate({ ...validInput(), capability: "stg-release" }), /must not repeat/);
    assert.throws(() => buildCandidate({ ...validInput(), capability: "release_evidence" }), /capability has an invalid format/);
    assert.throws(() => buildCandidate({ ...validInput(), owner: null }), /owner must be a non-empty string/);
    assert.throws(() => buildCandidate({ ...validInput(), triggers: [] }), /triggers must be a non-empty string array/);
    assert.throws(() => buildCandidate({ ...validInput(), examples: [""] }), /examples\[0\]/);
    assert.throws(() => buildCandidate({ ...validInput(), validation: null }), /validation must be an object/);
    assert.throws(() => buildCandidate({ ...validInput(), permissions: null }), /permissions must be an object/);
    assert.throws(() => buildCandidate(validInput(), { now: () => "not-a-timestamp" }), /ISO-8601/);
    assert.throws(
      () => candidateRelativePath({ project: "../streeling", name: "stg-release-evidence" }),
      /identity.project has an invalid format/,
    );
  });

  test("rejects secret-bearing structured evidence instead of storing it", () => {
    assert.throws(
      () => buildCandidate({ ...validInput(), scope: "Use api_key=actual-secret-value" }),
      /secret material/i,
    );
    assert.throws(
      () => buildCandidate({ ...validInput(), accessToken: "actual-secret-value" }),
      /secret material/i,
    );
    const cyclicInput = validInput();
    cyclicInput.cycle = cyclicInput;
    assert.throws(() => buildCandidate(cyclicInput), /must be acyclic/);
  });
});

describe("quarantine generation", () => {
  test("writes only non-discoverable proposal and metadata files", async () => {
    const workspace = await temporaryWorkspace();
    const result = await generateCandidate(validInput(), {
      workspaceRoot: workspace,
      now: () => "2026-07-18T12:00:00.000Z",
    });
    const names = (await readdir(result.destination)).sort();
    assert.deepEqual(names, ["PROPOSAL.md", "candidate.json"]);
    assert.equal(names.includes("SKILL.md"), false);

    const metadata = JSON.parse(await readFile(join(result.destination, "candidate.json"), "utf8"));
    assert.equal(metadata.discoverable, false);
    assert.equal(metadata.name, "stg-release-evidence");
    assert.equal(metadata.review.sensitiveContent.secretMaterialStored, false);
    assert.match(await readFile(join(result.destination, "PROPOSAL.md"), "utf8"), /not an active skill/i);
    assert.equal((await stat(join(result.destination, "candidate.json"))).mode & 0o077, 0);
    assert.equal((await stat(join(result.destination, "PROPOSAL.md"))).mode & 0o077, 0);
  });

  test("dry-run and non-contextual evidence do not write", async () => {
    const workspace = await temporaryWorkspace();
    const dryRun = await generateCandidate(validInput(), { workspaceRoot: workspace, dryRun: true });
    const policy = await generateCandidate(validInput("policy"), { workspaceRoot: workspace });
    assert.equal(dryRun.eligible, true);
    assert.equal(policy.eligible, false);
    await assert.rejects(() => stat(join(workspace, dryRun.candidatePath)), /ENOENT/);
  });

  test("refuses an active entrypoint without writing candidate artifacts", async () => {
    const workspace = await temporaryWorkspace();
    const plan = buildCandidate(validInput());
    const destination = join(workspace, plan.candidatePath);
    await mkdir(destination, { recursive: true });
    await writeFile(join(destination, "SKILL.md"), "forbidden", "utf8");
    await assert.rejects(() => writeCandidate(plan, workspace), /active skill entrypoint/);
    assert.deepEqual(await readdir(destination), ["SKILL.md"]);
  });

  test("refuses ineligible, non-canonical, and escaping destinations", async () => {
    const container = await temporaryWorkspace();
    const workspace = join(container, "workspace");
    await mkdir(workspace);
    const plan = buildCandidate(validInput());
    await assert.rejects(() => writeCandidate({ eligible: false }, workspace), /eligible contextual skill/);
    await assert.rejects(
      () => writeCandidate({ ...plan, candidatePath: ".." }, workspace),
      /escapes the workspace/,
    );
    await assert.rejects(
      () => writeCandidate({ ...plan, candidatePath: "." }, workspace),
      /escapes the workspace/,
    );
    await assert.rejects(
      () =>
        writeCandidate(
          {
            ...plan,
            candidatePath: "projects/streeling/.opencode/skills/stg-release-evidence",
          },
          workspace,
        ),
      /canonical quarantine path/,
    );
    await assert.rejects(() => stat(join(container, "candidate.json")), /ENOENT/);
    await assert.rejects(() => stat(join(workspace, "candidate.json")), /ENOENT/);
  });

  test("refuses tampered quarantine and file metadata", async () => {
    const workspace = await temporaryWorkspace();
    const plan = buildCandidate(validInput());
    const invalidPlans = [
      { ...plan, classification: "policy" },
      { ...plan, metadata: { ...plan.metadata, classification: "policy" } },
      { ...plan, metadata: { ...plan.metadata, status: "active" } },
      { ...plan, metadata: { ...plan.metadata, discoverable: true } },
      { ...plan, metadata: { ...plan.metadata, name: "stg-other" } },
    ];
    for (const invalidPlan of invalidPlans) {
      await assert.rejects(() => writeCandidate(invalidPlan, workspace), /quarantined contextual skill/);
    }
    await assert.rejects(
      () => writeCandidate({ ...plan, files: ["candidate.json", "SKILL.md"] }, workspace),
      /quarantine metadata and proposal/,
    );
    await assert.rejects(
      () => writeCandidate({ ...plan, files: ["PROPOSAL.md", "other.json"] }, workspace),
      /quarantine metadata and proposal/,
    );
  });

  test("refuses symlink traversal before creating data outside the workspace", async () => {
    const workspace = await temporaryWorkspace();
    const outside = await temporaryWorkspace();
    await symlink(outside, join(workspace, "projects"), "dir");

    await assert.rejects(
      () => writeCandidate(buildCandidate(validInput()), workspace),
      /symbolic link/,
    );
    assert.deepEqual(await readdir(outside), []);
  });

  test("refuses non-directory path components", async () => {
    const workspace = await temporaryWorkspace();
    const plan = buildCandidate(validInput());
    await mkdir(join(workspace, "projects"), { recursive: true });
    await writeFile(join(workspace, "projects", "streeling"), "not-a-directory", "utf8");
    await assert.rejects(() => writeCandidate(plan, workspace), /not a directory/);
  });

  test("cleans temporary output after an atomic write failure", async () => {
    const workspace = await temporaryWorkspace();
    const plan = buildCandidate(validInput());
    const destination = join(workspace, plan.candidatePath);
    await mkdir(join(destination, "candidate.json"), { recursive: true });

    await assert.rejects(() => writeCandidate(plan, workspace), /EISDIR|ENOTEMPTY/);
    assert.deepEqual(await readdir(destination), ["candidate.json"]);
  });
});

describe("command-line interface", () => {
  test("prints help for both help flags", async () => {
    for (const flag of ["--help", "-h"]) {
      const output = captureIo();
      assert.equal(await runCli([flag], output.io), 0);
      assert.match(output.lines[0], /Usage:/);
    }
  });

  test("reads structured JSON and prints a dry-run plan", async () => {
    const workspace = await temporaryWorkspace();
    const inputPath = join(workspace, "evidence.json");
    await writeFile(inputPath, JSON.stringify(validInput()), "utf8");
    const output = captureIo();
    assert.equal(
      await runCli(["--input", inputPath, "--workspace", workspace, "--dry-run"], output.io),
      0,
    );
    assert.equal(JSON.parse(output.lines[0]).eligible, true);
  });

  test("writes a quarantined proposal when execution is requested", async () => {
    const workspace = await temporaryWorkspace();
    const inputPath = join(workspace, "evidence.json");
    await writeFile(inputPath, JSON.stringify(validInput()), "utf8");
    const output = captureIo();

    assert.equal(await runCli(["--input", inputPath, "--workspace", workspace], output.io), 0);
    const result = JSON.parse(output.lines[0]);
    assert.deepEqual((await readdir(result.destination)).sort(), ["PROPOSAL.md", "candidate.json"]);
  });

  test("rejects missing, unknown, unreadable, and invalid inputs", async () => {
    await assert.rejects(() => runCli([]), /--input is required/);
    await assert.rejects(() => runCli(["--unknown"]), /Unknown argument/);
    await assert.rejects(() => runCli(["--input", "--dry-run"]), /requires a value/);
    await assert.rejects(() => runCli(["--workspace"]), /requires a value/);
    const workspace = await temporaryWorkspace();
    await assert.rejects(
      () => runCli(["--input", join(workspace, "missing.json")]),
      /Unable to read input/,
    );
    const invalidPath = join(workspace, "invalid.json");
    await writeFile(invalidPath, "{invalid", "utf8");
    await assert.rejects(() => runCli(["--input", invalidPath]), /Input is not valid JSON/);
  });
});
