/**
 * @file x1-validator-harvest-earnings/src/cli/balance.js
 * @description
 * The balance command: harvest's stage one alone, without its checks of
 * the recipient and the signers. It reads the vote account, and prints
 * what it holds, what the X1 network makes it keep, and what it can
 * give. It changes nothing and signs nothing.
 */

import { readHarvestFigures } from "../lib/harvestable.js";
import { rpcUrlOf } from "../lib/rpc.js";
import { asksQuestions, chooseSettings } from "./choose-settings.js";
import { figureRows, printCommandForLater, printRows } from "./report.js";
import { offerToSave } from "./save-settings.js";

/** The settings balance uses, in the order it asks for them. */
export const BALANCE_SETTINGS = ["network", "voteAccount"];

/**
 * Runs balance. Once it has its settings, it ends with the command that
 * runs it again later, however it ends.
 * @param {object} run  The run.
 * @param {object} options  commander's options.
 * @returns {Promise<number>} The exit code.
 */
export async function runBalance(run, options) {
  const chosen = await chooseSettings(run, BALANCE_SETTINGS, options);
  try {
    if (asksQuestions(options, BALANCE_SETTINGS)) {
      await offerToSave(run, chosen);
    }
    const rpcUrl = rpcUrlOf(chosen.network);
    const figures = await readHarvestFigures(
      run.host,
      rpcUrl,
      chosen.voteAccount,
    );
    printRows(run.out, [
      ...figureRows(chosen.voteAccount, figures),
      ["Rpc", new URL(rpcUrl).origin],
    ]);
    return 0;
  } finally {
    printCommandForLater(run, "balance", chosen);
  }
}
