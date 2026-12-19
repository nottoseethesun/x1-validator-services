/**
 * @file x1-validator-private-rpc/test/node-version.test.js
 * @description
 * Tests the check each of the feature's programs makes when it starts:
 * that the Node.js running it is the one `engines` in package.json
 * names, or newer. It lets that version and newer through, and refuses
 * an older one, saying how to start the program through nvm. The
 * launcher, which runs the tool on that Node.js, is tested with every
 * feature's in test/launchers.test.js, at the project's root.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { nodeVersionProblem, oldestNode } from "../src/lib/node-version.js";

const PROGRAM = {
  name: "a-program",
  command: "node a/program.js COMMAND",
  note: "",
};

test("the check lets the oldest Node.js and newer through, and refuses an older one", () => {
  const { major, minor } = oldestNode();
  for (const version of [
    `${major}.${minor}.0`,
    `${major}.${minor + 1}.0`,
    `${major + 2}.0.0`,
  ]) {
    assert.equal(nodeVersionProblem(version, PROGRAM), "", version);
  }
  const older = `${major - 1}.99.0`;
  assert.equal(
    nodeVersionProblem(older, PROGRAM),
    `a-program needs Node.js ${major} or newer, and this is Node.js ${older}. ` +
      `If nvm, the Node.js version manager, has no Node.js ${major} yet, add it with: nvm install ${major}. ` +
      `Then, from the project's folder, run it with: nvm exec ${major} ` +
      "node a/program.js COMMAND.",
  );
  const withNote = nodeVersionProblem("20.0.0", {
    ...PROGRAM,
    note: "A sentence more.",
  });
  assert.ok(withNote.endsWith("COMMAND. A sentence more."), withNote);
});
