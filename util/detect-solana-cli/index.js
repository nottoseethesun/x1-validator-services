#!/usr/bin/env node
/**
 * @file util/detect-solana-cli/index.js
 * @description
 * Says whether the solana CLI is on this computer, and, when a minimum
 * version is given, whether it's at least that version: it prints true
 * or false on stdout, and on stderr what it found, through detect.js,
 * which install-solana-cli and x1-validator-harvest-earnings import too.
 * This entry point checks the Node.js running it, reads the command
 * line, and joins them.
 */

import { Command, InvalidArgumentError } from "commander";
import { createHost } from "../../x1-validator-private-rpc/src/lib/host.js";
import {
  nodeHelpNote,
  nodeVersionProblem,
  oldestNode,
  oldestNodeText,
} from "../../x1-validator-private-rpc/src/lib/node-version.js";
import { findSolanaCli, foundLines, minVersionProblem } from "./detect.js";

/** How the tool starts from the project's folder, before nvm's part. */
const COMMAND = "node util/detect-solana-cli/index.js";

const PURPOSE = `Says whether the solana CLI, the command-line program that signs
transactions and sends them to the X1 network, is on this computer: on
the PATH, or in ~/.local/share/solana/install/active_release/bin, where
Anza's installer puts it. It prints true or false on stdout, so a script
can read the answer, and on stderr what it found. Given a minimum
version, it says true only for a CLI of that version or newer.
`;

const EXIT_CODES = `
Exit codes:
  0  it printed the answer, true or false
  1  --min-version isn't a semantic version, or a solana CLI that's
     there failed to give its version, and the reason is printed`;

/**
 * The examples, as the help shows them, before the exit codes.
 * @param {string} start  The command that starts the tool on the
 *   Node.js the project needs.
 * @returns {string}
 */
function examples(start) {
  return `
Examples:
  cd ~/x1-validator-services
  ${start}
      Prints true when any solana CLI is here, and false when none is.
  ${start} --min-version 2.2.20
      Prints true only for a solana CLI of version 2.2.20 or newer.`;
}

/**
 * Reads --min-version, refusing a value that isn't a semantic version.
 * @param {string} value  The value given.
 * @returns {string}
 * @throws {InvalidArgumentError} When it isn't a semantic version.
 */
function parseMinVersion(value) {
  const problem = minVersionProblem(value);
  if (problem !== "") {
    throw new InvalidArgumentError(problem);
  }
  return value;
}

/**
 * Builds the command-line program. Its usage line and examples start the
 * tool through nvm, on the Node.js major that `engines` in package.json
 * names.
 * @returns {Command}
 */
function buildProgram() {
  const start = `nvm exec ${oldestNode().major} ${COMMAND}`;
  return new Command(start)
    .helpOption("-h, --help", "print this help and exit")
    .option(
      "--min-version <semver>",
      "the oldest version that counts, a semantic version such as 2.2.20",
      parseMinVersion,
    )
    .addHelpText(
      "beforeAll",
      `${PURPOSE}\n${nodeHelpNote()} On a machine without nvm, start it with a node of version\n` +
        `${oldestNodeText()} or newer.\n`,
    )
    .addHelpText("after", `${examples(start)}\n${EXIT_CODES}`)
    .showHelpAfterError();
}

/**
 * Checks the Node.js running it, then looks for the CLI, and prints the
 * answer.
 */
function main() {
  const problem = nodeVersionProblem(process.versions.node, {
    name: "detect-solana-cli",
    command: COMMAND,
    note: "",
  });
  if (problem !== "") {
    console.error(problem);
    process.exitCode = 1;
    return;
  }
  const program = buildProgram();
  program.parse(process.argv);
  const minVersion = program.opts().minVersion ?? "";
  try {
    const host = createHost();
    const found = findSolanaCli(host, minVersion);
    for (const line of foundLines(found, minVersion, host.homeDir())) {
      console.error(line);
    }
    console.log(found.command === "" ? "false" : "true");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

main();
