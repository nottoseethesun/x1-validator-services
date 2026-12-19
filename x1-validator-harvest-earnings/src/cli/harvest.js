/**
 * @file x1-validator-harvest-earnings/src/cli/harvest.js
 * @description
 * The harvest command, which withdraws XNT from the vote account to the
 * recipient, in two stages.
 *
 * Stage one reads and checks, and changes nothing. It checks that the
 * recipient isn't the vote account, that each signer's keypair file is
 * there, and that the solana CLI runs. It reads the vote account and
 * works out what it can give, and reads the recipient's balance. It
 * prints all of it, and warns when the recipient holds nothing, since a
 * mistyped address holds nothing too. Then the amount is checked
 * against what the account can give.
 *
 * Stage two runs the solana CLI's withdraw-from-vote-account on the
 * person's terminal, so a Ledger's request to approve reaches them, then
 * reads both balances again. A run that asked questions asks before
 * stage two starts. A run given every option on the command line goes
 * straight on: a Ledger's approval is then its one stop.
 */

import { mustSucceed } from "../../../x1-validator-private-rpc/src/lib/command-result.js";
import { homePath } from "../../../x1-validator-private-rpc/src/cli/feature-paths.js";
import { readHarvestFigures } from "../lib/harvestable.js";
import { readBalance, rpcUrlOf } from "../lib/rpc.js";
import { formatXnt } from "../lib/xnt.js";
import {
  amountLamports,
  amountProblem,
  askAmount,
  keptText,
} from "./amount.js";
import { asksQuestions, chooseSettings } from "./choose-settings.js";
import { figureRows, printCommandForLater, printRows } from "./report.js";
import { offerToSave } from "./save-settings.js";

/** The settings harvest uses, in the order it asks for them. */
export const HARVEST_SETTINGS = [
  "network",
  "voteAccount",
  "recipient",
  "authorizedWithdrawer",
  "feePayer",
];

/** Where x1console installs the solana CLI. */
const SOLANA_FOLDER = "~/.local/share/solana/install/active_release/bin";

/** How a signer that's a Ledger starts. */
const LEDGER = "usb://";

/**
 * Gives a signer as the solana CLI takes it: a Ledger as given, and a
 * keypair file's path with ~/ spelled out, since the CLI runs without a
 * shell to do that.
 * @param {object} host  The host.
 * @param {string} signer  The signer, as the settings give it.
 * @returns {string}
 */
function signerArgument(host, signer) {
  return signer.startsWith(LEDGER) ? signer : homePath(signer, host.homeDir());
}

/**
 * Builds the solana CLI's withdrawal.
 * @param {object} host  The host.
 * @param {object} chosen  The run's settings, with the url of the rpc
 *   their network names.
 * @param {bigint} lamports  The amount.
 * @returns {string[]} The CLI's arguments.
 */
export function withdrawArguments(host, chosen, lamports) {
  return [
    "withdraw-from-vote-account",
    chosen.voteAccount,
    chosen.recipient,
    formatXnt(lamports),
    "--authorized-withdrawer",
    signerArgument(host, chosen.authorizedWithdrawer),
    "--fee-payer",
    signerArgument(host, chosen.feePayer),
    "--url",
    chosen.rpcUrl,
  ];
}

/**
 * Checks that the solana CLI runs.
 * @param {object} host  The host.
 * @returns {string} The first line of its version.
 * @throws {Error} When it isn't on the PATH, saying where x1console
 *   installs it, or when it fails.
 */
function solanaVersion(host) {
  const result = host.run("solana", ["--version"]);
  if (result.status === 127) {
    throw new Error(
      "The solana CLI isn't on the PATH. x1console installs it in " +
        `${SOLANA_FOLDER}: add that folder to the PATH, then run the tool ` +
        "again.",
    );
  }
  mustSucceed(result, "solana --version");
  return result.stdout.trim().split("\n")[0];
}

/**
 * Checks what stage one can check without the rpc.
 * @param {object} host  The host.
 * @param {object} chosen  The run's settings.
 * @throws {Error} When the recipient is the vote account, or a signer's
 *   keypair file isn't there.
 */
function checkAddressesAndSigners(host, chosen) {
  if (chosen.recipient === chosen.voteAccount) {
    throw new Error(
      "The recipient is the vote account itself. Give the wallet the " +
        "harvest goes to.",
    );
  }
  for (const signer of [chosen.authorizedWithdrawer, chosen.feePayer]) {
    const file = signerArgument(host, signer);
    if (!signer.startsWith(LEDGER) && !host.exists(file)) {
      throw new Error(`The keypair file ${file} isn't there.`);
    }
  }
}

/**
 * Runs stage one.
 * @param {object} run  The run.
 * @param {object} chosen  The run's settings.
 * @returns {Promise<import("../lib/harvestable.js").HarvestFigures>}
 */
async function stageOne(run, chosen) {
  const { host, out, err } = run;
  checkAddressesAndSigners(host, chosen);
  const cli = solanaVersion(host);
  const figures = await readHarvestFigures(
    host,
    chosen.rpcUrl,
    chosen.voteAccount,
  );
  const received = await readBalance(host, chosen.rpcUrl, chosen.recipient);
  printRows(out, [
    ...figureRows(chosen.voteAccount, figures),
    ["Recipient", chosen.recipient],
    ["Recipient's balance", `${formatXnt(received)} XNT`],
    ["Withdraw authority's signer", chosen.authorizedWithdrawer],
    ["Fee payer's signer", chosen.feePayer],
    ["Rpc", new URL(chosen.rpcUrl).origin],
    ["solana CLI", cli],
  ]);
  if (received === 0n) {
    err(
      `The recipient, ${chosen.recipient}, holds no XNT, so no account ` +
        "is there yet. Check its address before you go on: XNT sent to a " +
        "mistyped address can't be spent by anyone.",
    );
  }
  return figures;
}

/**
 * Runs stage two.
 * @param {object} run  The run.
 * @param {object} chosen  The run's settings.
 * @param {bigint} lamports  The amount.
 * @returns {Promise<number>} The exit code.
 */
async function stageTwo(run, chosen, lamports) {
  const { host, out, err } = run;
  if (
    [chosen.authorizedWithdrawer, chosen.feePayer].some((signer) =>
      signer.startsWith(LEDGER),
    )
  ) {
    err(
      "The Ledger asks you to approve the withdrawal now. It must be " +
        "plugged in and unlocked, with its Solana app open and blind " +
        "signing on.",
    );
  }
  const status = host.runOnTerminal(
    "solana",
    withdrawArguments(host, chosen, lamports),
  );
  if (status !== 0) {
    err(
      `The solana CLI stopped with exit code ${status}, and its output ` +
        "above says why. Before you try again, run " +
        "x1-validator-harvest-earnings balance to see whether the " +
        "withdrawal went through.",
    );
    return 1;
  }
  try {
    const left = await readBalance(host, chosen.rpcUrl, chosen.voteAccount);
    const received = await readBalance(host, chosen.rpcUrl, chosen.recipient);
    printRows(out, [
      ["Harvested", `${formatXnt(lamports)} XNT`],
      ["Vote account's balance", `${formatXnt(left)} XNT`],
      ["Recipient's balance", `${formatXnt(received)} XNT`],
    ]);
  } catch (error) {
    err(
      "The withdrawal went through, but reading the balances afterwards " +
        `failed: ${error.message}`,
    );
  }
  return 0;
}

/**
 * Runs harvest. Once it has its settings, it ends with the command that
 * runs it again later, however it ends: with the amount, once the run
 * has one.
 * @param {object} run  The run.
 * @param {object} options  commander's options.
 * @returns {Promise<number>} The exit code.
 */
export async function runHarvest(run, options) {
  const asks = asksQuestions(options, [...HARVEST_SETTINGS, "amount"]);
  const settings = await chooseSettings(run, HARVEST_SETTINGS, options);
  let amount = options.amount;
  try {
    if (asks) {
      await offerToSave(run, settings);
    }
    const chosen = { ...settings, rpcUrl: rpcUrlOf(settings.network) };
    const figures = await stageOne(run, chosen);
    if (figures.harvestable === 0n) {
      run.err(`There's nothing to harvest. ${keptText(figures)}`);
      return 1;
    }
    amount ??= await askAmount(run.prompts, figures);
    const problem = amountProblem(amount, figures);
    if (problem !== "") {
      run.err(problem);
      return 1;
    }
    const lamports = amountLamports(amount, figures);
    run.out(
      `Stage two withdraws ${formatXnt(lamports)} XNT from ` +
        `${chosen.voteAccount} to ${chosen.recipient}.`,
    );
    if (asks && (await run.prompts.ask("Withdraw it now?")) !== true) {
      run.out("Nothing was withdrawn.");
      return 1;
    }
    return await stageTwo(run, chosen, lamports);
  } finally {
    printCommandForLater(run, "harvest", { ...settings, amount });
  }
}
