# x1-validator-harvest-earnings — Engineering

The tool's modules, the files it reads and writes, and its tests. Read [`architecture.md`](architecture.md) first, for why it works as it does. How the whole project is checked is in the project's [`docs/engineering.md`](../../docs/engineering.md).

---

## Table of Contents

- [Modules](#modules)
- [What It Shares With x1-validator-private-rpc](#what-it-shares-with-x1-validator-private-rpc)
- [Files It Reads and Writes](#files-it-reads-and-writes)
- [Tests](#tests)

---

## Modules

`src/cli.js` is the entry point, and the only file that runs anything as it loads. It checks the Node.js version, then hands the arguments to the program `src/cli/program.js` builds with commander.

| Module | What it holds |
| ------ | ------------- |
| `src/cli/program.js` | The commands and their options, the help texts, the notice about blind signing, and the action that loads the settings and runs a command. Each option's value is checked as commander reads it. |
| `src/cli/choose-settings.js` | Whether a run asks questions, and the questions for the settings the command line leaves out. |
| `src/cli/save-settings.js` | The offer to save a run's settings, and the file it writes. |
| `src/cli/amount.js` | The amount's form, its check against what the vote account can give, and its question. |
| `src/cli/balance.js` | The `balance` command. |
| `src/cli/harvest.js` | The `harvest` command: stage one's checks, with the search for the `solana` CLI and the offer to install it, the amount, and stage two's run of the CLI. |
| `src/cli/report.js` | The rows a command prints, with their values lined up, and the command for later that each run ends with. |
| `src/lib/settings.js` | The settings' files, and the check of a value against its setting's rule. |
| `src/lib/rpc.js` | Each network's public rpc, and the reads from the rpc: a vote account, a balance, and a rent-exempt minimum. |
| `src/lib/harvestable.js` | What a vote account can give. |
| `src/lib/address.js` | Whether a text stands for an address's 32 bytes. |
| `src/lib/xnt.js` | Amounts of XNT, read and written as lamports. |

`bin/x1-validator-harvest-earnings` is the launcher, the same script as every feature's, which the project's root test `test/launchers.test.js` runs.

---

## What It Shares With x1-validator-private-rpc

The project's first feature already had what this tool needs for its host, its questions and its settings, so the tool imports those modules rather than holding copies:

- `src/lib/host.js`, through which every effect goes: running the `solana` CLI, POSTing to the rpc, writing the settings file, and the download and the run of Anza's installer
- `src/cli/prompts.js` and `src/lib/ask-line.js`, which ask on the terminal, and stop the run at Ctrl-C
- `src/lib/settings.js`'s loader, which merges the operator's file over the shipped defaults, checks the result against the schema, and refuses another json file beside the operator's
- `src/lib/node-version.js` and `src/lib/project-package.js`, the Node.js check and the project's version
- `src/lib/command-result.js` and `src/cli/feature-paths.js`'s `homePath`, which spells out a path that starts with `~/`, and `pathFromHome`, which writes one that way

Its tests use that feature's fake host and scripted prompts, from its `test/helpers/`.

It also imports the modules of the project's shared tools, which the project's [Shared Tools](../../README.md#shared-tools) introduces: `util/detect-solana-cli/detect.js`, which finds the `solana` CLI, and `util/install-solana-cli/install.js`, which installs it.

---

## Files It Reads and Writes

| File | Read | Written |
| ---- | ---- | ------- |
| `app-config/app-defaults-for-user-configurable/harvest-earnings.config.json` | each run, for the shipped defaults | never |
| `app-config/app-defaults-for-user-configurable/harvest-earnings.schema.json` | each run, and each option's check | never |
| `app-config/user-configurable/harvest-earnings.config.json` | each run, when it's there | on a yes to the save question, with mode 0600 |

The tool writes nothing else, but Anza's installer, when it installs the `solana` CLI: in a temporary folder, which it removes once the installer is done. The installer puts the CLI in its own folder. The `solana` CLI reads a keypair file when one signs.

---

## Tests

The tests give the tool a stand-in rpc and a fake host whose `solana` CLI moves the stand-in's lamports, in `test/helpers/fake-chain.js`. Its CLI can be missing, until a stand-in for Anza's installer puts it in the installer's folder. So no test reads the network, installs or runs the `solana` CLI, or signs anything. `test/helpers/config-copies.js` copies the shipped settings' files into a temporary folder, so no test reads the operator's own file.

| Test file | What it covers |
| --------- | -------------- |
| `test/harvest.test.js` | Both commands on the stand-in chain: a run given every option, the rpc each network sends the reads and the withdrawal to, a run that asks, each stop, the CLI's failure, a computer without the CLI, with the offer to install it, and the command for later that each run ends with. |
| `test/choose-settings.test.js` | The questions, and the offer to save. |
| `test/amount.test.js` | The amount's form, its check, and its question. |
| `test/rpc.test.js` | The reads, each way one fails, and what a vote account can give. |
| `test/settings.test.js` | Loading the settings, and the check of one value. |
| `test/settings.config-values.test.js` | The shipped settings, which the gate tests before every other test. |
| `test/small-modules.test.js` | Amounts, addresses, and the printed rows. |
| `test/cli.test.js` | The help, the commands doc's table, the options' checks, the notice, the command for later, which gives each option its command declares and runs again to the same command, and the real entry point. |

`test/code-fuzzing.json` lists the changes the gate's code-fuzzing stage makes to the tool's code, each with the test that must catch it.
