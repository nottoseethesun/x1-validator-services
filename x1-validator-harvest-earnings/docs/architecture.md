# x1-validator-harvest-earnings — Architecture

Why the tool works as it does. The tool's [README](../README.md) says how to run it, and [`engineering.md`](engineering.md) covers its modules and tests.

---

## Table of Contents

- [The Parts](#the-parts)
- [Why the Account Keeps a Reserve](#why-the-account-keeps-a-reserve)
- [How the Harvestable Amount Is Worked Out](#how-the-harvestable-amount-is-worked-out)
- [Why All Is an Exact Amount](#why-all-is-an-exact-amount)
- [Two Stages](#two-stages)
- [When the Tool Asks](#when-the-tool-asks)
- [Saving the Settings](#saving-the-settings)
- [Blind Signing](#blind-signing)

---

## The Parts

A harvest involves four parts besides the tool:

- the vote account, which holds the earnings, and whose withdraw authority alone can move them out
- an rpc, the json-rpc server through which the tool reads the vote account, and the `solana` CLI sends the withdrawal
- the `solana` CLI, which `x1console` installs on the validator, and which builds the withdrawal, has it signed, sends it, and waits until the network confirms it
- the signer: a Ledger that holds the withdraw authority's key, or a keypair file

The tool reads the vote account itself, through the rpc, and leaves the signing and sending to the `solana` CLI. So no key passes through the tool, and the withdrawal is the one the `solana` CLI makes for anyone who runs it by hand.

---

## Why the Account Keeps a Reserve

The X1 network refuses a withdrawal that would leave less than two reserves in a vote account, unless it takes the whole balance, which closes the account. A closed vote account can't vote, so the tool never offers to close one. The two reserves are:

- **The rent-exempt minimum.** Every account on the network must hold at least a minimum balance, which grows with the account's size: its rent-exempt minimum.
- **What the account owes its delegators.** X1's vote accounts can hold rewards for their delegators, the stakers who delegated to the validator, before paying them. The network keeps that amount in the account until it's paid. The rpc reports it, and it's 0 until the network turns that change on. An rpc older than the change reports nothing, and its accounts hold no such rewards.

---

## How the Harvestable Amount Is Worked Out

Stage one reads the vote account, through the rpc's own reading of its data, and reads the rent-exempt minimum for its size. The harvestable amount is the balance, less the rent-exempt minimum and what the account owes its delegators, or 0 when the reserves take the whole balance. Every amount is counted in lamports, the network's whole units, so none is rounded.

The `solana` CLI checks a withdrawal before it asks anyone to sign it. It refuses an amount that would leave less than the rent-exempt minimum of a 3762-byte account, the size of a vote account in its newest form, whatever the account's own size. An older vote account can be smaller, with a smaller minimum. The tool keeps the larger of the two minimums, so an amount the tool accepts passes both the CLI's check and the network's.

The CLI's check makes the refusal before the Ledger asks for an approval. The tool's own check, against the same figures, makes it before the Ledger is involved at all, and says what the account can give.

---

## Why All Is an Exact Amount

The `solana` CLI takes `ALL` as an amount too, but its `ALL` keeps only the rent-exempt minimum in the account, not what it owes its delegators. Once the network holds rewards for delegators, the network would refuse it. So the tool's `all` is the exact amount stage one worked out, in XNT, to the lamport, and the tool passes that amount to the CLI.

---

## Two Stages

Stage one reads and checks everything that can fail before signing: the settings, the `solana` CLI, the vote account, the recipient, the signers' files, and the amount. So a problem stops the run before the Ledger asks for an approval. Stage two signs and sends.

Between the stages, the vote account's balance can change. Rewards land in it at the start of an epoch, the period after which the network pays its rewards, and only the withdraw authority can take XNT out. So a balance that changes between the stages grows, and the amount stays within what the account can give. What it owes its delegators can grow at an epoch's start too. Then the CLI or the network refuses the withdrawal, and nothing moves.

Stage two waits for the `solana` CLI, which waits until the network confirms the withdrawal. If the CLI stops before it sees that, the withdrawal may still go through. So the tool's message after a failure says to run `balance` before trying again, rather than claiming that nothing moved.

---

## When the Tool Asks

A run given every option on the command line asks nothing, so a script can run the tool. A run that leaves even one option out asks for each one left out. Its questions offer the saved setting, or the shipped default, as the answer an empty line gives.

The tool uses a saved setting only when you take it at its question. So a run given only some of its options never fills the rest from the settings file without showing them: a vote account or a recipient saved weeks ago is always on the screen before stage one uses it. A run that asked questions also asks before stage two, since you may not have checked every answer you took.

Each answer and each option's value is checked against the same rule as the setting, from the shipped schema. An address must also stand for exactly 32 bytes, which only decoding it tells. No check can catch a typo that makes another valid address. So stage one warns when the recipient holds nothing: no account exists at an address until XNT reaches it, and the same is true of a mistyped one.

---

## Saving the Settings

A run that asked questions offers to save its settings, once it has them all, before stage one. Only `y` or `yes` saves. When the file already holds them, the tool says so and asks nothing. The amount is never saved, since each harvest picks its own.

The file keeps only the settings that differ from the shipped defaults, and any notes in it. So when an update changes a default, the new default reaches every setting you never changed. The tool writes the file whole or not at all, with a new file that it renames into place, so a run that stops partway leaves the old file.

---

## Blind Signing

A Ledger shows on its screen what it's asked to sign, when its Solana app can read the transaction. When it can't, it signs only with blind signing turned on in the app's settings, and then shows no detail of what it signs. Signing this withdrawal on a Ledger needs blind signing. So each run of a command prints a notice about it first, and stage two reminds you before the Ledger asks. What stage two withdraws, which the tool prints before it starts, is then what you check before you approve.
