/**
 * @file x1-validator-harvest-earnings/test/cli.test.js
 * @description
 * Tests the tool's command-line program: its help, and each command's,
 * with examples that use every option they list; the commands doc's
 * table; the version; the refusal of an unknown option and of a value
 * that doesn't fit; and the notice about blind signing that every run of
 * a command prints first. Then tests the real entry point, run as a
 * child process.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createFakeHost } from "../../x1-validator-private-rpc/test/helpers/fake-host.js";
import { scriptedPrompts } from "../../x1-validator-private-rpc/test/helpers/scripted-prompts.js";
import { projectVersion } from "../../x1-validator-private-rpc/src/lib/project-package.js";
import { listedOptions, optionGaps } from "../../test/helpers/help-options.js";
import { AMOUNT_RULE } from "../src/cli/amount.js";
import {
  BLIND_SIGNING_NOTICE,
  buildProgram,
  EXIT_CODES,
} from "../src/cli/program.js";
import { rpcUrlOf } from "../src/lib/rpc.js";
import { readHarvestSchema, settingsFiles } from "../src/lib/settings.js";
import { copyShippedConfig } from "./helpers/config-copies.js";
import {
  chainHost,
  fakeChain,
  RECIPIENT,
  VOTE_ACCOUNT,
  voteAccount,
  wallet,
} from "./helpers/fake-chain.js";

const PURPOSE_START = "Harvests an X1 validator's earnings";

/**
 * Makes stand-in makers, and keeps what the commands print and the exit
 * code they set.
 * @param {object} [parts]  The run's parts.
 * @param {object} [parts.host]  The host: one on an empty chain, unless
 *   given.
 * @param {import("../src/lib/settings.js").SettingsFiles} [parts.files]
 *   The settings' files: copies of the shipped ones, unless given.
 * @returns {{makers: object, out: string[], err: string[],
 *   code: () => number}}
 */
function standInMakers({
  host = chainHost(fakeChain(new Map())),
  files = copyShippedConfig(),
} = {}) {
  const out = [];
  const err = [];
  let code = null;
  const makers = {
    host: () => host,
    files: () => files,
    prompts: () => scriptedPrompts(),
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    setExitCode: (exitCode) => {
      code = exitCode;
    },
  };
  return { makers, out, err, code: () => code };
}

/**
 * Builds the program on stand-in makers, with its exits, and its
 * commands' exits, turned into exceptions, and with what commander
 * prints caught instead of written. commander copies these settings to a
 * command only when it's made, so each command gets them here too.
 * @returns {{program: import("commander").Command, out: () => string,
 *   err: () => string}}
 */
function testProgram() {
  let out = "";
  let err = "";
  const program = buildProgram(standInMakers().makers);
  for (const command of [program, ...program.commands]) {
    command.exitOverride().configureOutput({
      writeOut: (text) => {
        out += text;
      },
      writeErr: (text) => {
        err += text;
      },
    });
  }
  return { program, out: () => out, err: () => err };
}

/**
 * Prints the help of the tool, or of one of its commands.
 * @param {string[]} command  The command's name, or nothing for the
 *   tool's own help.
 * @returns {string} The help.
 */
function printedHelp(command) {
  const { program, out } = testProgram();
  assert.throws(() => program.parse(["node", "cli", ...command, "--help"]), {
    code: "commander.helpDisplayed",
  });
  return out();
}

/**
 * Runs the real entry point with the given arguments, and waits for it.
 * @param {string[]} args  The arguments.
 * @returns {import("node:child_process").SpawnSyncReturns<string>}
 */
function runCli(args) {
  const cliPath = fileURLToPath(new URL("../src/cli.js", import.meta.url));
  return spawnSync(process.execPath, [cliPath, ...args], { encoding: "utf8" });
}

test("help opens with what the tool is for and the notice about blind signing, lists both commands, and ends with the exit codes", () => {
  const help = printedHelp([]);
  assert.ok(help.startsWith(PURPOSE_START), help);
  assert.ok(help.includes(`\n\n${BLIND_SIGNING_NOTICE}\n`), help);
  assert.match(help, /-h, --help +print this help and exit/);
  assert.match(help, /-v, --version +print the version and exit/);
  assert.match(help, /\nExamples:\n {2}x1-validator-harvest-earnings \S/);
  for (const command of ["balance", "harvest"]) {
    assert.match(help, new RegExp(`^  ${command}\\b`, "m"), command);
  }
  assert.ok(help.endsWith(`${EXIT_CODES}\n`), help);
});

test("each command's help gives its own examples, and ends with the exit codes", () => {
  const names = buildProgram(standInMakers().makers).commands.map((command) =>
    command.name(),
  );
  assert.deepEqual(names, ["balance", "harvest"]);
  for (const name of names) {
    const help = printedHelp([name]);
    assert.match(
      help,
      new RegExp(`^Usage: x1-validator-harvest-earnings ${name}\\b`, "m"),
    );
    assert.match(
      help,
      new RegExp(`\\nExamples:\\n {2}x1-validator-harvest-earnings ${name}\\b`),
      name,
    );
    assert.ok(help.endsWith(`${EXIT_CODES}\n`), name);
  }
});

test("the examples in the tool's help and each command's use every option the help lists, but help and version, and only options of the command they run", () => {
  const helps = new Map(
    ["balance", "harvest"].map((name) => [name, printedHelp([name])]),
  );
  for (const [name, help] of helps) {
    assert.deepEqual(optionGaps(help), [], name);
  }
  const toolHelp = printedHelp([]);
  assert.deepEqual(
    optionGaps(toolHelp, {
      listedFor: (command) =>
        listedOptions(helps.get(command.split(" ")[1]) ?? toolHelp).flat(),
    }),
    [],
  );
});

test("the commands doc has a row for each command, naming each option it declares and no other", () => {
  const doc = fs.readFileSync(
    new URL("../docs/project-commands.md", import.meta.url),
    "utf8",
  );
  const rows = new Map(
    [...doc.matchAll(/^\| `([\w-]+)` \| ([^|]*) \|/gm)].map((row) => [
      row[1],
      row[2].match(/(?<![\w-])--?[a-z][\w-]*/g) ?? [],
    ]),
  );
  const { commands } = buildProgram(standInMakers().makers);
  assert.deepEqual(
    [...rows.keys()].sort(),
    commands.map((command) => command.name()).sort(),
  );
  for (const command of commands) {
    const flags = command.options
      .flatMap((option) => [option.long, option.short])
      .filter((flag) => flag !== undefined && flag !== null);
    assert.deepEqual([...rows.get(command.name())].sort(), flags.sort());
  }
});

test("the version option prints the project's version", () => {
  const { program, out } = testProgram();
  assert.throws(() => program.parse(["node", "cli", "--version"]), {
    code: "commander.version",
  });
  assert.equal(out(), `${projectVersion()}\n`);
});

test("run with no command, the program prints its help", () => {
  const { program, out } = testProgram();
  assert.throws(() => program.parse(["node", "cli"]), {
    code: "commander.help",
  });
  assert.ok(out().startsWith(PURPOSE_START));
});

test("an unknown option, a setting's value that doesn't fit, and an amount that isn't one are refused, with the reason", () => {
  const schema = readHarvestSchema(settingsFiles());
  const cases = [
    [
      ["harvest", "--bogus"],
      "commander.unknownOption",
      /unknown option '--bogus'/,
    ],
    [
      ["balance", "--vote-account", VOTE_ACCOUNT.slice(0, -1)],
      "commander.invalidArgument",
      new RegExp(
        `option '--vote-account <address>' argument '${VOTE_ACCOUNT.slice(0, -1)}' is invalid\\. ${schema.properties.voteAccount.description.replaceAll(".", "\\.")}`,
      ),
    ],
    [
      ["harvest", "--amount", "lots"],
      "commander.invalidArgument",
      new RegExp(AMOUNT_RULE.replaceAll(".", "\\.")),
    ],
  ];
  for (const [args, code, message] of cases) {
    const { program, err } = testProgram();
    assert.throws(() => program.parse(["node", "cli", ...args]), {
      code,
      exitCode: 1,
    });
    assert.match(err(), message);
  }
});

test("every run of a command prints the notice about blind signing first, and a failure exits 1 with its reason", async () => {
  const run = standInMakers();
  await buildProgram(run.makers).parseAsync([
    "node",
    "cli",
    "balance",
    "--network",
    "testnet",
    "--vote-account",
    VOTE_ACCOUNT,
  ]);
  assert.equal(run.err[0], BLIND_SIGNING_NOTICE);
  assert.equal(run.code(), 1);
  assert.equal(
    run.err[1],
    `[balance] No account exists at ${VOTE_ACCOUNT}, on the network the ` +
      `rpc at ${rpcUrlOf("testnet")} serves. Check the vote account's ` +
      "address, and that the network you gave is the one the validator " +
      "runs on, mainnet or testnet.",
  );
});

test("a command runs on the settings' files the makers give, and exits 0 when it succeeds", async () => {
  const files = copyShippedConfig(
    JSON.stringify({ voteAccount: VOTE_ACCOUNT }),
  );
  const chain = fakeChain(
    new Map([[VOTE_ACCOUNT, voteAccount({ lamports: 10n ** 10n })]]),
  );
  const run = standInMakers({ host: chainHost(chain), files });
  await buildProgram(run.makers).parseAsync([
    "node",
    "cli",
    "balance",
    "--network",
    "mainnet",
    "--vote-account",
    VOTE_ACCOUNT,
  ]);
  assert.equal(run.code(), 0, run.err.join("\n"));
  assert.ok(run.out.some((line) => line.startsWith("Harvestable:")));
});

/**
 * Runs a command through the program, on a chain, and gives the command
 * for later it printed last, and the options the command declares.
 * @param {ReturnType<typeof fakeChain>} chain  The chain.
 * @param {string} name  The command.
 * @param {string[]} words  Its options, as the shell gives them.
 * @returns {Promise<{line: string, declared: string[]}>}
 */
async function commandForLaterOf(chain, name, words) {
  const run = standInMakers({ host: chainHost(chain) });
  const program = buildProgram(run.makers);
  await program.parseAsync(["node", "cli", name, ...words]);
  assert.equal(run.code(), 0, run.err.join("\n"));
  const declared = program.commands
    .find((command) => command.name() === name)
    .options.map((option) => option.long);
  return { line: run.out.at(-1), declared };
}

test("the command for later that each command ends with gives each option the command declares, in its order, and run again ends with the same command", async () => {
  const chain = fakeChain(
    new Map([
      [VOTE_ACCOUNT, voteAccount({ lamports: 10n ** 10n })],
      [RECIPIENT, wallet(1n)],
    ]),
  );
  const ledger = "usb://ledger?key=0";
  const cases = {
    balance: ["--network", "mainnet", "--vote-account", VOTE_ACCOUNT],
    harvest: [
      ...["--network", "testnet", "--vote-account", VOTE_ACCOUNT],
      ...["--recipient", RECIPIENT, "--authorized-withdrawer", ledger],
      ...["--fee-payer", ledger, "--amount", "1"],
    ],
  };
  for (const [name, args] of Object.entries(cases)) {
    const first = await commandForLaterOf(chain, name, args);
    assert.deepEqual(first.line.match(/(?<= )--[a-z-]+/g), first.declared);
    const words = first.line
      .match(/"[^"]*"|\S+/g)
      .slice(2)
      .map((word) => word.replaceAll('"', ""));
    const again = await commandForLaterOf(chain, name, words);
    assert.equal(again.line, first.line);
  }
});

test("broken settings stop every command, after the notice, naming the problem", async () => {
  const files = copyShippedConfig('{"voteAccount": 5}');
  const run = standInMakers({
    files,
    host: createFakeHost({ respond: () => ({}) }),
  });
  await buildProgram(run.makers).parseAsync(["node", "cli", "harvest"]);
  assert.equal(run.code(), 1);
  assert.equal(run.err[0], BLIND_SIGNING_NOTICE);
  assert.match(
    run.err[1],
    /^\[harvest\] The settings have 1 problem\(s\):\n {2}voteAccount: must be string/,
  );
});

test("the real entry point prints its help to stdout with exit code 0", () => {
  const result = runCli(["--help"]);
  assert.equal(result.status, 0);
  assert.ok(result.stdout.startsWith(PURPOSE_START));
  assert.equal(result.stderr, "");
});

test("the real entry point refuses an unknown option with exit code 1", () => {
  const result = runCli(["harvest", "--bogus"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /unknown option '--bogus'/);
  assert.equal(result.stdout, "");
});
