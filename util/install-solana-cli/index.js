#!/usr/bin/env node
/**
 * @file util/install-solana-cli/index.js
 * @description
 * Installs the solana CLI on any computer: the validator, or the one a
 * Ledger plugs into. x1-validator-harvest-earnings needs it to sign and
 * send a withdrawal. The tool runs Anza's installer, through install.js,
 * which the harvest tool imports too, to offer the same install when it
 * doesn't find the CLI. It installs Anza's newest stable release, or,
 * given --solana-version, the newest release that matches it. This entry
 * point checks the Node.js running it, reads the command line, and joins
 * them.
 */

import { Command, InvalidArgumentError } from "commander";
import { createHost } from "../../x1-validator-private-rpc/src/lib/host.js";
import {
  nodeHelpNote,
  nodeVersionProblem,
  oldestNode,
  oldestNodeText,
} from "../../x1-validator-private-rpc/src/lib/node-version.js";
import {
  DOWNLOAD_ROOT,
  installSolanaCli,
  RELEASES_URL,
  versionProblem,
} from "./install.js";

/** How the tool starts from the project's folder, before nvm's part. */
const COMMAND = "node util/install-solana-cli/index.js";

const PURPOSE = `Installs the solana CLI, the command-line program that signs transactions
and sends them to the X1 network, on this computer.
x1-validator-harvest-earnings needs it to withdraw. The tool runs Anza's
installer, as x1console does on a validator: it downloads the
installer's build for this computer from ${DOWNLOAD_ROOT}, and runs
it. The installer downloads the release, a large download, and puts its
programs in ~/.local/share/solana/install/active_release/bin. It also
adds that folder to the PATH in your shell's start-up file, such as
~/.profile. The release is Anza's newest stable one, unless
--solana-version asks for another. The tool installs even when a CLI is
here already: the installer's folder then holds the release installed.
`;

const EXIT_CODES = `
Exit codes:
  0  the install worked
  1  --solana-version isn't a version or a range, no release matches it,
     a download or the installer failed, or no CLI was in the
     installer's folder after it, and the reason is printed`;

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
      Installs Anza's newest stable release of the solana CLI, such as on
      your own computer, before you harvest there with a Ledger plugged
      into it. x1-validator-harvest-earnings offers the same install when
      it doesn't find the CLI.
  ${start} --solana-version 2.2.20
      Installs version 2.2.20.
  ${start} --solana-version ^2.2.0
      Installs the newest 2.x.x release of version 2.2.0 or newer.
  ${start} --solana-version ">=2.2.0 <2.3.0"
      Installs the newest 2.2.x release of version 2.2.0 or newer. A range
      that holds a space, <, > or | needs the quotes, so that the shell
      passes it whole.`;
}

/**
 * Reads --solana-version, refusing a value that isn't a version or a
 * range of them.
 * @param {string} value  The value given.
 * @returns {string}
 * @throws {InvalidArgumentError} When it's neither.
 */
function parseVersion(value) {
  const problem = versionProblem(value);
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
      "--solana-version <version>",
      "the version to install, such as 2.2.20, or a range of versions, " +
        "written as package.json writes a dependency's, such as ^2.2.0 " +
        "or ~2.2.0, for the newest of Anza's releases that matches it. " +
        `Anza's list of its releases is at ${RELEASES_URL}`,
      parseVersion,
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
 * Checks the Node.js running it, then installs the CLI, and sets the
 * exit code from the outcome.
 */
async function main() {
  const problem = nodeVersionProblem(process.versions.node, {
    name: "install-solana-cli",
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
  const version = program.opts().solanaVersion ?? "";
  try {
    const say = (line) => console.log(line);
    const cli = await installSolanaCli(createHost(), version, say);
    say(`Installed the solana CLI, as ${cli.command}: ${cli.version}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

await main();
