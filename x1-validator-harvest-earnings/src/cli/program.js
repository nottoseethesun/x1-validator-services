/**
 * @file x1-validator-harvest-earnings/src/cli/program.js
 * @description
 * Builds the tool's command-line program with commander. What the tool
 * is for, its version, its two commands and their options are declared
 * here once, and commander makes both the help text and the parsing
 * from that one declaration, so the two can't drift apart. Each option's
 * value is checked as commander reads it, against the schema's rule for
 * its setting, or against an amount's form. So a wrong value stops the
 * run before anything is read, with the reason and the help.
 *
 * A run of a command that gives every one of its options asks nothing.
 * A run that leaves out even one asks for each one left out, as
 * choose-settings.js says, and offers to save the answers.
 *
 * Every run of a command prints the notice about blind signing first.
 *
 * The program is built inside a function, never as the module loads, so
 * each test can build a fresh one and parse an argument list of its own.
 * What the commands work with, the host, the settings' files, the
 * prompts and the output, comes from a set of makers that the real run
 * creates when a command starts, and that tests replace with stand-ins.
 */

import { Command, InvalidArgumentError } from "commander";
import { createPrompts } from "../../../x1-validator-private-rpc/src/cli/prompts.js";
import { createHost } from "../../../x1-validator-private-rpc/src/lib/host.js";
import {
  oldestNode,
  oldestNodeText,
} from "../../../x1-validator-private-rpc/src/lib/node-version.js";
import { projectVersion } from "../../../x1-validator-private-rpc/src/lib/project-package.js";
import {
  loadHarvestSettings,
  readHarvestSchema,
  settingsFiles,
  valueProblem,
} from "../lib/settings.js";
import { parseAmountOption } from "./amount.js";
import { runBalance } from "./balance.js";
import { runHarvest } from "./harvest.js";
import { PROGRAM_NAME } from "./report.js";

const PURPOSE =
  "Harvests an X1 validator's earnings: withdraws XNT from its vote " +
  "account to a wallet, and leaves in the account what the X1 network " +
  "makes it keep.";

/** The notice every run of a command prints first, on stderr. */
export const BLIND_SIGNING_NOTICE =
  "If a hardware wallet, such as a Ledger, signs the withdrawal, turn on " +
  "blind signing in its Solana app's settings first. The wallet must be " +
  "plugged in and unlocked, with the Solana app open, when the solana " +
  "CLI asks it to sign.";

/**
 * What the tool's own help says after its commands: where each command's
 * options are, the Node.js the tool needs, the launcher that gives it the
 * bare name the examples type, and the commonest runs.
 * @param {number} major  The Node.js major the tool runs on, from
 *   `engines` in package.json.
 * @param {string} oldest  The oldest Node.js the tool runs on, as the
 *   docs write it, such as "24".
 * @returns {string}
 */
function programExamples(major, oldest) {
  return `
Each command's --help gives its options and examples, such as
x1-validator-harvest-earnings harvest --help.

The tool needs Node.js ${oldest} or newer, while a validator's default node
is Node.js 20.0.0, which x1console installed. The examples type the
tool's bare name, x1-validator-harvest-earnings. That works once you've
linked the tool's launcher,
x1-validator-harvest-earnings/bin/x1-validator-harvest-earnings, into
~/.local/bin, as the README's Run section shows. The launcher is a
script that runs the tool on the newest Node.js ${major} that nvm, the
Node.js version manager, holds. Without the link, run the tool from the
project's folder, ~/x1-validator-services, as nvm exec ${major} node
x1-validator-harvest-earnings/src/cli.js.

Examples:
  x1-validator-harvest-earnings harvest
      Asks for each setting and the amount, shows what the vote account
      can give, and asks before it withdraws.
  x1-validator-harvest-earnings balance
      Shows what the vote account holds and can give, and changes
      nothing.`;
}

/**
 * Each command's examples, as its help shows them, after its options and
 * before the exit codes: one for each common use.
 */
const EXAMPLES = {
  balance: `
Examples:
  x1-validator-harvest-earnings balance
      Asks for the network and the vote account, offering your saved
      settings as the answers, and offers to save your answers. Then
      prints what the vote account holds, what it must keep, and what
      it can give. Last, it prints a command that does the same again
      later, without the questions.
  x1-validator-harvest-earnings balance --network mainnet --vote-account VOTE_ACCOUNT
      Asks nothing, and prints the same for a validator on mainnet, such
      as from a script. Put the vote account's address in place of
      VOTE_ACCOUNT.`,
  harvest: `
Examples:
  x1-validator-harvest-earnings harvest
      Asks for each setting, offering your saved settings as the
      answers, and offers to save your answers. Then stage one prints
      what the vote account holds and can give, and asks how much to
      harvest. On a computer without the solana CLI, stage one first
      offers to install it. Stage two starts once you answer yes. Last,
      it prints a command that harvests the same again later, without
      the questions.
  x1-validator-harvest-earnings harvest --amount all
      The same, but harvests everything the vote account can give,
      without asking for the amount.
  x1-validator-harvest-earnings harvest --network mainnet --vote-account VOTE_ACCOUNT --recipient WALLET --authorized-withdrawer "usb://ledger?key=0" --fee-payer "usb://ledger?key=0" --amount 12.5
      Asks nothing: on mainnet, stage one, then stage two, which waits
      only for your approval on the Ledger. Put the vote account's
      address in place of VOTE_ACCOUNT, and the wallet's in place of
      WALLET.`,
};

/** The exit codes, as the help shows them, after the options. */
export const EXIT_CODES = [
  "",
  "Exit codes:",
  "  0  success: balance printed what the vote account can give, or",
  "     harvest withdrew the amount",
  "  1  a setting or the amount was refused, there was nothing to",
  "     harvest, the solana CLI wasn't there, or its install, a read or",
  "     the CLI failed, you answered no or pressed Ctrl-C at a question,",
  "     or another error, and the output says which",
].join("\n");

/**
 * @typedef {object} Makers
 * @property {() => object} host  Makes the host.
 * @property {() => import("../lib/settings.js").SettingsFiles} files
 *   Finds the settings' files.
 * @property {() => object} prompts  Makes the prompts.
 * @property {(line: string) => void} out  Prints a line on stdout.
 * @property {(line: string) => void} err  Prints a line on stderr.
 * @property {(code: number) => void} setExitCode  Sets the exit code.
 */

/**
 * Makes the real run's makers.
 * @returns {Makers}
 */
export function realMakers() {
  return {
    host: () => createHost(),
    files: () => settingsFiles(),
    prompts: () => createPrompts({ yes: false }),
    out: (line) => console.log(line),
    err: (line) => console.error(line),
    setExitCode: (code) => {
      process.exitCode = code;
    },
  };
}

/**
 * Makes a command's action. It prints the notice about blind signing,
 * loads the settings and gathers what the command works with, runs the
 * command, and sets the exit code. An error prints its reason on stderr
 * and exits 1, without a stack trace.
 * @param {Makers} makers  The makers.
 * @param {string} name  The command.
 * @param {(run: object, options: object) => Promise<number>} work  The
 *   command's work.
 * @returns {(options: object) => Promise<void>}
 */
function action(makers, name, work) {
  return async (options) => {
    makers.err(BLIND_SIGNING_NOTICE);
    let code;
    try {
      const files = makers.files();
      const run = {
        host: makers.host(),
        files,
        settings: loadHarvestSettings(files),
        schema: readHarvestSchema(files),
        prompts: makers.prompts(),
        out: makers.out,
        err: makers.err,
      };
      code = await work(run, options);
    } catch (error) {
      makers.err(`[${name}] ${error.message}`);
      code = 1;
    }
    makers.setExitCode(code);
  };
}

/**
 * Makes commander's parser for an option that gives a setting.
 * @param {Makers} makers  The makers.
 * @param {string} name  The setting.
 * @returns {(value: string) => string}
 */
function settingParser(makers, name) {
  return (value) => {
    const text = value.trim();
    const problem = valueProblem(readHarvestSchema(makers.files()), name, text);
    if (problem !== "") {
      throw new InvalidArgumentError(problem);
    }
    return text;
  };
}

/**
 * Adds the options that give the network and the vote account, which
 * both commands take.
 * @param {Command} command  The command.
 * @param {Makers} makers  The makers.
 * @returns {Command} The command.
 */
function addVoteAccountOptions(command, makers) {
  return command
    .option(
      "--network <network>",
      "the X1 network, mainnet or testnet, whose public rpc the tool " +
        "uses, or the url of another rpc that serves it",
      settingParser(makers, "network"),
    )
    .option(
      "--vote-account <address>",
      "the vote account",
      settingParser(makers, "voteAccount"),
    );
}

/**
 * Adds the commands to the program.
 * @param {Command} program  The program.
 * @param {Makers} makers  The makers.
 */
function addCommands(program, makers) {
  addVoteAccountOptions(
    program
      .command("balance")
      .description(
        "print what the vote account holds, what the X1 network makes it " +
          "keep, and what it can give, and change nothing",
      ),
    makers,
  )
    .addHelpText("after", EXAMPLES.balance)
    .action(action(makers, "balance", runBalance));
  addVoteAccountOptions(
    program
      .command("harvest")
      .summary("withdraw XNT from the vote account to a wallet, in two stages")
      .description(
        "withdraw XNT from the vote account to a wallet, in two stages. " +
          "Stage one reads and checks, and changes nothing. Stage two has " +
          "the solana CLI sign and send the withdrawal. Given every option, " +
          "it asks nothing. Without one, it asks for each one left out, " +
          "offers to save the answers, and asks before stage two",
      ),
    makers,
  )
    .option(
      "--recipient <address>",
      "the wallet the harvest goes to",
      settingParser(makers, "recipient"),
    )
    .option(
      "--authorized-withdrawer <signer>",
      "who signs as the vote account's withdraw authority: a Ledger, as " +
        "usb://ledger?key=0, or a keypair file",
      settingParser(makers, "authorizedWithdrawer"),
    )
    .option(
      "--fee-payer <signer>",
      "who pays the fee, in the same forms",
      settingParser(makers, "feePayer"),
    )
    .option(
      "--amount <xnt>",
      "how much to harvest, in XNT, or all",
      parseAmountOption,
    )
    .addHelpText("after", EXAMPLES.harvest)
    .action(action(makers, "harvest", runHarvest));
}

/**
 * Builds the tool's command-line program. Its help opens with what the
 * tool is for and the notice about blind signing, lists the commands and
 * options, gives examples, and ends with the exit codes. So does each
 * command's help, with the command's own options and examples. Asked
 * for, the help goes to stdout with exit code 0. Run with no command,
 * the program prints the same help. An unknown option or command, or an
 * option's value that doesn't fit, prints the reason and the help to
 * stderr, with exit code 1.
 * @param {Makers} [makers]  What the commands work with: the real run's,
 *   unless a test passes stand-ins.
 * @returns {Command} The program, ready to parse.
 */
export function buildProgram(makers = realMakers()) {
  const program = new Command(PROGRAM_NAME);
  program
    .version(projectVersion(), "-v, --version", "print the version and exit")
    .helpOption("-h, --help", "print this help and exit")
    .addHelpText("beforeAll", `${PURPOSE}\n\n${BLIND_SIGNING_NOTICE}\n`)
    .addHelpText("after", programExamples(oldestNode().major, oldestNodeText()))
    .addHelpText("afterAll", EXIT_CODES)
    .showHelpAfterError()
    .action(() => program.help());
  addCommands(program, makers);
  return program;
}

/**
 * Parses an argument list and runs the command it names.
 * @param {string[]} argv  The arguments, as process.argv gives them.
 * @returns {Promise<Command>} The program, once its command has run.
 */
export function runProgram(argv) {
  return buildProgram().parseAsync(argv);
}
