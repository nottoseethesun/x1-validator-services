/**
 * @file x1-validator-harvest-earnings/src/cli/harvest.js
 * @description
 * The harvest command, which withdraws XNT from the vote account to the
 * recipient, in two stages.
 *
 * Stage one checks and reads. It changes nothing, unless the person
 * agrees to install the solana CLI. It checks that the recipient isn't
 * the vote account, that each signer's keypair file is there, and that
 * the solana CLI, which stage two runs, is on this computer: the
 * validator, or the one a Ledger plugs into. When the CLI isn't there, a
 * run that asks questions offers to install it, through the project's
 * util/install-solana-cli, and a run given every option stops, naming
 * that tool. Stage one then reads the vote account and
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

import {
  homePath,
  pathFromHome,
} from "../../../x1-validator-private-rpc/src/cli/feature-paths.js";
import {
  cliFolder,
  findSolanaCli,
} from "../../../util/detect-solana-cli/detect.js";
import {
  installCommand,
  installSolanaCli,
} from "../../../util/install-solana-cli/install.js";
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
 * Finds the solana CLI. When it isn't on this computer, a run that asks
 * questions offers to install it, and a run given every option stops.
 * @param {object} run  The run.
 * @param {boolean} asks  Whether the run asks questions.
 * @returns {Promise<import("../../../util/detect-solana-cli/detect.js").FoundCli>}
 * @throws {Error} When the CLI isn't here, and isn't installed now,
 *   saying how to install it.
 */
async function solanaCli(run, asks) {
  const { host } = run;
  const found = findSolanaCli(host);
  if (found.command !== "") {
    return found;
  }
  const missing =
    "The solana CLI isn't on this computer, and the harvest needs it to " +
    "sign and send the withdrawal.";
  const later =
    `To install it, run ${installCommand(host.homeDir())}, then run the ` +
    "tool again.";
  if (asks !== true) {
    throw new Error(`${missing} ${later}`);
  }
  run.err(
    `${missing} Anza's installer, which x1console runs on a validator, ` +
      `can put it in ${pathFromHome(cliFolder(host.homeDir()), host.homeDir())}. ` +
      "It's a large download.",
  );
  if ((await run.prompts.ask("Install the solana CLI now?")) !== true) {
    throw new Error(`Nothing was installed or withdrawn. ${later}`);
  }
  return installSolanaCli(host);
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
 * @param {boolean} asks  Whether the run asks questions.
 * @returns {Promise<{figures: import("../lib/harvestable.js").HarvestFigures,
 *   cli: import("../../../util/detect-solana-cli/detect.js").FoundCli}>}
 *   What the vote account can give, and the solana CLI.
 */
async function stageOne(run, chosen, asks) {
  const { host, out, err } = run;
  checkAddressesAndSigners(host, chosen);
  const cli = await solanaCli(run, asks);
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
    ["solana CLI", cli.version],
  ]);
  if (received === 0n) {
    err(
      `The recipient, ${chosen.recipient}, holds no XNT, so no account ` +
        "is there yet. Check its address before you go on: XNT sent to a " +
        "mistyped address can't be spent by anyone.",
    );
  }
  return { figures, cli };
}

/**
 * Runs stage two.
 * @param {object} run  The run.
 * @param {object} chosen  The run's settings.
 * @param {bigint} lamports  The amount.
 * @param {import("../../../util/detect-solana-cli/detect.js").FoundCli} cli
 *   The solana CLI.
 * @returns {Promise<number>} The exit code.
 */
async function stageTwo(run, chosen, lamports, cli) {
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
    cli.command,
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
    const { figures, cli } = await stageOne(run, chosen, asks);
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
    return await stageTwo(run, chosen, lamports, cli);
  } finally {
    printCommandForLater(run, "harvest", { ...settings, amount });
  }
}
