/**
 * @file x1-validator-harvest-earnings/src/cli/report.js
 * @description
 * Prints what a command found, as lines of a label and its value, with
 * the values lined up, on stdout. Each run that has its settings ends
 * with a command that runs it again later, with the same options, on a
 * line of its own, for copying.
 */

import { fileURLToPath } from "node:url";
import { pathFromHome } from "../../../x1-validator-private-rpc/src/cli/feature-paths.js";
import { formatXnt } from "../lib/xnt.js";

/** The tool's name, which its launcher in bin/ has too. */
export const PROGRAM_NAME = "x1-validator-harvest-earnings";

/**
 * The characters that a shell takes as they are in a word. A value with
 * any other, such as the ? of a Ledger's url or the ~ of a keypair file's
 * path, goes in double quotes. No setting's rule allows a character that
 * the shell still reads inside double quotes, such as $, ` or ".
 */
const PLAIN_WORD = /^[A-Za-z0-9._/:-]+$/;

/**
 * Gives the path of the tool's launcher, with the home folder as ~, so
 * the command runs in any folder, whether or not the launcher is linked
 * into a folder on the PATH.
 * @param {string} homeDir  The home folder.
 * @returns {string}
 */
function launcherPath(homeDir) {
  const launcher = fileURLToPath(
    new URL(`../../bin/${PROGRAM_NAME}`, import.meta.url),
  );
  return pathFromHome(launcher, homeDir);
}

/**
 * Prints a command that runs this one again later with the same options:
 * a blank line, a line that says what follows, then the command on a
 * line of its own, for copying. It gives an option for each value the
 * run has, in the order given. A value the run doesn't have, such as the
 * amount of a harvest that stopped before it asked for one, is left out,
 * and a run of the command asks for it.
 * @param {object} run  The run.
 * @param {string} command  The command.
 * @param {object} values  Each value, under the name commander gives its
 *   option's value, such as voteAccount for --vote-account.
 */
export function printCommandForLater(run, command, values) {
  const options = Object.entries(values)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([name, value]) => {
      const flag = name.replace(/[A-Z]/g, (cap) => `-${cap.toLowerCase()}`);
      const word = PLAIN_WORD.test(value) ? value : `"${value}"`;
      return `--${flag} ${word}`;
    });
  run.out("");
  run.out("To run this again later, with the same options:");
  run.out([launcherPath(run.host.homeDir()), command, ...options].join(" "));
}

/**
 * Prints rows of a label and a value, with the values lined up two
 * spaces after the longest label's colon.
 * @param {(line: string) => void} out  Prints a line on stdout.
 * @param {Array<[string, string]>} rows  The rows.
 */
export function printRows(out, rows) {
  const width = Math.max(...rows.map(([label]) => label.length)) + 3;
  for (const [label, value] of rows) {
    out(`${label}:`.padEnd(width) + value);
  }
}

/**
 * Gives a vote account's rows: who it belongs to, what it holds, what it
 * must keep, and what it can give.
 * @param {string} voteAccount  The vote account's address.
 * @param {import("../lib/harvestable.js").HarvestFigures} figures  What
 *   stage one read.
 * @returns {Array<[string, string]>}
 */
export function figureRows(voteAccount, figures) {
  return [
    ["Vote account", voteAccount],
    ["Validator identity", figures.identity],
    ["Withdraw authority", figures.withdrawAuthority],
    ["Balance", `${formatXnt(figures.lamports)} XNT`],
    ["Rent-exempt minimum", `${formatXnt(figures.rentExemptMinimum)} XNT`],
    ["Owed to delegators", `${formatXnt(figures.owedToDelegators)} XNT`],
    ["Harvestable", `${formatXnt(figures.harvestable)} XNT`],
  ];
}
