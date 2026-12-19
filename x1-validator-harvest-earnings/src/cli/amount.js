/**
 * @file x1-validator-harvest-earnings/src/cli/amount.js
 * @description
 * The amount to harvest: all, for everything the vote account can give,
 * or an amount of XNT. An amount on the command line has its form
 * checked as commander reads it, and is checked against what the vote
 * account can give once stage one has read it. An amount typed at the
 * question gets both checks at once, and the question is asked again
 * until one passes.
 *
 * all becomes the exact amount stage one worked out, never the solana
 * CLI's own ALL, since the CLI's ALL keeps only the rent-exempt minimum
 * in the account, not what it owes its delegators.
 */

import { InvalidArgumentError } from "commander";
import { formatXnt, parseXnt } from "../lib/xnt.js";

/** The amount that harvests everything the vote account can give. */
export const ALL = "all";

/** What an amount must be. */
export const AMOUNT_RULE =
  "An amount is all, for everything the vote account can give, or an " +
  "amount of XNT greater than 0, with up to 9 digits after the point, " +
  "such as 12.5.";

/**
 * Reads an amount's form.
 * @param {string} text  The amount, as typed.
 * @returns {string} "all", in any case, as "all", or the amount of XNT,
 *   or "" when the text is neither.
 */
function amountForm(text) {
  const trimmed = text.trim();
  if (trimmed.toLowerCase() === ALL) {
    return ALL;
  }
  return parseXnt(trimmed) > 0n ? trimmed : "";
}

/**
 * Reads --amount, as commander's parser for it.
 * @param {string} value  The option's value.
 * @returns {string} The amount, as amountForm gives it.
 * @throws {InvalidArgumentError} When it isn't an amount, so commander
 *   names the option and refuses it.
 */
export function parseAmountOption(value) {
  const amount = amountForm(value);
  if (amount === "") {
    throw new InvalidArgumentError(AMOUNT_RULE);
  }
  return amount;
}

/**
 * Gives an amount's lamports.
 * @param {string} amount  The amount, as amountForm gives it.
 * @param {import("../lib/harvestable.js").HarvestFigures} figures  What
 *   stage one read.
 * @returns {bigint}
 */
export function amountLamports(amount, figures) {
  return amount === ALL ? figures.harvestable : parseXnt(amount);
}

/**
 * Says what the vote account holds, what it must keep, and so what it
 * can give.
 * @param {import("../lib/harvestable.js").HarvestFigures} figures  What
 *   stage one read.
 * @returns {string}
 */
export function keptText(figures) {
  return (
    `The vote account holds ${formatXnt(figures.lamports)} XNT. The X1 ` +
    `network makes it keep ${formatXnt(figures.rentExemptMinimum)} XNT, ` +
    `its rent-exempt minimum, and ${formatXnt(figures.owedToDelegators)} ` +
    "XNT that it owes its delegators. So it can give " +
    `${formatXnt(figures.harvestable)} XNT.`
  );
}

/**
 * Checks an amount against what the vote account can give.
 * @param {string} amount  The amount, as amountForm gives it.
 * @param {import("../lib/harvestable.js").HarvestFigures} figures  What
 *   stage one read.
 * @returns {string} "" when the account can give it, or why it can't,
 *   with the figures, and what to give instead.
 */
export function amountProblem(amount, figures) {
  const lamports = amountLamports(amount, figures);
  if (lamports <= figures.harvestable) {
    return "";
  }
  return (
    `${formatXnt(lamports)} XNT is more than the vote account can give. ` +
    `${keptText(figures)} Give an amount up to ` +
    `${formatXnt(figures.harvestable)}, or all.`
  );
}

/**
 * Asks for the amount, until the vote account can give it.
 * @param {object} prompts  The run's prompts.
 * @param {import("../lib/harvestable.js").HarvestFigures} figures  What
 *   stage one read.
 * @returns {Promise<string>} The amount, as amountForm gives it.
 */
export async function askAmount(prompts, figures) {
  for (;;) {
    const answer = await prompts.line(
      `Amount of XNT to harvest, or all [${ALL}]: `,
    );
    const amount = answer.trim() === "" ? ALL : amountForm(answer);
    const problem =
      amount === "" ? AMOUNT_RULE : amountProblem(amount, figures);
    if (problem === "") {
      return amount;
    }
    prompts.say(problem);
  }
}
