#!/usr/bin/env node
/**
 * @file scripts/check.js
 * @description
 * `npm run check`, the one local gate, which must pass before every
 * commit and every push. Every check but code-fuzzing runs even after
 * one fails. Code-fuzzing runs last, and only once every test has passed:
 * with a test failing, the gate fails anyway, and it's the slowest stage.
 * A summary at the end lists each check that ran, with its result. It
 * runs:
 *
 * - the lint, format, dead-code and security checks of scripts/_gate-stages.js
 * - the audit of the shipped dependencies
 * - the check of the zizmor release the lint runs, against the SHA-256
 *   crypto-price-fetchers pins for each of its archives
 * - a saved audit report of every dependency, dev tools included
 * - the shipped-settings tests, then the rest of the suite with coverage
 * - the coverage verdict of scripts/_coverage.js
 * - once the tests pass, code-fuzzing, in scripts/_code-fuzzing.js, which
 *   makes small changes to the features' code in memory, and proves the
 *   tests catch each
 *
 * Like every script, it stops on a Node.js older than the one `engines`
 * in package.json names. Reports go to tmp/check/, which is disposable.
 * Run it with `--help` for its usage and exit codes.
 */

import fs from "node:fs";
import path from "node:path";
import { coverageVerdict, parseLcov } from "./_coverage.js";
import {
  auditFullReportStage,
  auditShippedStage,
  auditZizmorStage,
  lintStages,
} from "./_gate-stages.js";
import { installedFiles, moduleFiles } from "./_project-files.js";
import { printSummary, runStages } from "./_run-stages.js";
import { removeLeftoverTestTempFolders } from "./_test-temp-folders.js";
import {
  listTestFiles,
  splitConfigValueTests,
  TEST_TIMEOUT,
} from "./_test-files.js";
import {
  projectRoot,
  requireMinNode,
  runCaptured,
  runInherited,
  scriptProgram,
} from "./_tools.js";
import { COVERAGE_TARGETS } from "./lint-targets.js";

/** The minimum share of all measured lines the tests must cover. */
const MIN_LINE_PERCENT = 80;

/** The share each high-risk file needs, for lines and for branches. */
const HIGH_RISK_PERCENT = 95;

/**
 * Files held to HIGH_RISK_PERCENT each, as paths from the project's root:
 * the ones whose failure would hurt the validator, leak an api key, or
 * move the wrong amount of XNT. They are:
 *
 * - the key check nginx runs, and nginx's configuration, which also
 *   hides the key in nginx's logs
 * - the text of the files the tool installs into nginx, systemd and apt
 * - the trust in nginx.org's signing key, with the reading of the key
 *   files apt already has
 * - the key's making, its hash in nginx's list, the encryption of its
 *   record, and the output that hides it
 * - the lock that keeps a removed key from coming back through another
 *   key command's write
 * - the edits to the validator's start script
 * - apply's record of what it changed, and undo-apply, which puts back
 *   only what the record says
 * - the harvest's reads of the vote account, the amount it can give, the
 *   check of the amount and the addresses, the withdrawal it starts, and
 *   the settings file it saves
 * - the search for the solana CLI, with its check of a minimum version,
 *   and its install, which picks the release, downloads Anza's installer
 *   and runs it
 * @type {string[]}
 */
const HIGH_RISK_FILES = [
  "x1-validator-private-rpc/src/njs/x1-validator-private-rpc.js",
  "x1-validator-private-rpc/src/cli/render-nginx.js",
  "x1-validator-private-rpc/src/lib/render-host-files.js",
  "x1-validator-private-rpc/src/lib/nginx-repo.js",
  "x1-validator-private-rpc/src/lib/nginx-org.js",
  "x1-validator-private-rpc/src/lib/api-key.js",
  "x1-validator-private-rpc/src/lib/key-hash-map.js",
  "x1-validator-private-rpc/src/cli/hashed-api-keys.js",
  "x1-validator-private-rpc/src/cli/folder-lock.js",
  "x1-validator-private-rpc/src/cli/log.js",
  "x1-validator-private-rpc/src/cli/start-script.js",
  "x1-validator-private-rpc/src/cli/turn-private-rpc.js",
  "x1-validator-private-rpc/src/cli/what-apply-changed.js",
  "x1-validator-private-rpc/src/cli/undo-apply.js",
  "x1-validator-harvest-earnings/src/lib/harvestable.js",
  "x1-validator-harvest-earnings/src/lib/rpc.js",
  "x1-validator-harvest-earnings/src/lib/xnt.js",
  "x1-validator-harvest-earnings/src/lib/address.js",
  "x1-validator-harvest-earnings/src/cli/amount.js",
  "x1-validator-harvest-earnings/src/cli/harvest.js",
  "x1-validator-harvest-earnings/src/cli/save-settings.js",
  "util/detect-solana-cli/detect.js",
  "util/install-solana-cli/install.js",
];

/** Where the gate writes its reports, relative to the project's root. */
const REPORT_DIR = path.join("tmp", "check");

/** The coverage verdict's stage, which isn't a run of the tests. */
const COVERAGE_STAGE = "Coverage";

/**
 * Runs one group of tests as a stage of its own. An empty group passes
 * without running: `node --test` with no files would search for tests
 * by itself.
 * @param {string} name  The stage's name.
 * @param {string[]} files  The test files.
 * @param {string[]} options  Extra options for the test runner.
 * @returns {import("./_run-stages.js").StageResult}
 */
function runTestGroup(name, files, options) {
  console.log(`\n── ${name} ──`);
  if (files.length === 0) {
    console.log("No tests in this group.");
    return { name, passed: true };
  }
  const status = runInherited(process.execPath, [
    "--test",
    TEST_TIMEOUT,
    ...options,
    ...files,
  ]);
  return { name, passed: status === 0 };
}

/**
 * Builds the test runner's coverage options: measure the validator's
 * code alone, print the usual report, and write an lcov report too.
 * @param {string} lcovPath  Where the lcov report goes.
 * @returns {string[]}
 */
function coverageOptions(lcovPath) {
  return [
    "--experimental-test-coverage",
    ...COVERAGE_TARGETS.map((glob) => `--test-coverage-include=${glob}`),
    "--test-reporter=spec",
    "--test-reporter-destination=stdout",
    "--test-reporter=lcov",
    `--test-reporter-destination=${lcovPath}`,
  ];
}

/**
 * Judges the lcov report and prints the result.
 * @param {string} root  The project's root.
 * @param {string} lcovPath  The lcov report.
 * @returns {import("./_run-stages.js").StageResult}
 */
function judgeCoverage(root, lcovPath) {
  const name = COVERAGE_STAGE;
  console.log(`\n── ${name} ──`);
  if (!fs.existsSync(lcovPath)) {
    console.error("The test run wrote no coverage report.");
    return { name, passed: false };
  }
  const lcov = fs.readFileSync(lcovPath, "utf8");
  const records = parseLcov(lcov);
  const expectedFiles = [...moduleFiles(root), ...installedFiles(root)];
  const verdict = coverageVerdict(records, {
    minLinePercent: MIN_LINE_PERCENT,
    highRiskFiles: HIGH_RISK_FILES,
    highRiskPercent: HIGH_RISK_PERCENT,
    expectedFiles,
  });
  console.log(`Line coverage: ${verdict.linePercent.toFixed(2)}%`);
  for (const problem of verdict.problems) {
    console.error(problem);
  }
  return { name, passed: verdict.ok };
}

/**
 * Runs the shipped-settings tests, then the rest of the suite with
 * coverage, then judges the coverage.
 * @param {string} root  The project's root.
 * @returns {import("./_run-stages.js").StageResult[]}
 */
function runTests(root) {
  const { configValues, others } = splitConfigValueTests(listTestFiles(root));
  const lcovPath = path.join(root, REPORT_DIR, "lcov.info");
  fs.rmSync(lcovPath, { force: true });
  return [
    runTestGroup("Tests (shipped settings)", configValues, []),
    runTestGroup("Tests", others, coverageOptions(lcovPath)),
    judgeCoverage(root, lcovPath),
  ];
}

/**
 * Runs code-fuzzing, once the tests have passed: with a test failing, the
 * gate fails anyway, and it's the slowest stage.
 * @param {import("./_run-stages.js").StageResult[]} testResults  The
 *   tests' results, with coverage's verdict.
 * @returns {import("./_run-stages.js").StageResult[]}
 */
function runCodeFuzzing(testResults) {
  const name = "Code-fuzzing";
  const testsPassed = testResults
    .filter((result) => result.name !== COVERAGE_STAGE)
    .every((result) => result.passed === true);
  if (testsPassed === false) {
    console.log(`\n── ${name} ──\nNot run, since a test failed.`);
    return [];
  }
  return runStages([
    {
      name,
      command: process.execPath,
      args: ["scripts/check-code-fuzzing.js"],
    },
  ]);
}

/**
 * Audits every dependency, dev tools included, and saves the json report
 * without failing on it: only the shipped dependencies decide the gate.
 * @param {string} root  The project's root.
 * @returns {import("./_run-stages.js").StageResult}
 */
function saveFullAudit(root) {
  const stage = auditFullReportStage();
  console.log(`\n── ${stage.name} ──`);
  const result = runCaptured(stage.command, stage.args);
  const reportPath = path.join(root, REPORT_DIR, "npm-audit-all.json");
  fs.writeFileSync(reportPath, result.stdout);
  console.log(`Saved to ${path.relative(root, reportPath)}.`);
  return { name: stage.name, passed: true };
}

/**
 * Runs the gate and exits with the verdict.
 */
function main() {
  scriptProgram(
    "scripts/check.js",
    "Runs the gate, the checks that must pass before every commit and " +
      "every push: every lint, format, dead-code, security, audit, test and " +
      "coverage check, then, once every test has passed, code-fuzzing, which " +
      "makes small changes to the features' code in memory to check that a " +
      "test fails for each change.",
    {
      examples: ["npm run check", "    Before every commit and every push."],
      exitCodes: ["0  every check passed", "1  at least one check failed"],
    },
  ).parse();
  requireMinNode("scripts/check.js");
  const root = projectRoot();
  fs.mkdirSync(path.join(root, REPORT_DIR), { recursive: true });
  for (const folder of removeLeftoverTestTempFolders()) {
    console.log(`Removed a dead test run's folder: ${folder}`);
  }
  const results = runStages([
    ...lintStages({ fix: false }),
    auditShippedStage(),
    auditZizmorStage(),
  ]);
  results.push(saveFullAudit(root));
  const testResults = runTests(root);
  results.push(...testResults, ...runCodeFuzzing(testResults));
  process.exit(printSummary(results) ? 0 : 1);
}

main();
