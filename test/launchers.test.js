/**
 * @file test/launchers.test.js
 * @description
 * Tests each feature's launcher, the script its README links into
 * ~/.local/bin, run through such a link. The launcher runs the feature's
 * tool on the newest release nvm holds of the Node.js major `engines` in
 * package.json names, and says how to add the major when nvm holds none
 * of it. Every feature's launcher is the same script, which finds its
 * feature from its own place, so a fix to one reaches all of them.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { oldestNode } from "../x1-validator-private-rpc/src/lib/node-version.js";
import { FEATURES } from "../scripts/lint-targets.js";
import { makeTestTempFolder } from "../scripts/_test-temp-folders.js";
import { projectRoot } from "../scripts/_tools.js";

/**
 * Finds a feature's launcher.
 * @param {string} feature  The feature's folder.
 * @returns {string}
 */
function launcherOf(feature) {
  return path.join(projectRoot(), feature, "bin", feature);
}

/**
 * Links a launcher into a folder of its own, as the README links it into
 * ~/.local/bin, since the operator runs it through that link.
 * @param {string} feature  The feature's folder.
 * @returns {string} The link.
 */
function linkedLauncher(feature) {
  const link = path.join(makeTestTempFolder("launcher-link"), "a-tool");
  fs.symlinkSync(launcherOf(feature), link);
  return link;
}

/**
 * Makes a stand-in for nvm's folder, holding the given Node.js releases.
 * Each release's node prints the arguments it was started with.
 * @param {string[]} versions  The releases, such as "v24.9.0".
 * @returns {string} The folder.
 */
function fakeNvm(versions) {
  const nvmDir = makeTestTempFolder("launcher");
  for (const version of versions) {
    const bin = path.join(nvmDir, "versions", "node", version, "bin");
    fs.mkdirSync(bin, { recursive: true });
    fs.writeFileSync(path.join(bin, "node"), '#!/bin/sh\necho "$0" "$@"\n', {
      mode: 0o755,
    });
  }
  return nvmDir;
}

test("every feature has a launcher, and each is the same script", () => {
  const scripts = FEATURES.map((feature) =>
    fs.readFileSync(launcherOf(feature), "utf8"),
  );
  for (const script of scripts) {
    assert.equal(script, scripts[0]);
  }
});

test("each launcher runs its feature's tool on the newest release nvm holds of the major engines names", () => {
  const { major } = oldestNode();
  const newest = `v${major}.10.0`;
  const nvmDir = fakeNvm([
    `v${major}.9.0`,
    newest,
    `v${major}.2.1`,
    `v${major + 2}.0.0`,
  ]);
  const node = path.join(nvmDir, "versions", "node", newest, "bin", "node");
  for (const feature of FEATURES) {
    const result = spawnSync(linkedLauncher(feature), ["a", "--help"], {
      encoding: "utf8",
      env: { ...process.env, NVM_DIR: nvmDir },
    });
    assert.equal(result.status, 0, result.stderr);
    const cli = fs.realpathSync(
      path.join(projectRoot(), feature, "src", "cli.js"),
    );
    assert.equal(result.stdout, `${node} ${cli} a --help\n`);
  }
});

test("each launcher names its feature, and says how to add the major, when nvm holds none of it", () => {
  const { major } = oldestNode();
  const nvmDir = fakeNvm([`v${major - 2}.0.0`, `v${major + 2}.0.0`]);
  for (const feature of FEATURES) {
    const result = spawnSync(linkedLauncher(feature), ["a"], {
      encoding: "utf8",
      env: { ...process.env, NVM_DIR: nvmDir },
    });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.ok(
      result.stderr.startsWith(`${feature} needs Node.js ${major}`),
      result.stderr,
    );
    assert.ok(result.stderr.includes(`nvm install ${major}\n`), result.stderr);
  }
});
