/**
 * @file x1-validator-harvest-earnings/test/harvest.test.js
 * @description
 * Tests the harvest and balance commands on a stand-in chain, through a
 * fake host whose solana CLI moves the lamports. A run given every
 * option asks nothing and withdraws; a run that leaves one out asks,
 * offers to save, and asks before stage two. Then tests each stop:
 * an amount the vote account can't give, nothing to harvest, a no,
 * stage one's refusals, and a CLI that fails. And tests a computer
 * without the CLI: a run that asks offers to install it, and on a yes
 * withdraws through the CLI the stand-in for Anza's installer put in its
 * folder.
 */

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { cliFolder } from "../../util/detect-solana-cli/detect.js";
import {
  INSTALLER,
  installCommand,
  STABLE,
} from "../../util/install-solana-cli/install.js";
import { scriptedPrompts } from "../../x1-validator-private-rpc/test/helpers/scripted-prompts.js";
import { ALL, amountProblem } from "../src/cli/amount.js";
import { runBalance } from "../src/cli/balance.js";
import { runHarvest } from "../src/cli/harvest.js";
import { PROGRAM_NAME } from "../src/cli/report.js";
import { readHarvestFigures } from "../src/lib/harvestable.js";
import { rpcUrlOf } from "../src/lib/rpc.js";
import { formatXnt } from "../src/lib/xnt.js";
import { copyShippedConfig } from "./helpers/config-copies.js";
import {
  chainHost,
  fakeChain,
  IDENTITY,
  RECIPIENT,
  rentExemptMinimum,
  SOLANA_VERSION,
  testRun,
  VOTE_ACCOUNT,
  voteAccount,
  wallet,
  WITHDRAW_AUTHORITY,
} from "./helpers/fake-chain.js";

const RPC_URL = rpcUrlOf("testnet");
const BALANCE = 13_034_138_163n;
const HARVESTABLE = BALANCE - rentExemptMinimum(3762);

/** Every option harvest takes, as the command line gives them. */
const EVERY_OPTION = {
  network: "testnet",
  voteAccount: VOTE_ACCOUNT,
  recipient: RECIPIENT,
  authorizedWithdrawer: "usb://ledger?key=0",
  feePayer: "usb://ledger?key=0",
  amount: "12.5",
};

/**
 * Makes a stand-in chain with the vote account and the recipient.
 * @param {bigint} [lamports]  The vote account's balance.
 * @param {bigint} [received]  The recipient's balance.
 * @returns {ReturnType<typeof fakeChain>}
 */
function chainWith(lamports = BALANCE, received = 5_000_000_000n) {
  return fakeChain(
    new Map([
      [VOTE_ACCOUNT, voteAccount({ lamports })],
      [RECIPIENT, wallet(received)],
    ]),
  );
}

/**
 * Makes a run on a chain, with copies of the shipped settings' files.
 * @param {ReturnType<typeof fakeChain>} chain  The chain.
 * @param {object} [parts]  The run's other parts.
 * @param {object} [parts.prompts]  The prompts.
 * @param {object} [parts.how]  How the host's CLI behaves.
 * @returns {ReturnType<typeof testRun>}
 */
function harvestRun(chain, { prompts, how } = {}) {
  return testRun({
    host: chainHost(chain, how),
    files: copyShippedConfig(),
    prompts,
  });
}

/**
 * Reads the rows a run printed, each as its label and its value.
 * @param {string[]} lines  What the run printed on stdout.
 * @returns {Array<[string, string]>}
 */
function rowsOf(lines) {
  const rows = lines.filter((line) => /^[^:]+: {2,}\S/.test(line));
  return rows.map((line) => {
    const at = line.indexOf(":");
    return [line.slice(0, at), line.slice(at + 1).trim()];
  });
}

/**
 * Finds the withdrawals a run started.
 * @param {object} host  The fake host.
 * @returns {object[]}
 */
function withdrawals(host) {
  return host.calls.filter((call) => call.kind === "runOnTerminal");
}

/**
 * The tool's launcher, as the command for later gives it when the home
 * folder doesn't hold the project, as the fake host's doesn't.
 */
const LAUNCHER = fileURLToPath(
  new URL(`../bin/${PROGRAM_NAME}`, import.meta.url),
);

/**
 * Gives the command for later that a run printed last, after a blank
 * line and the line that says what follows.
 * @param {string[]} lines  What the run printed on stdout.
 * @returns {string}
 */
function commandForLater(lines) {
  assert.deepEqual(lines.slice(-3, -1), [
    "",
    "To run this again later, with the same options:",
  ]);
  return lines.at(-1);
}

test("given every option, harvest asks nothing, withdraws through the solana CLI on the terminal, and prints the new balances", async () => {
  const chain = chainWith();
  const prompts = scriptedPrompts();
  const { run, out, err } = harvestRun(chain, { prompts });
  assert.equal(await runHarvest(run, EVERY_OPTION), 0, err.join("\n"));
  assert.deepEqual(prompts.asked, []);
  assert.deepEqual(withdrawals(run.host), [
    {
      kind: "runOnTerminal",
      command: "solana",
      args: [
        "withdraw-from-vote-account",
        VOTE_ACCOUNT,
        RECIPIENT,
        "12.5",
        "--authorized-withdrawer",
        "usb://ledger?key=0",
        "--fee-payer",
        "usb://ledger?key=0",
        "--url",
        RPC_URL,
      ],
      input: undefined,
    },
  ]);
  assert.deepEqual(rowsOf(out), [
    ["Vote account", VOTE_ACCOUNT],
    ["Validator identity", IDENTITY],
    ["Withdraw authority", WITHDRAW_AUTHORITY],
    ["Balance", "13.034138163 XNT"],
    ["Rent-exempt minimum", "0.0197612 XNT"],
    ["Owed to delegators", "0 XNT"],
    ["Harvestable", "13.014376963 XNT"],
    ["Recipient", RECIPIENT],
    ["Recipient's balance", "5 XNT"],
    ["Withdraw authority's signer", "usb://ledger?key=0"],
    ["Fee payer's signer", "usb://ledger?key=0"],
    ["Rpc", RPC_URL],
    ["solana CLI", SOLANA_VERSION],
    ["Harvested", "12.5 XNT"],
    ["Vote account's balance", "0.534138163 XNT"],
    ["Recipient's balance", "17.5 XNT"],
  ]);
  assert.ok(
    out.includes(
      `Stage two withdraws 12.5 XNT from ${VOTE_ACCOUNT} to ${RECIPIENT}.`,
    ),
  );
  assert.ok(
    err.some((line) => line.startsWith("The Ledger asks you to approve")),
  );
  assert.equal(
    commandForLater(out),
    `${LAUNCHER} harvest --network testnet --vote-account ${VOTE_ACCOUNT} ` +
      `--recipient ${RECIPIENT} --authorized-withdrawer "usb://ledger?key=0" ` +
      '--fee-payer "usb://ledger?key=0" --amount 12.5',
  );
});

test("a run that stops ends with the command for later too, with only the values it has, and a keypair file's path in quotes", async () => {
  const prompts = scriptedPrompts({ ask: () => false });
  const { run, out } = harvestRun(chainWith(), { prompts });
  const options = {
    ...EVERY_OPTION,
    feePayer: "~/missing.json",
    amount: undefined,
  };
  await assert.rejects(runHarvest(run, options), /isn't there/);
  assert.equal(
    commandForLater(out),
    `${LAUNCHER} harvest --network testnet --vote-account ${VOTE_ACCOUNT} ` +
      `--recipient ${RECIPIENT} --authorized-withdrawer "usb://ledger?key=0" ` +
      '--fee-payer "~/missing.json"',
  );
});

test("each network sends every read and the withdrawal to its own public rpc, and an rpc's url to that rpc", async () => {
  const mainnet = rpcUrlOf("mainnet");
  assert.notEqual(mainnet, RPC_URL);
  for (const [network, url] of [
    ["mainnet", mainnet],
    ["testnet", RPC_URL],
    ["http://127.0.0.1:8899/", "http://127.0.0.1:8899/"],
  ]) {
    const chain = chainWith();
    const { run, err } = harvestRun(chain);
    assert.equal(
      await runHarvest(run, { ...EVERY_OPTION, network }),
      0,
      err.join("\n"),
    );
    assert.deepEqual([...new Set(chain.requests.map((r) => r.url))], [url]);
    assert.equal(withdrawals(run.host)[0].args.at(-1), url);
  }
});

test("all withdraws exactly what the vote account can give, never the CLI's own ALL", async () => {
  const chain = chainWith();
  const { run, err } = harvestRun(chain);
  assert.equal(
    await runHarvest(run, { ...EVERY_OPTION, amount: "all" }),
    0,
    err.join("\n"),
  );
  const [withdrawal] = withdrawals(run.host);
  assert.equal(withdrawal.args[3], formatXnt(HARVESTABLE));
  assert.equal(
    chain.accounts.get(VOTE_ACCOUNT).lamports,
    rentExemptMinimum(3762),
  );
});

test("a keypair file's path that starts with ~/ reaches the solana CLI spelled out, and no Ledger is mentioned", async () => {
  const chain = chainWith();
  const keypair = "/home/validator/.config/solana/id.json";
  const { run, err } = testRun({
    host: chainHost(chain, { files: new Map([[keypair, "[1,2,3]"]]) }),
    files: copyShippedConfig(),
  });
  const options = {
    ...EVERY_OPTION,
    authorizedWithdrawer: "~/.config/solana/id.json",
    feePayer: keypair,
  };
  assert.equal(await runHarvest(run, options), 0, err.join("\n"));
  const [withdrawal] = withdrawals(run.host);
  assert.deepEqual(withdrawal.args.slice(4, 8), [
    "--authorized-withdrawer",
    keypair,
    "--fee-payer",
    keypair,
  ]);
  assert.equal(
    err.some((line) => line.includes("Ledger")),
    false,
  );
});

test("an amount the vote account can't give stops the run before stage two, with the figures", async () => {
  const chain = chainWith();
  const { run, err } = harvestRun(chain);
  assert.equal(await runHarvest(run, { ...EVERY_OPTION, amount: "70.76" }), 1);
  const figures = await readHarvestFigures(run.host, RPC_URL, VOTE_ACCOUNT);
  assert.deepEqual(err, [amountProblem("70.76", figures)]);
  assert.deepEqual(withdrawals(run.host), []);
});

test("a vote account with nothing to give stops the run before the amount, saying what it keeps", async () => {
  const chain = chainWith(rentExemptMinimum(3762));
  const prompts = scriptedPrompts();
  const { run, err } = harvestRun(chain, { prompts });
  const options = { ...EVERY_OPTION, amount: undefined };
  assert.equal(await runHarvest(run, options), 1);
  assert.ok(
    err.at(-1).startsWith("There's nothing to harvest. The vote account holds"),
  );
  assert.deepEqual(withdrawals(run.host), []);
  assert.equal(
    prompts.asked.some((line) => line.startsWith("Amount")),
    false,
  );
});

test("a run that leaves an option out asks for it, offers to save, asks the amount, and withdraws only on a yes", async () => {
  for (const [yes, code] of [
    [true, 0],
    [false, 1],
  ]) {
    const chain = chainWith();
    const prompts = scriptedPrompts({ lines: [RECIPIENT, ""], ask: () => yes });
    const { run, out } = harvestRun(chain, { prompts });
    const options = {
      ...EVERY_OPTION,
      recipient: undefined,
      amount: undefined,
    };
    assert.equal(await runHarvest(run, options), code);
    const questions = prompts.asked.filter((line) => /[?:] $|\?$/.test(line));
    assert.deepEqual(questions, [
      "Recipient: ",
      `Save these settings in ${run.files.overridePath}, as the answers the next run offers?`,
      "Amount of XNT to harvest, or all [all]: ",
      "Withdraw it now?",
    ]);
    assert.equal(withdrawals(run.host).length, yes === true ? 1 : 0);
    assert.equal(
      commandForLater(out),
      `${LAUNCHER} harvest --network testnet --vote-account ${VOTE_ACCOUNT} ` +
        `--recipient ${RECIPIENT} --authorized-withdrawer "usb://ledger?key=0" ` +
        `--fee-payer "usb://ledger?key=0" --amount ${ALL}`,
    );
    if (yes === false) {
      assert.equal(out.at(-4), "Nothing was withdrawn.");
      assert.equal(chain.accounts.get(VOTE_ACCOUNT).lamports, BALANCE);
    }
  }
});

test("stage one refuses a recipient that's the vote account, then a keypair file that isn't there, then, given every option, a solana CLI that isn't on this computer, before any read or install", async () => {
  const cases = [
    [
      { ...EVERY_OPTION, recipient: VOTE_ACCOUNT },
      () =>
        "The recipient is the vote account itself. Give the wallet the harvest goes to.",
    ],
    [
      { ...EVERY_OPTION, feePayer: "~/missing.json" },
      (home) => `The keypair file ${home}/missing.json isn't there.`,
    ],
    [
      EVERY_OPTION,
      (home) =>
        "The solana CLI isn't on this computer, and the harvest needs it to " +
        "sign and send the withdrawal. To install it, run " +
        `${installCommand(home)}, then run the tool again.`,
    ],
  ];
  for (const [options, message] of cases) {
    const chain = chainWith();
    const { run } = harvestRun(chain, { how: { cliInstalled: false } });
    await assert.rejects(runHarvest(run, options), {
      message: message(run.host.homeDir()),
    });
    assert.deepEqual(run.prompts.asked, []);
    assert.deepEqual(chain.requests, []);
    assert.deepEqual(withdrawals(run.host), []);
  }
});

/**
 * Runs harvest without the amount on a computer without the solana CLI,
 * with every question answered the same way.
 * @param {boolean} yes  The answer to every question.
 * @returns {Promise<object>} The run's parts, the chain, its questions,
 *   and its exit code, or the error that stopped it.
 */
async function runWithoutCli(yes) {
  const chain = chainWith();
  const prompts = scriptedPrompts({ ask: () => yes });
  const { run, out, err } = harvestRun(chain, {
    prompts,
    how: { cliInstalled: false },
  });
  const outcome = await runHarvest(run, {
    ...EVERY_OPTION,
    amount: undefined,
  }).catch((error) => error);
  const questions = prompts.asked.filter((line) => /[?:] $|\?$/.test(line));
  return { chain, run, out, err, questions, outcome };
}

test("a run that asks, on a computer without the solana CLI, offers to install it after the checks of the addresses, and a no stops the run before any read, saying how to install it", async () => {
  const { chain, run, out, err, questions, outcome } =
    await runWithoutCli(false);
  assert.equal(
    outcome.message,
    "Nothing was installed or withdrawn. To install it, run " +
      `${installCommand(run.host.homeDir())}, then run the tool again.`,
  );
  assert.deepEqual(questions, [
    `Save these settings in ${run.files.overridePath}, as the answers the next run offers?`,
    "Install the solana CLI now?",
  ]);
  assert.deepEqual(err, [
    "The solana CLI isn't on this computer, and the harvest needs it to " +
      "sign and send the withdrawal. Anza's installer, which x1console runs " +
      "on a validator, can put it in " +
      "~/.local/share/solana/install/active_release/bin. It's a large " +
      "download.",
  ]);
  assert.deepEqual(chain.requests, []);
  assert.deepEqual(withdrawals(run.host), []);
  assert.equal(
    commandForLater(out),
    `${LAUNCHER} harvest --network testnet --vote-account ${VOTE_ACCOUNT} ` +
      `--recipient ${RECIPIENT} --authorized-withdrawer "usb://ledger?key=0" ` +
      '--fee-payer "usb://ledger?key=0"',
  );
});

test("a yes installs the solana CLI with Anza's installer, then the run goes on, and withdraws through the CLI by its full path in the installer's folder", async () => {
  const { chain, run, out, err, questions, outcome } =
    await runWithoutCli(true);
  assert.equal(outcome, 0, err.join("\n"));
  assert.deepEqual(questions, [
    `Save these settings in ${run.files.overridePath}, as the answers the next run offers?`,
    "Install the solana CLI now?",
    "Amount of XNT to harvest, or all [all]: ",
    "Withdraw it now?",
  ]);
  const [installer, withdrawal, ...more] = withdrawals(run.host);
  assert.equal(path.basename(installer.command), INSTALLER);
  assert.deepEqual(installer.args, [STABLE]);
  assert.equal(
    withdrawal.command,
    path.join(cliFolder(run.host.homeDir()), "solana"),
  );
  assert.deepEqual(more, []);
  assert.ok(
    rowsOf(out).some(
      ([label, value]) => label === "solana CLI" && value === SOLANA_VERSION,
    ),
  );
  assert.equal(
    chain.accounts.get(VOTE_ACCOUNT).lamports,
    rentExemptMinimum(3762),
  );
});

test("a recipient that holds nothing gets a warning to check its address", async () => {
  const chain = fakeChain(
    new Map([[VOTE_ACCOUNT, voteAccount({ lamports: BALANCE })]]),
  );
  const { run, err } = harvestRun(chain);
  assert.equal(await runHarvest(run, EVERY_OPTION), 0);
  assert.ok(
    err.includes(
      `The recipient, ${RECIPIENT}, holds no XNT, so no account is there ` +
        "yet. Check its address before you go on: XNT sent to a mistyped " +
        "address can't be spent by anyone.",
    ),
  );
});

test("a solana CLI that fails stops the run with its exit code, and says to check the balance before trying again", async () => {
  const chain = chainWith();
  const { run, err } = harvestRun(chain, { how: { withdrawStatus: 1 } });
  assert.equal(await runHarvest(run, EVERY_OPTION), 1);
  assert.equal(
    err.at(-1),
    "The solana CLI stopped with exit code 1, and its output above says " +
      "why. Before you try again, run x1-validator-harvest-earnings balance " +
      "to see whether the withdrawal went through.",
  );
});

test("a withdrawal that went through still exits 0 when the balances can't be read afterwards", async () => {
  const chain = chainWith();
  const { run, err } = harvestRun(chain);
  const read = chain.postJson;
  let withdrawn = false;
  run.host.postJson = async (...args) => {
    if (withdrawn) {
      throw new Error("socket hang up");
    }
    return read(...args);
  };
  const runOnTerminal = run.host.runOnTerminal;
  run.host.runOnTerminal = (...args) => {
    withdrawn = true;
    return runOnTerminal(...args);
  };
  assert.equal(await runHarvest(run, EVERY_OPTION), 0);
  assert.equal(
    err.at(-1),
    "The withdrawal went through, but reading the balances afterwards " +
      `failed: Couldn't reach the rpc at ${RPC_URL}: socket hang up`,
  );
});

test("balance given both its options asks nothing, prints what the vote account holds, keeps and can give, and ends with the command for later, from ~ when the home folder holds the project", async () => {
  const chain = chainWith();
  const prompts = scriptedPrompts();
  const { run, out } = harvestRun(chain, { prompts });
  const project = path.dirname(path.dirname(path.dirname(LAUNCHER)));
  run.host.homeDir = () => project;
  assert.equal(
    await runBalance(run, { network: "testnet", voteAccount: VOTE_ACCOUNT }),
    0,
  );
  assert.deepEqual(prompts.asked, []);
  assert.deepEqual(rowsOf(out), [
    ["Vote account", VOTE_ACCOUNT],
    ["Validator identity", IDENTITY],
    ["Withdraw authority", WITHDRAW_AUTHORITY],
    ["Balance", "13.034138163 XNT"],
    ["Rent-exempt minimum", "0.0197612 XNT"],
    ["Owed to delegators", "0 XNT"],
    ["Harvestable", "13.014376963 XNT"],
    ["Rpc", RPC_URL],
  ]);
  assert.equal(rowsOf(out).length, out.length - 3);
  assert.equal(
    commandForLater(out),
    `~/${path.relative(project, LAUNCHER)} balance --network testnet ` +
      `--vote-account ${VOTE_ACCOUNT}`,
  );
  assert.deepEqual(run.host.calls, []);
});

test("balance that leaves an option out asks for it, and offers to save", async () => {
  const chain = chainWith();
  const prompts = scriptedPrompts({ lines: [VOTE_ACCOUNT] });
  const { run, out } = harvestRun(chain, { prompts });
  assert.equal(await runBalance(run, { network: "testnet" }), 0);
  assert.ok(prompts.asked.includes("Vote account: "));
  assert.ok(
    prompts.asked.includes(
      `Save these settings in ${run.files.overridePath}, as the answers the next run offers?`,
    ),
  );
  assert.deepEqual(rowsOf(out).at(-2), ["Harvestable", "13.014376963 XNT"]);
});
