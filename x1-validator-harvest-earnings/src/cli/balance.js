/**
 * @file x1-validator-harvest-earnings/src/cli/balance.js
 * @description
 * The balance command: harvest's stage one alone, without its checks of
 * the recipient and the signers. It reads the vote account, and prints
 * what it holds, what the X1 network makes it keep, and what it can
 * give. It changes nothing and signs nothing.
 */

import { readHarvestFigures } from "../lib/harvestable.js";
import { asksQuestions, chooseSettings } from "./choose-settings.js";
import { figureRows, printRows } from "./report.js";
import { offerToSave } from "./save-settings.js";

/** The settings balance uses, in the order it asks for them. */
export const BALANCE_SETTINGS = ["rpcUrl", "voteAccount"];

/**
 * Runs balance.
 * @param {object} run  The run.
 * @param {object} options  commander's options.
 * @returns {Promise<number>} The exit code.
 */
export async function runBalance(run, options) {
  const chosen = await chooseSettings(run, BALANCE_SETTINGS, options);
  if (asksQuestions(options, BALANCE_SETTINGS)) {
    await offerToSave(run, chosen);
  }
  const figures = await readHarvestFigures(
    run.host,
    chosen.rpcUrl,
    chosen.voteAccount,
  );
  printRows(run.out, [
    ...figureRows(chosen.voteAccount, figures),
    ["Rpc", new URL(chosen.rpcUrl).origin],
  ]);
  return 0;
}
