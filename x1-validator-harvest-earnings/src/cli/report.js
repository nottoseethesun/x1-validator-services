/**
 * @file x1-validator-harvest-earnings/src/cli/report.js
 * @description
 * Prints what a command found, as lines of a label and its value, with
 * the values lined up, on stdout.
 */

import { formatXnt } from "../lib/xnt.js";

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
