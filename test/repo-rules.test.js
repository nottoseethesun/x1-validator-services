/**
 * @file test/repo-rules.test.js
 * @description
 * Tests the project rules that live in configuration rather than code,
 * so a change to a configuration file can't quietly drop one: the
 * pre-commit hook runs the lint and nothing else, git ignores the files
 * that hold secrets, an operator's own settings, or disposable output,
 * every json config file's name ends in config.json, the main lint fails
 * imports
 * that don't resolve, and the security pass turns on every security
 * rule that eslint-security.config.js doesn't turn off with a reason. It
 * also tests that the project has one minimum Node.js version, the one
 * `engines` in package.json names: the scripts accept it and newer, every
 * file that gives a minimum gives that one, and no file names an older
 * major but `x1console`'s 20. And it tests how the packages are installed:
 * each from npm's registry, by a range of versions, none from git or a
 * url, which npm 12 refuses; crypto-price-fetchers as a development
 * package alone, so a validator never installs it; and no package with an
 * install script, so package.json allows none.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import securityPlugin from "eslint-plugin-security";
import mainConfig from "../eslint.config.js";
import securityConfig, {
  DISABLED_SECURITY_RULES,
} from "../eslint-security.config.js";
import { projectRoot } from "../scripts/_tools.js";
import {
  FEATURES,
  JS_TARGETS,
  SECURITY_TARGETS,
} from "../scripts/lint-targets.js";
import { settingsFiles } from "../x1-validator-harvest-earnings/src/lib/settings.js";
import { featurePaths } from "../x1-validator-private-rpc/src/cli/feature-paths.js";
import { overrideFilePath } from "../x1-validator-private-rpc/src/lib/settings.js";
import {
  meetsOldestNode,
  oldestNode,
  oldestNodeText,
} from "../x1-validator-private-rpc/src/lib/node-version.js";

/**
 * Reads a json file in the project's root.
 * @param {string} name  The file's name, such as `package.json`.
 * @returns {object} What the file holds.
 */
function rootJson(name) {
  return JSON.parse(readFileSync(path.join(projectRoot(), name), "utf8"));
}

test("the pre-commit hook runs the lint and nothing else", () => {
  const hookUrl = new URL("../.husky/pre-commit", import.meta.url);
  assert.equal(readFileSync(hookUrl, "utf8"), "npm run lint\n");
});

test("git ignores secrets, private notes and disposable output", () => {
  const paths = featurePaths();
  const featureFiles = [
    paths.envPath,
    paths.statePath,
    paths.whatApplyChangedPath,
    paths.alertStatePath,
    paths.ensureLogPath,
    paths.lockPath,
    overrideFilePath(),
    settingsFiles().overridePath,
  ].map((filePath) => path.relative(projectRoot(), filePath));
  for (const file of [
    ...featureFiles,
    "tmp/check/lcov.info",
    "docs/claude/memory/private/owner-machine.md",
    "node_modules/commander/package.json",
  ]) {
    const result = spawnSync("git", ["check-ignore", "--quiet", file], {
      cwd: projectRoot(),
    });
    assert.equal(result.status, 0, `${file} must be ignored`);
  }
});

test("every json config file's name ends in config.json: each feature's shipped settings, its example and the operator's file", () => {
  for (const feature of FEATURES) {
    const folder = path.join(
      projectRoot(),
      feature,
      "app-config",
      "app-defaults-for-user-configurable",
    );
    // A settings file names its schema in $schema. A schema names
    // json-schema.org's instead, and apply's dictionary names none: they
    // describe settings rather than hold them.
    const configFiles = readdirSync(folder).filter(
      (name) =>
        name.endsWith(".json") &&
        String(
          JSON.parse(readFileSync(path.join(folder, name), "utf8")).$schema,
        ).endsWith(".schema.json"),
    );
    assert.notEqual(configFiles.length, 0, feature);
    for (const name of configFiles) {
      assert.ok(name.endsWith("config.json"), `${feature}: ${name}`);
    }
  }
  for (const overridePath of [
    overrideFilePath(),
    settingsFiles().overridePath,
  ]) {
    assert.ok(overridePath.endsWith("config.json"), overridePath);
  }
});

test("the main lint fails an import that doesn't resolve", () => {
  const block = mainConfig.find((entry) => entry.files === JS_TARGETS);
  assert.equal(block.rules["n/no-missing-import"], "error");
});

test("the security pass turns on every security rule not listed with a reason", () => {
  const block = securityConfig.find(
    (entry) => entry.files === SECURITY_TARGETS,
  );
  for (const name of Object.keys(securityPlugin.rules)) {
    const reason = DISABLED_SECURITY_RULES[name] ?? "";
    const expected = reason === "" ? "warn" : "off";
    assert.equal(block.rules[`security/${name}`], expected, name);
  }
  for (const [name, reason] of Object.entries(DISABLED_SECURITY_RULES)) {
    assert.ok(Object.hasOwn(securityPlugin.rules, name), `${name} exists`);
    assert.ok(reason.length > 0, `${name} has a reason`);
  }
});

test("the scripts' check accepts the oldest Node.js and newer, and nothing older", () => {
  const { major, minor } = oldestNode();
  assert.equal(meetsOldestNode(`${major}.${minor}.0`), true);
  assert.equal(meetsOldestNode(`${major}.${minor + 1}.0`), true);
  assert.equal(meetsOldestNode(`${major + 2}.0.0`), true);
  assert.equal(meetsOldestNode(`${major - 1}.99.0`), false);
  assert.equal(meetsOldestNode("20.0.0"), false);
});

test("every file gives the oldest Node.js as the minimum, and names no older major but x1console's 20", () => {
  const listed = spawnSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard"],
    { cwd: projectRoot(), encoding: "utf8" },
  );
  const files = listed.stdout
    .split("\n")
    .filter((file) => /\.(md|js|json|yml)$/.test(file))
    .filter((file) => file !== "package-lock.json")
    .filter((file) => existsSync(path.join(projectRoot(), file)));
  assert.ok(files.includes("CLAUDE.md"));
  const oldestMajor = oldestNode().major;
  const minimum = `Node.js ${oldestNodeText()} or newer`;
  for (const file of files) {
    const text = readFileSync(path.join(projectRoot(), file), "utf8");
    for (const [named, major] of text.matchAll(/Node\.js (\d+)[.\d]*/g)) {
      const value = Number(major);
      assert.ok(value === 20 || value >= oldestMajor, `${file}: ${named}`);
    }
    for (const [named] of text.matchAll(/Node\.js \d[.\d]* or newer/g)) {
      assert.equal(named, minimum, file);
    }
  }
});

test("every package comes from npm's registry, by a range of versions, and none from git or a url, which npm 12 refuses", () => {
  const manifest = rootJson("package.json");
  for (const group of ["dependencies", "devDependencies"]) {
    for (const [name, spec] of Object.entries(manifest[group])) {
      assert.doesNotMatch(
        spec,
        /^(?:github:|gitlab:|bitbucket:|git\+|git:|git@|https?:|file:)|^[\w.-]+\/[\w.-]+/,
        `${group}: ${name} is ${spec}`,
      );
    }
  }
  const lock = rootJson("package-lock.json");
  for (const [where, entry] of Object.entries(lock.packages)) {
    if (where !== "" && entry.resolved !== undefined) {
      assert.match(entry.resolved, /^https:\/\/registry\.npmjs\.org\//, where);
    }
  }
});

test("crypto-price-fetchers is a development package alone, by a range from 2.2.0, so a validator never installs it", () => {
  const { dependencies, devDependencies } = rootJson("package.json");
  assert.equal(Object.hasOwn(dependencies, "crypto-price-fetchers"), false);
  assert.match(
    devDependencies["crypto-price-fetchers"],
    /^\^2\.(?:[2-9]|\d{2,})\.\d+$/,
  );
});

test("no package the project installs has an install script, so package.json allows none", () => {
  const withScripts = Object.entries(rootJson("package-lock.json").packages)
    .filter(([, entry]) => entry.hasInstallScript === true)
    .map(([where]) => where);
  assert.deepEqual(withScripts, []);
  assert.equal(Object.hasOwn(rootJson("package.json"), "allowScripts"), false);
});
