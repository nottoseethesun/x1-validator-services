# x1-validator-harvest-earnings — Commands

Every command of x1-validator-harvest-earnings, what it does, and what to type.

x1-validator-harvest-earnings is a command-line tool that you run on an X1 validator that `x1console` set up, or on another computer, such as your own. It withdraws XNT from the validator's vote account to a wallet, and leaves in the account what the X1 network makes it keep.

Start with the tool's [README](../README.md), which covers running the tool, with an example of each common use. Besides the commands, this file lists every option. Why the tool works as it does is in [`architecture.md`](architecture.md), and its modules and tests are in [`engineering.md`](engineering.md).

---

## Table of Contents

- [Running a Command](#running-a-command)
- [Getting Help on Any Command](#getting-help-on-any-command)
- [The Tool's Commands](#the-tools-commands)

---

## Running a Command

Run each command as the validator's account, from the project's folder, `~/x1-validator-services`, on Node.js 24, which the project's [Get the Code](../../README.md#get-the-code) adds beside the validator's default `node`. `nvm exec 24` runs one command on Node.js 24. The example below runs `balance`, which prints what the vote account can give, and changes nothing:

```bash
cd ~/x1-validator-services
nvm exec 24 node x1-validator-harvest-earnings/src/cli.js balance
```

Once you link the tool's launcher into `~/.local/bin`, as the README's [Type the Tool's Name](../README.md#type-the-tools-name) shows, `x1-validator-harvest-earnings balance` does the same.

Each command also has an `npm` command, named `x1vs-` and the command's name, which [the project's `npm` commands](../../docs/npm-project-commands.md#run-a-features-command-or-a-standalone-tool) list. Run from the project's folder, the first line below does the same as the command above. A command's options go after a `--`, as on the second:

```bash
nvm exec 24 npm run x1vs-balance
nvm exec 24 npm run x1vs-harvest -- --network mainnet
```

A command given every one of its options asks nothing. A command that leaves even one out asks for each one left out, offering your saved setting as the answer, and offers to save your answers. Every run prints the notice about blind signing first.

---

## Getting Help on Any Command

The tool and each of its commands take `--help`, or `-h`. Given `--help`, each one prints what it does, every option it takes, an example of each common use, and what each exit code means, then exits without doing anything else:

```bash
nvm exec 24 -- node x1-validator-harvest-earnings/src/cli.js --help
nvm exec 24 -- node x1-validator-harvest-earnings/src/cli.js harvest --help
```

The tool's own help also lists its commands. Its `--version`, or `-v`, prints the project's version.

---

## The Tool's Commands

Each option gives a setting, which the README's [Configure](../README.md#configure) section describes, except `--amount`. `--network` takes `testnet`, the shipped default, or `mainnet`, for that X1 network's public rpc, or the url of another rpc that serves the network. Each run of a command ends with a command, on a line of its own, that runs it again later with every option the run had, as the README's [Run](../README.md#run) says. Exit code 0 means the command did its work. Exit code 1 means it stopped, and its output says why: a value was refused, the `solana` CLI wasn't there, or its install, a read or the CLI failed, there was nothing to harvest, or you answered no or pressed Ctrl-C at a question.

| Command | Options | Description | Example |
| ------- | ------- | ----------- | ------- |
| `harvest` | `--network <network>`, `--vote-account <address>`, `--recipient <address>`, `--authorized-withdrawer <signer>`, `--fee-payer <signer>`, `--amount <xnt>` | Withdraws XNT from the vote account to the recipient, in two stages. Stage one moves no XNT: it checks that the recipient isn't the vote account, that each signer's keypair file is there, and that the `solana` CLI is on the computer. When the CLI isn't, a run that asks questions offers to install it, and a run given every option stops, with the command that installs it. Stage one then reads the vote account, and prints what it holds, what it must keep, and what it can give. It also reads the recipient's balance, and warns you when it's 0, since that's what a mistyped address looks like. The amount is then checked against what the vote account can give, and refused, with the figures, when it's more. Stage two runs the `solana` CLI's `withdraw-from-vote-account` on your terminal, so the Ledger's request to approve reaches you, then prints the new balances. `--amount` takes an amount of XNT, with up to 9 digits after the point, or `all`, for everything the vote account can give. A run that asked questions asks before stage two. [Run](../README.md#run) says more. | `nvm exec 24 node x1-validator-harvest-earnings/src/cli.js harvest` · `nvm exec 24 node x1-validator-harvest-earnings/src/cli.js harvest --amount all` · `nvm exec 24 node x1-validator-harvest-earnings/src/cli.js harvest --network mainnet` |
| `balance` | `--network <network>`, `--vote-account <address>` | Runs `harvest`'s stage one alone, without the recipient and the signers: it reads the vote account, and prints what it holds, what it must keep, and what it can give. It changes nothing and signs nothing. | `nvm exec 24 node x1-validator-harvest-earnings/src/cli.js balance` · `nvm exec 24 node x1-validator-harvest-earnings/src/cli.js balance --network mainnet` |
