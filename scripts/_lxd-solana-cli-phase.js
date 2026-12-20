/**
 * @file scripts/_lxd-solana-cli-phase.js
 * @description
 * The third phase of the LXD system test: the project's shared tools
 * that find the solana CLI and install it, util/detect-solana-cli and
 * util/install-solana-cli, run as the container's ordinary user on an
 * Ubuntu with no solana CLI, as on a computer the harvest tool runs on.
 * The installs are real: Anza's installer, downloaded from Anza's site,
 * downloads the release, about 80 MB, into the user's home. The PATH the
 * test gives the user lacks the installer's folder, as a shell started
 * before the install does, so detection must find the CLI by its full
 * path there.
 *
 * It checks that detection answers false first, that the install of
 * Anza's stable release finishes, and that detection then answers true.
 * Then it reads the version installed, and checks that detection counts
 * that version as new enough, and the next major as too new. Last, an
 * install given a range must pick the release from Anza's list on
 * GitHub, and leave a CLI whose version matches the range in the
 * installer's folder.
 */

import path from "node:path";
import semver from "semver";
import { cliFolder, cliVersionOf } from "../util/detect-solana-cli/detect.js";
import { asUser, asUserArgs, expect, GUEST_HOME } from "./_lxd.js";
import { runCaptured } from "./_tools.js";

/** The detection tool's entry point, from the project's folder. */
const DETECT = "util/detect-solana-cli/index.js";

/** The install tool's entry point, from the project's folder. */
const INSTALL = "util/install-solana-cli/index.js";

/** The range the second install is given. */
const RANGE = "^2.2.0";

/**
 * Runs a command in the container as its ordinary user, from the
 * project's folder, capturing its output.
 * @param {string} name  The container.
 * @param {string[]} command  The command and its arguments.
 * @returns {{status: number, stdout: string, stderr: string}}
 */
function captured(name, command) {
  return runCaptured("lxc", asUserArgs(name, command));
}

/**
 * Runs the detection tool, and reads its answer.
 * @param {string} name  The container.
 * @param {string[]} args  Its arguments.
 * @returns {string} What it printed on stdout, or "" when it failed.
 */
function detect(name, args) {
  const result = captured(name, ["node", DETECT, ...args]);
  return result.status === 0 ? result.stdout : "";
}

/**
 * Reads the version of the CLI in the installer's folder.
 * @param {string} name  The container.
 * @returns {string} The version, such as 2.2.20, or "" when there's none.
 */
function installedVersion(name) {
  const command = path.join(cliFolder(GUEST_HOME), "solana");
  const result = captured(name, [command, "--version"]);
  return cliVersionOf(result.stdout.split("\n")[0]);
}

/**
 * Runs the phase.
 * @param {string} name  The container.
 * @returns {boolean} Whether every check passed.
 */
export function runSolanaCliPhase(name) {
  const failures = [];
  const check = (what, holds) => expect(failures, what, holds);
  check(
    "detection answers false before the install",
    detect(name, []) === "false\n",
  );
  check(
    "the install of Anza's stable release finishes",
    asUser(name, ["node", INSTALL]) === 0,
  );
  check("detection answers true after it", detect(name, []) === "true\n");
  const stable = installedVersion(name);
  const valid = semver.valid(stable) !== null;
  check(`the CLI installed gives a semantic version: ${stable}`, valid);
  if (valid === true) {
    check(
      `detection counts ${stable} as new enough`,
      detect(name, ["--min-version", stable]) === "true\n",
    );
    const next = semver.inc(stable, "major");
    check(
      `detection counts ${next} as too new`,
      detect(name, ["--min-version", next]) === "false\n",
    );
  }
  check(
    `the install of the newest release that matches ${RANGE} finishes`,
    asUser(name, ["node", INSTALL, "--solana-version", RANGE]) === 0,
  );
  const picked = installedVersion(name);
  check(
    `the installer's folder then holds a CLI whose version matches ${RANGE}: ${picked}`,
    semver.valid(picked) !== null && semver.satisfies(picked, RANGE),
  );
  return failures.length === 0;
}
