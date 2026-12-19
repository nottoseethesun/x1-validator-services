/**
 * @file x1-validator-harvest-earnings/test/settings.config-values.test.js
 * @description
 * Tests the shipped settings: the shipped defaults pass their schema,
 * the example file passes every rule but the two addresses it leaves for
 * the operator to fill in, the shipped file holds exactly the settings
 * the schema requires, and every setting has the title and description
 * its question shows. A wrong shipped value would break whatever reads
 * it. The gate runs these tests before every other test, so they name
 * the cause.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { settingsProblems } from "../../x1-validator-private-rpc/src/lib/settings.js";
import { settingsFiles } from "../src/lib/settings.js";

/**
 * Reads a shipped json file.
 * @param {string} name  The file's name.
 * @returns {object}
 */
function shipped(name) {
  const folder = path.dirname(settingsFiles().defaultsPath);
  return JSON.parse(fs.readFileSync(path.join(folder, name), "utf8"));
}

test("the shipped defaults pass their schema", () => {
  assert.deepEqual(
    settingsProblems(
      shipped("harvest-earnings.schema.json"),
      shipped("harvest-earnings.config.json"),
      "(shipped)",
    ),
    [],
  );
});

test("the example file, merged over the shipped defaults, fails only on the two addresses it leaves for the operator", () => {
  const problems = settingsProblems(
    shipped("harvest-earnings.schema.json"),
    {
      ...shipped("harvest-earnings.config.json"),
      ...shipped("harvest-earnings.example.config.json"),
    },
    "(example)",
  );
  assert.deepEqual(
    problems.map((problem) => problem.split(":")[0]),
    ["voteAccount", "recipient"],
  );
});

test("the shipped file holds exactly the settings the schema requires", () => {
  const names = Object.keys(shipped("harvest-earnings.config.json"));
  assert.deepEqual(
    names.filter((name) => name !== "$schema").sort(),
    [...shipped("harvest-earnings.schema.json").required].sort(),
  );
});

test("every setting has a title and a description, which its question shows", () => {
  const { properties } = shipped("harvest-earnings.schema.json");
  for (const [name, rule] of Object.entries(properties)) {
    if (name !== "$schema") {
      assert.equal(typeof rule.title, "string", name);
      assert.equal(typeof rule.description, "string", name);
    }
  }
});
