#!/usr/bin/env node
/**
 * @file x1-validator-harvest-earnings/src/cli.js
 * @description
 * The command-line entry point of x1-validator-harvest-earnings, and the
 * only file in the tool that runs anything as it loads. It checks that
 * the Node.js running it is one the project supports, then hands the
 * process's arguments to the program that src/cli/program.js builds.
 */

import {
  nodeVersionProblem,
  oldestNode,
} from "../../x1-validator-private-rpc/src/lib/node-version.js";
import { runProgram } from "./cli/program.js";

const problem = nodeVersionProblem(process.versions.node, {
  name: "x1-validator-harvest-earnings",
  command: "node x1-validator-harvest-earnings/src/cli.js COMMAND",
  note:
    "To type the tool's name instead, link its launcher, " +
    "x1-validator-harvest-earnings/bin/x1-validator-harvest-earnings, " +
    "into ~/.local/bin, as the README's Run section shows. The launcher " +
    `is a script that runs the tool on Node.js ${oldestNode().major}.`,
});
if (problem === "") {
  await runProgram(process.argv);
} else {
  console.error(problem);
  process.exitCode = 1;
}
