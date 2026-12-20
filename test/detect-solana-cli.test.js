/**
 * @file test/detect-solana-cli.test.js
 * @description
 * Tests the shared detect-solana-cli tool, on a fake host: the check of
 * a minimum version, which must be a semantic version; the search for
 * the solana CLI on the PATH, then in the folder of Anza's installer,
 * for one at least at the minimum; its true or false answer; and the
 * lines that say what it found. Then tests the tool's help, and its
 * refusal of a minimum that isn't a semantic version, run as a child
 * process.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { oldestNode } from "../x1-validator-private-rpc/src/lib/node-version.js";
import { createFakeHost } from "../x1-validator-private-rpc/test/helpers/fake-host.js";
import {
  cliFolder,
  cliVersionOf,
  detectSolanaCli,
  findSolanaCli,
  foundLines,
  minVersionProblem,
} from "../util/detect-solana-cli/detect.js";
import { optionGaps } from "./helpers/help-options.js";
import { solanaHost, versionLine } from "./helpers/solana-host.js";

/** The tool's entry point. */
const ENTRY = fileURLToPath(
  new URL("../util/detect-solana-cli/index.js", import.meta.url),
);

/**
 * Gives the full path of the CLI in the installer's folder.
 * @param {object} host  The host.
 * @returns {string}
 */
function inFolder(host) {
  return path.join(cliFolder(host.homeDir()), "solana");
}

test("a minimum version must be a semantic version, as npm's semver package reads one", () => {
  for (const good of ["2.2.20", "0.0.1", "3.0.0-beta.1", "1.2.3+build.7"]) {
    assert.equal(minVersionProblem(good), "", good);
  }
  for (const bad of ["2.2", "2.x", "stable", "2.2.20.1", "01.2.3", ""]) {
    assert.equal(
      minVersionProblem(bad),
      `${bad} isn't a semantic version, such as 2.2.20.`,
      bad,
    );
  }
});

test("finds the CLI on the PATH first, or else by its full path in the folder of Anza's installer, and finds nothing when it's in neither", () => {
  const onPath = solanaHost({ onPath: "2.2.20", inFolder: "3.0.6" });
  assert.deepEqual(findSolanaCli(onPath), {
    command: "solana",
    version: versionLine("2.2.20"),
    older: [],
  });
  const folderOnly = solanaHost({ inFolder: "3.0.6" });
  assert.deepEqual(findSolanaCli(folderOnly), {
    command: inFolder(folderOnly),
    version: versionLine("3.0.6"),
    older: [],
  });
  assert.deepEqual(findSolanaCli(solanaHost()), {
    command: "",
    version: "",
    older: [],
  });
});

test("given a minimum, skips each CLI older than it, and finds one of that version or newer", () => {
  const host = solanaHost({ onPath: "2.2.19", inFolder: "2.2.20" });
  assert.deepEqual(findSolanaCli(host, "2.2.20"), {
    command: inFolder(host),
    version: versionLine("2.2.20"),
    older: [{ command: "solana", version: versionLine("2.2.19") }],
  });
  assert.deepEqual(findSolanaCli(host, "2.3.0"), {
    command: "",
    version: "",
    older: [
      { command: "solana", version: versionLine("2.2.19") },
      { command: inFolder(host), version: versionLine("2.2.20") },
    ],
  });
  // A pre-release comes before its release, as semver orders them.
  assert.equal(detectSolanaCli(host, "2.2.20-rc.1"), true);
  assert.equal(detectSolanaCli(host, "2.2.21-rc.1"), false);
});

test("answers true or false, and with no minimum, or a null one, takes any version", () => {
  const host = solanaHost({ onPath: "1.18.26" });
  assert.equal(detectSolanaCli(host), true);
  assert.equal(detectSolanaCli(host, ""), true);
  assert.equal(detectSolanaCli(host, null), true);
  assert.equal(detectSolanaCli(host, "1.18.26"), true);
  assert.equal(detectSolanaCli(host, "1.18.27"), false);
  assert.equal(detectSolanaCli(solanaHost()), false);
});

test("throws on a minimum that isn't a semantic version, before it looks for the CLI", () => {
  const host = solanaHost({ onPath: "2.2.20" });
  for (const bad of ["2.2", "latest"]) {
    assert.throws(() => detectSolanaCli(host, bad), {
      message: minVersionProblem(bad),
    });
  }
  assert.deepEqual(host.calls, []);
});

test("a CLI whose version isn't a semantic version never meets a minimum, and one that fails to give its version is an error, not a missing CLI", () => {
  const odd = createFakeHost({
    respond: (call) =>
      call.command === "solana"
        ? { stdout: "solana-cli unknown\n" }
        : { status: 127 },
  });
  assert.equal(cliVersionOf("solana-cli unknown"), "unknown");
  assert.equal(cliVersionOf("solana-cli"), "");
  assert.equal(detectSolanaCli(odd), true);
  assert.equal(detectSolanaCli(odd, "0.0.1"), false);
  const broken = createFakeHost({
    respond: () => ({ status: 1, stderr: "broken" }),
  });
  assert.throws(() => detectSolanaCli(broken), {
    message: "solana --version failed with exit code 1: broken",
  });
});

test("says what it found: each CLI too old, the one it found, or that it found none, with the minimum it looked for", () => {
  const host = solanaHost({ onPath: "2.2.19", inFolder: "2.2.20" });
  const home = host.homeDir();
  assert.deepEqual(foundLines(findSolanaCli(host, "2.2.20"), "2.2.20", home), [
    `Found the solana CLI, as solana, but it isn't 2.2.20 or newer: ${versionLine("2.2.19")}`,
    `Found the solana CLI, as ${inFolder(host)}: ${versionLine("2.2.20")}`,
  ]);
  assert.deepEqual(foundLines(findSolanaCli(host, "3.0.0"), "3.0.0", home), [
    `Found the solana CLI, as solana, but it isn't 3.0.0 or newer: ${versionLine("2.2.19")}`,
    `Found the solana CLI, as ${inFolder(host)}, but it isn't 3.0.0 or newer: ${versionLine("2.2.20")}`,
    `Found no solana CLI of version 3.0.0 or newer on the PATH, or in ${cliFolder(home)}.`,
  ]);
  assert.deepEqual(foundLines(findSolanaCli(solanaHost()), "", home), [
    `Found no solana CLI on the PATH, or in ${cliFolder(home)}.`,
  ]);
});

test("the tool's help says what it answers, gives an example of each use and its exit codes, and lists no option that no example uses", () => {
  const help = spawnSync(process.execPath, [ENTRY, "--help"], {
    encoding: "utf8",
  });
  assert.equal(help.status, 0, help.stderr);
  assert.ok(help.stdout.startsWith("Says whether the solana CLI"));
  const project = path.dirname(path.dirname(path.dirname(ENTRY)));
  const command = `nvm exec ${oldestNode().major} node ${path.relative(project, ENTRY)}`;
  assert.ok(help.stdout.includes(`\nUsage: ${command} [options]\n`));
  assert.ok(help.stdout.includes(`\n  ${command}\n`));
  assert.ok(help.stdout.includes(`\n  ${command} --min-version 2.2.20\n`));
  assert.ok(help.stdout.includes("\nExit codes:\n"));
  assert.deepEqual(optionGaps(help.stdout), []);
});

test("the tool refuses a minimum that isn't a semantic version, with exit code 1 and the reason, and prints no answer", () => {
  const run = spawnSync(process.execPath, [ENTRY, "--min-version", "2.x"], {
    encoding: "utf8",
  });
  assert.equal(run.status, 1);
  assert.ok(run.stderr.includes(minVersionProblem("2.x")), run.stderr);
  assert.equal(run.stdout, "");
});
