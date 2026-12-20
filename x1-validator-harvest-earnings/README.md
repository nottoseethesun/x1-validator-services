# x1-validator-harvest-earnings

A command-line tool that withdraws an X1 validator's earnings from its vote account to a wallet.

## Overview

### What the Tool Is For

An X1 validator has a vote account, an account on the X1 network that holds the validator's votes. It also collects XNT, the network's coin, such as the validator's commission on its stakers' rewards. Only the vote account's withdraw authority, one address, can move that XNT out, by signing a withdrawal. The `solana` CLI, the command-line program that `x1console` installs on the validator, makes and sends such a withdrawal.

x1-validator-harvest-earnings, the tool, harvests the earnings: it withdraws XNT from the vote account to a wallet, with the `solana` CLI. It leaves in the account what the X1 network makes it keep, and refuses an amount that would take more. It works on X1's mainnet and its testnet. It was built on testnet, which it uses unless you name mainnet. It runs on the validator, or on another computer, such as your own, with the Ledger plugged into it.

### How It Works

The tool has two commands. `harvest` withdraws, in two stages:

1. Stage one reads and checks, and moves no XNT. On a computer without the `solana` CLI, it offers to install it, before it reads anything. It reads the vote account through an rpc, the server through which a program reads the X1 network and sends it transactions. It prints what the account holds, what it must keep, and what it can give, which is the most you can harvest.
2. Stage two has the `solana` CLI sign and send the withdrawal, then prints the new balances. A Ledger, the hardware wallet that holds the withdraw authority's key, asks you to approve the withdrawal on its screen first.

`balance` runs stage one alone.

Each command reads its settings, such as the network, `mainnet` or `testnet`, and the vote account's address, from its options. When a run leaves even one option out, the tool asks for each one left out, and offers your saved setting as the answer. It then offers to save your answers, and asks before stage two. A run given every option asks nothing. Each run ends with a command, on a line of its own, that gives every option the run had, for you to copy and run again later. Why the tool works this way is in [`docs/architecture.md`](docs/architecture.md).

---

## Table of Contents

- [Overview](#overview)
- [Prerequisites](#prerequisites)
- [Install](#install)
- [Run](#run)
  - [Usage](#usage)
- [Configure](#configure)
- [Update](#update)
- [Security](#security)
- [Test](#test)
- [Development](#development)

---

## Prerequisites

- A Linux computer to run the tool on: the validator, or another one, such as your own. On a computer without the `solana` CLI, the tool offers to install it, as [Run](#run) says.
- The project's code and Node.js 24, from the project's [Get the Code](../README.md#get-the-code).
- The vote account's withdraw authority, as a Ledger, or as a keypair file on the computer you run the tool on, a file that holds a key, such as the ones `x1console` keeps in `~/.config/solana` on the validator.

With a Ledger, before you harvest:

- Plug the Ledger into the computer you run the tool on, unlock it, and open its Solana app.
- Turn on blind signing in the Solana app's settings. The Ledger needs it to sign this withdrawal. The tool says so too, first, each time it runs.

---

## Install

The tool comes with the project's code, so the project's [Get the Code](../README.md#get-the-code) installs it. It changes nothing on the computer you run it on but the files it writes in its own folder, when you save your settings, and the `solana` CLI, if you have it install that. That install also adds the CLI's folder to the PATH in your shell's start-up file, as the project's [Shared Tools](../README.md#shared-tools) says.

---

## Run

Run `harvest` from the project's folder, on Node.js 24, as the validator's account on the validator, or as your own account on another computer:

```bash
cd ~/x1-validator-services
nvm exec 24 node x1-validator-harvest-earnings/src/cli.js harvest
```

The tool first prints its notice about blind signing. Then it asks for each setting, with its saved setting, or the shipped default, in brackets: press Enter to take it. The first is the network the validator runs on: press Enter for `testnet`, the shipped default, or type `mainnet` for a validator on mainnet. The first time, the vote account and the recipient, the wallet the harvest goes to, have no saved setting, so you type them. On a validator that `x1console` set up, `solana address -k ~/.config/solana/vote.json` prints the vote account's address. Next, the tool offers to save your answers in your settings file, as the answers the next run offers. It saves them only if you answer `y`.

On a computer without the `solana` CLI, stage one then says so, and asks `Install the solana CLI now? [y/N]`. `y` has the project's [`install-solana-cli`](../README.md#shared-tools) install it, a large download, and the run goes on. Any other answer stops the run, and its message gives the command that installs the CLI later.

Stage one then prints what it found:

```text
Vote account:                 <the vote account's address>
Validator identity:           <the validator's identity>
Withdraw authority:           <the withdraw authority's address>
Balance:                      13.034138163 XNT
Rent-exempt minimum:          0.0197612 XNT
Owed to delegators:           0 XNT
Harvestable:                  13.014376963 XNT
Recipient:                    <the wallet's address>
Recipient's balance:          5 XNT
Withdraw authority's signer:  usb://ledger?key=0
Fee payer's signer:           usb://ledger?key=0
Rpc:                          https://rpc.testnet.x1.xyz
solana CLI:                   <the solana CLI's version>
```

Harvestable is the most you can harvest: the balance, less the rent-exempt minimum and what the account owes its delegators, which the network makes it keep. [Why the Account Keeps a Reserve](docs/architecture.md#why-the-account-keeps-a-reserve) says what each one is. If the recipient's balance is 0, the tool warns you: no account exists at that address yet, which is also what a mistyped address looks like. Check the address before you go on, since nobody can spend XNT sent to a mistyped one.

The tool asks for the amount to harvest, in XNT, or `all`, the answer an empty line gives, for everything harvestable. An amount above that is refused, with the figures, and asked for again. Then it prints what stage two withdraws, and asks `Withdraw it now? [y/N]`. Only `y` starts stage two.

Stage two runs the `solana` CLI's `withdraw-from-vote-account`, which asks the Ledger to sign. Approve the withdrawal on the Ledger's screen. Once the network confirms it, the tool prints what it harvested, and both new balances.

Last, the tool prints a command that runs the same harvest again, with every option the run had, your answers and the amount included, on a line of its own:

```text
To run this again later, with the same options:
~/x1-validator-services/x1-validator-harvest-earnings/bin/x1-validator-harvest-earnings harvest --network testnet --vote-account <the vote account's address> --recipient <the wallet's address> --authorized-withdrawer "usb://ledger?key=0" --fee-payer "usb://ledger?key=0" --amount all
```

Copy it to harvest the same way later: given every option, it asks nothing, as [Harvest Without Questions](#harvest-without-questions) says. It names the tool's launcher by its path, so it runs in any folder. Every run ends with such a command once it has its settings, even a run that stopped, and `balance` too. A run that stopped before it had an amount leaves `--amount` out, and the command asks for it.

If the `solana` CLI stops with an error, run `balance`, below, before you try again: a withdrawal can go through even when the CLI stops before it sees the network confirm it.

### Usage

Every command takes `--help`, which lists its options, gives an example of each common use, and says what each exit code means:

```bash
cd ~/x1-validator-services
nvm exec 24 -- node x1-validator-harvest-earnings/src/cli.js harvest --help
```

[`docs/project-commands.md`](docs/project-commands.md) lists each command, with every option.

#### Type the Tool's Name

The tool's launcher, `x1-validator-harvest-earnings/bin/x1-validator-harvest-earnings`, runs the tool on the newest Node.js 24 that `nvm` holds. Once you link it into `~/.local/bin`, typing `x1-validator-harvest-earnings COMMAND` in any folder does the same as `nvm exec 24 node x1-validator-harvest-earnings/src/cli.js COMMAND` in the project's folder. To link the launcher:

```bash
mkdir -p ~/.local/bin
ln -sf ~/x1-validator-services/x1-validator-harvest-earnings/bin/x1-validator-harvest-earnings ~/.local/bin/x1-validator-harvest-earnings
```

Ubuntu's default profile adds `~/.local/bin` to your PATH as you log in, if the folder exists by then. So if typing the tool's name gives `command not found`, log out and back in. The examples below type the tool's name.

#### See What You Can Harvest

`balance` runs stage one alone, without the recipient and the signers. It asks for the network and the vote account, offering your saved settings, prints the vote account's figures, and changes nothing:

```bash
x1-validator-harvest-earnings balance
```

#### Harvest Everything

`--amount all` harvests everything harvestable, without the amount's question:

```bash
x1-validator-harvest-earnings harvest --amount all
```

#### Harvest on Mainnet

`--network` names the X1 network the validator runs on: `testnet`, the shipped default, or `mainnet`. The tool reads the vote account through that network's public rpc, `https://rpc.testnet.x1.xyz` or `https://rpc.mainnet.x1.xyz`, and has the `solana` CLI send the withdrawal there. For a validator on mainnet:

```bash
x1-validator-harvest-earnings harvest --network mainnet
```

To make mainnet the answer the network's question offers, answer yes when the tool offers to save your answers.

#### Harvest Without Questions

A run given every option asks nothing: not the settings, not whether to save them, not whether to install the `solana` CLI, and not whether to start stage two. On a computer without the CLI, it stops, and its message gives the command that installs it. Otherwise stage one runs, the amount is checked against what's harvestable, and stage two starts. With a Ledger, your approval on its screen is then the one stop. With a keypair file, nothing stops the withdrawal. Put the vote account's address in place of `VOTE_ACCOUNT`, and the wallet's in place of `WALLET`:

```bash
x1-validator-harvest-earnings harvest --network testnet --vote-account VOTE_ACCOUNT --recipient WALLET --authorized-withdrawer "usb://ledger?key=0" --fee-payer "usb://ledger?key=0" --amount 12.5
```

Each option's value is checked before anything is read: a value that doesn't fit its setting stops the run, with what it must be. The quotes around `usb://ledger?key=0` keep the shell from reading its `?` as a pattern of file names. The command each run ends with, as [Run](#run) shows, is such a command, with your own values.

---

## Configure

Your settings live in `x1-validator-harvest-earnings/app-config/user-configurable/harvest-earnings.config.json`. The save question writes it for you, or you can start it as a copy of `app-config/app-defaults-for-user-configurable/harvest-earnings.example.config.json`, and put your addresses in place of its two placeholders. The file holds only the settings that differ from the shipped defaults, in `app-config/app-defaults-for-user-configurable/harvest-earnings.config.json`, and the tool merges it over them, setting by setting. `git` ignores it, so your addresses stay out of the repository, and an update's `git pull` leaves the file alone.

A setting is only the answer the tool offers at its question. The tool uses a setting only when the command line gives it, or when you confirm it at its question, so a run never uses a saved setting you didn't see.

| Setting | Option | Shipped default | What it is |
| ------- | ------ | --------------- | ---------- |
| `network` | `--network` | `testnet` | The X1 network the validator runs on, `mainnet` or `testnet`. The tool reads the vote account through that network's public rpc, and the `solana` CLI sends the withdrawal there. To use another rpc that serves the network, such as one of your own, give its url instead. |
| `voteAccount` | `--vote-account` | none | The vote account's address. |
| `recipient` | `--recipient` | none | The wallet's address. |
| `authorizedWithdrawer` | `--authorized-withdrawer` | `usb://ledger?key=0` | Who signs as the withdraw authority: a Ledger, as `usb://ledger?key=0` for its first Solana account, `?key=1` for the second, and so on, or a keypair file's path. |
| `feePayer` | `--fee-payer` | `usb://ledger?key=0` | Who pays the withdrawal's fee, in the same forms. |

What form each setting must have is in the schema beside the defaults, `harvest-earnings.schema.json`. Every command checks the merged settings first, and stops with every problem named. The amount is never saved, since each harvest picks its own.

---

## Update

The tool updates with the project's code. From the project's folder, have `git` run the project's own hooks, as the project's [Get the Code](../README.md#get-the-code) does, so that `git pull` prints each feature's `breaking-changes.txt` the update changes, with the steps it needs. Then get the new code with `git pull`, and install the packages it needs:

```bash
cd ~/x1-validator-services
git config core.hooksPath .husky
git pull
nvm install 24
nvm exec 24 npm ci --omit=dev --ignore-scripts
```

`nvm install 24` installs the newest release of Node.js 24, since the new code may need a newer one than you have. `git pull` leaves your settings file as it is: when an update needs you to change it, the tool's [`breaking-changes.txt`](breaking-changes.txt) says how, and the pull prints it.

---

## Security

- The tool never holds a key. The `solana` CLI asks the Ledger, or reads the keypair file, to sign, and the tool only passes it the signer's place.
- The install of the `solana` CLI runs the installer of Anza, the company that maintains the CLI: a program that the tool downloads over https from Anza's site, as `x1console`'s install does on a validator. Only your account can run it, and the tool deletes it once it's done.
- With blind signing on, the Ledger can sign a transaction without showing what it holds. So check what stage two withdraws, which the tool prints before it asks, before you approve on the Ledger.
- Your settings file holds addresses, which anyone can read on the network. It holds no key, unless the network you save is the url of an rpc that carries one, as a private rpc's url does. The tool writes it so that only your account can read it, and `git` ignores it. The command each run ends with holds the same values, so share it only as you would the file.

---

## Test

`npm test`, run from the project's folder on a development machine, runs the tool's tests with every other test in the project, and the gate, `npm run check`, runs them before every commit. The tests give the tool a stand-in for the rpc, for the `solana` CLI and for Anza's installer, so none of them reads the network, installs anything, or signs anything. The project's system test, `npm run test:system`, runs a real install of the CLI, in a container. The project's [Development](../README.md#development) section says how to set a development machine up.

---

## Development

For why the tool works as it does, see **[`docs/architecture.md`](docs/architecture.md)**: the reserves the vote account keeps, the two stages, and when the tool asks.

For the modules and the tests, see **[`docs/engineering.md`](docs/engineering.md)**.

For how the whole project is checked, see the project's [`docs/engineering.md`](../docs/engineering.md), and for every `npm` command, [`docs/npm-project-commands.md`](../docs/npm-project-commands.md).
