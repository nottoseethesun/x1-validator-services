/**
 * @file util/detect-solana-cli/detect.js
 * @description
 * Finds the solana CLI, the command-line program that signs transactions
 * and sends them to the X1 network, and says whether it's on this
 * computer, at least at a minimum version, when one is given. The
 * minimum is a semantic version, such as 2.2.20, which npm's semver
 * package checks and compares, and anything else is refused with an
 * error.
 *
 * The CLI is looked for on the PATH, then in the folder where Anza's
 * installer puts it, which a shell started before the install doesn't
 * have on its PATH yet. There it's found by its full path. Its version
 * is the second word of what it prints for --version, such as 2.2.20 in
 * "solana-cli 2.2.20 (src:6a2f1b0c; feat:3294202862, client:Agave)".
 *
 * The detect-solana-cli tool prints the answer, and
 * x1-validator-harvest-earnings uses the same search. install-solana-cli
 * reads the version of the CLI it installed the same way. Every effect
 * goes through the host, so tests pass a fake one.
 */

import path from "node:path";
import semver from "semver";
import { mustSucceed } from "../../x1-validator-private-rpc/src/lib/command-result.js";

/** Where Anza's installer puts the CLI, from the home folder. */
const CLI_FOLDER = ".local/share/solana/install/active_release/bin";

/**
 * Gives the folder where Anza's installer puts the CLI.
 * @param {string} homeDir  The home folder.
 * @returns {string}
 */
export function cliFolder(homeDir) {
  return path.join(homeDir, CLI_FOLDER);
}

/**
 * Says what's wrong with a minimum version.
 * @param {string} value  The minimum version.
 * @returns {string} "" when it's a semantic version, or else why not.
 */
export function minVersionProblem(value) {
  return semver.valid(value) === null
    ? `${value} isn't a semantic version, such as 2.2.20.`
    : "";
}

/**
 * Reads the version a solana CLI gives: the second word of the first
 * line it prints for --version.
 * @param {string} line  That line.
 * @returns {string} The version, or "" when the line has no second word.
 */
export function cliVersionOf(line) {
  return line.split(" ")[1] ?? "";
}

/**
 * Runs a solana CLI for its version.
 * @param {object} host  The host.
 * @param {string} command  What runs it: solana, or its full path.
 * @returns {string} The first line it prints for --version, or "" when
 *   it isn't there.
 * @throws {Error} When it's there, but fails to give its version.
 */
export function versionOfCli(host, command) {
  const result = host.run(command, ["--version"]);
  if (result.status === 127) {
    return "";
  }
  mustSucceed(result, `${command} --version`);
  return result.stdout.trim().split("\n")[0];
}

/**
 * Decides whether a CLI's version meets the minimum. A version that
 * isn't a semantic version can't be compared, so it doesn't.
 * @param {string} line  The first line the CLI prints for --version.
 * @param {string} minVersion  The minimum, or "" for none.
 * @returns {boolean}
 */
function meetsMinimum(line, minVersion) {
  if (minVersion === "") {
    return true;
  }
  const version = cliVersionOf(line);
  return semver.valid(version) !== null && semver.gte(version, minVersion);
}

/**
 * @typedef {object} FoundCli
 * @property {string} command  What runs it: solana, when it's on the
 *   PATH, or else its full path in the installer's folder.
 * @property {string} version  The first line it prints for --version.
 */

/**
 * @typedef {object} SolanaCli
 * @property {string} command  What runs the CLI found, or "" when none
 *   meets the minimum.
 * @property {string} version  The first line it prints for --version, or
 *   "" when none meets the minimum.
 * @property {FoundCli[]} older  The CLIs found that don't meet the
 *   minimum, in the order they were looked for.
 */

/**
 * Finds the solana CLI, on the PATH or else in the installer's folder,
 * that's at least the minimum version.
 * @param {object} host  The host.
 * @param {string} [minVersion]  The minimum, a semantic version, or ""
 *   for any version.
 * @returns {SolanaCli}
 * @throws {Error} When the minimum isn't a semantic version, or a CLI
 *   that's there fails to give its version.
 */
export function findSolanaCli(host, minVersion = "") {
  const minimum = minVersion ?? "";
  if (minimum !== "" && minVersionProblem(minimum) !== "") {
    throw new Error(minVersionProblem(minimum));
  }
  const older = [];
  const places = ["solana", path.join(cliFolder(host.homeDir()), "solana")];
  for (const command of places) {
    const version = versionOfCli(host, command);
    if (version === "") {
      continue;
    }
    if (meetsMinimum(version, minimum)) {
      return { command, version, older };
    }
    older.push({ command, version });
  }
  return { command: "", version: "", older };
}

/**
 * Says whether the solana CLI is on this computer, at least at the
 * minimum version.
 * @param {object} host  The host.
 * @param {string} [minVersion]  The minimum, a semantic version, or ""
 *   for any version.
 * @returns {boolean}
 * @throws {Error} When the minimum isn't a semantic version, or a CLI
 *   that's there fails to give its version.
 */
export function detectSolanaCli(host, minVersion = "") {
  return findSolanaCli(host, minVersion).command !== "";
}

/**
 * Says what a search found, in lines for a person to read.
 * @param {SolanaCli} found  What it found.
 * @param {string} minVersion  The minimum it looked for, or "" for none.
 * @param {string} homeDir  The home folder.
 * @returns {string[]}
 */
export function foundLines(found, minVersion, homeDir) {
  const minimum = minVersion ?? "";
  const lines = found.older.map(
    ({ command, version }) =>
      `Found the solana CLI, as ${command}, but it isn't ${minimum} or ` +
      `newer: ${version}`,
  );
  if (found.command !== "") {
    return [
      ...lines,
      `Found the solana CLI, as ${found.command}: ${found.version}`,
    ];
  }
  const wanted = minimum === "" ? "" : ` of version ${minimum} or newer`;
  return [
    ...lines,
    `Found no solana CLI${wanted} on the PATH, or in ${cliFolder(homeDir)}.`,
  ];
}
