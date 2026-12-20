# X1 Validator Services — `npm` Project Commands

Every command defined in `package.json`, what it does, and what to type. Run each one from the project root. Each needs Node.js 24 or newer, and runs on the two long-term-support majors the project supports, 24 and 26, as [Node.js Versions](engineering.md#nodejs-versions) explains.

Companion to [`docs/engineering.md`](engineering.md), which covers how the scripts and the gate work. The gate, `npm run check`, runs the checks that must pass before every commit. This file covers how to drive them.

Each command of the programs the features ship, such as x1-validator-private-rpc's `apply`, and each standalone tool, such as its `nginx` upgrade check, also has an `npm` command, which [Run a Feature's Command or a Standalone Tool](#run-a-features-command-or-a-standalone-tool) lists. Each feature's `docs/project-commands.md` lists its own, with their options: [x1-validator-private-rpc's](../x1-validator-private-rpc/docs/project-commands.md) and [x1-validator-harvest-earnings'](../x1-validator-harvest-earnings/docs/project-commands.md).

---

## Table of Contents

- [Passing Flags](#passing-flags)
- [Getting Help on Any Command](#getting-help-on-any-command)
- [Run a Feature's Command or a Standalone Tool](#run-a-features-command-or-a-standalone-tool)
- [Developer Tools](#developer-tools)
- [Test](#test)
- [Commands That Are Usually Not Run Alone](#commands-that-are-usually-not-run-alone)
- [See Also](#see-also)

---

## Passing Flags

Run a command with `npm run <name>`. `test` also works without `run`. Flags for the script go after a `--` separator. For example, `test:system` runs x1-validator-private-rpc end to end in a throwaway LXD container. Its `--keep` keeps the container after the test, so you can look inside:

```sh
npm run test:system -- --keep
```

The `--` is what tells `npm` that the rest belongs to the script rather than to `npm` itself. Without it, `npm run test:system --keep` hands `--keep` to `npm`, which has no flag of that name. So `npm` 12, which a development machine uses, as [`npm` 12](engineering.md#npm-12) says, stops with an error, and the script never runs.

---

## Getting Help on Any Command

Every command runs one of the project's scripts, a feature's command or a standalone tool, and takes `--help`, or `-h`. It prints the flags, an example of each common use, and the exit codes, and exits without doing anything:

```sh
npm run check -- --help
npm run lint -- --help
npm test -- --help
npm run test:system -- --help
npm run x1vs-harvest -- --help
```

The help is made from the flags each script, command or tool declares, so the two can't drift apart.

---

## Run a Feature's Command or a Standalone Tool

Each `npm` command here runs a command of a feature's tool, or a standalone tool, and takes its flags, after the `--` of [Passing Flags](#passing-flags). Its name is `x1vs-`, for X1 Validator Services, then the command's or the tool's name. The table links each one to the doc that says what it does, with its flags. On a validator, put `nvm exec 24` before `npm`, as in `nvm exec 24 npm run x1vs-url`: the validator's default `node` is too old, as x1-validator-private-rpc's [Running a Command](../x1-validator-private-rpc/docs/project-commands.md#running-a-command) explains.

| Command | Runs |
| ------- | ---- |
| `x1vs-apply` | x1-validator-private-rpc's [`apply`](../x1-validator-private-rpc/docs/project-commands.md#the-tools-commands) |
| `x1vs-ensure` | x1-validator-private-rpc's [`ensure`](../x1-validator-private-rpc/docs/project-commands.md#the-tools-commands) |
| `x1vs-add-api-key` | x1-validator-private-rpc's [`add-api-key`](../x1-validator-private-rpc/docs/project-commands.md#the-tools-commands) |
| `x1vs-remove-api-key` | x1-validator-private-rpc's [`remove-api-key`](../x1-validator-private-rpc/docs/project-commands.md#the-tools-commands) |
| `x1vs-url` | x1-validator-private-rpc's [`url`](../x1-validator-private-rpc/docs/project-commands.md#the-tools-commands) |
| `x1vs-ensure-there-is-at-least-one-rpc-api-key` | x1-validator-private-rpc's [`ensure-there-is-at-least-one-rpc-api-key`](../x1-validator-private-rpc/docs/project-commands.md#the-tools-commands) |
| `x1vs-turn-off-private-rpc` | x1-validator-private-rpc's [`turn-off-private-rpc`](../x1-validator-private-rpc/docs/project-commands.md#the-tools-commands) |
| `x1vs-turn-on-private-rpc` | x1-validator-private-rpc's [`turn-on-private-rpc`](../x1-validator-private-rpc/docs/project-commands.md#the-tools-commands) |
| `x1vs-undo-apply` | x1-validator-private-rpc's [`undo-apply`](../x1-validator-private-rpc/docs/project-commands.md#the-tools-commands) |
| `x1vs-validate-nginx-upgrade` | x1-validator-private-rpc's standalone tool [`validate-nginx-upgrade`](../x1-validator-private-rpc/docs/project-commands.md#the-standalone-tools) |
| `x1vs-check-my-private-rpc` | x1-validator-private-rpc's standalone tool [`check-my-private-rpc`](../x1-validator-private-rpc/docs/project-commands.md#the-standalone-tools) |
| `x1vs-harvest` | x1-validator-harvest-earnings' [`harvest`](../x1-validator-harvest-earnings/docs/project-commands.md#the-tools-commands) |
| `x1vs-balance` | x1-validator-harvest-earnings' [`balance`](../x1-validator-harvest-earnings/docs/project-commands.md#the-tools-commands) |
| `x1vs-detect-solana-cli` | the shared standalone tool [`detect-solana-cli`](../README.md#shared-tools) |
| `x1vs-install-solana-cli` | the shared standalone tool [`install-solana-cli`](../README.md#shared-tools) |

For example, `npm run x1vs-harvest -- --network mainnet` runs `harvest` on mainnet, and `npm run x1vs-install-solana-cli -- --solana-version ^2.2.0` installs the newest release of the `solana` CLI that matches `^2.2.0`.

---

## Developer Tools

Formatting and the code checks a change is written against.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `format` | — | Prettier rewrites every JavaScript file it would change. Run it when the lint or the gate reports unformatted JavaScript. For json or yaml, run `lint:fix`. | `npm run format` |
| `knip:files` | — | Lists every JavaScript file nothing imports, which the gate fails on. It runs `knip`, a package that finds files and code nothing uses, through `scripts/check-unused-files.js`. It never lists an entry point in `knip.config.js`, every test helper among them. Run it alone, such as after moving or deleting a file. | `npm run knip:files` |
| `lint` | — | The gate's lint, format, dead-code and security checks, without the tests and the dependency audits, with a summary. The pre-commit hook runs it. | `npm run lint` |
| `lint:fix` | — | The same checks, with each tool rewriting what it can fix. | `npm run lint:fix` |

---

## Test

The checks and tests. `check` runs all of them but the system test.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `audit:deps` | — | `npm audit` over the dependencies that ship, failing on a high or critical advisory. The gate and the Security Audit workflow run it. | `npm run audit:deps` |
| `audit:deps:all` | — | The same audit over every dependency, development tools included. The gate saves this report, and doesn't fail on it. | `npm run audit:deps:all` |
| `audit:secrets` | — | `secretlint`, for credentials committed by mistake. | `npm run audit:secrets` |
| `audit:security` | — | ESLint with the security rules in `eslint-security.config.js`: they flag code patterns that often lead to a vulnerability, strings random enough to be keys, and `console` calls that pass a value named like a secret. | `npm run audit:security` |
| `audit:zizmor` | — | Downloads every archive of the release of `zizmor` that the lint runs, and fails on one whose SHA-256, or its program's, isn't the one crypto-price-fetchers pins. It runs nothing. The gate and the Security Audit workflow run it. [What It Runs](engineering.md#what-it-runs) says more. | `npm run audit:zizmor` |
| `check` | — | The full gate, with a summary. [The Gate](engineering.md#the-gate) says what it runs, and when it must pass. | `npm run check` |
| `format:check` | — | Prettier in check mode: lists the JavaScript files it would change, and changes none. | `npm run format:check` |
| `test` | — | Every test once, without the gate's other checks, for quick runs while working. Only `check` counts before a commit. | `npm test` |
| `test:coverage` | — | Every test once, with a coverage summary. | `npm run test:coverage` |
| `test:fuzzing` | — | Code-fuzzing: checks that the tests catch each feature's code-fuzzing changes, and the shared tools', small changes to its code, made in memory, each paired with the test file that must fail when the change is made. It runs without the rest of the gate, such as after you add a change to a feature's list, `test/code-fuzzing.json`. `check` runs it last. [Code-Fuzzing](engineering.md#code-fuzzing) says more. | `npm run test:fuzzing` |
| `test:system` | `--keep` | x1-validator-private-rpc end to end, then a real install of the `solana` CLI with the shared tools, in a throwaway LXD container, never on a validator. Not part of `check`. `--keep` leaves the container for a look inside. Its feature's README says what it needs, in [Test](../x1-validator-private-rpc/README.md#test). | `npm run test:system` · `npm run test:system -- --keep` |
| `test:watch` | — | Runs the tests again on every change. | `npm run test:watch` |

`check`, `test`, `test:coverage` and `test:watch` fail a test still running after a minute, by name, and go on with the rest of its file. [Tests](engineering.md#tests) says why, and which hangs the limit can't end.

---

## Commands That Are Usually Not Run Alone

`npm` runs these on its own.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `prepare` | — | Runs after `npm install` or `npm ci`, and sets up the project's `git` hooks: the pre-commit hook, which runs `npm run lint`, and the `post-merge` hook, which prints a feature's `breaking-changes.txt` when a `git pull` changes it. It runs `husky`, the package that installs `git` hooks, through `scripts/prepare.js`. Run it by hand only to set the hooks up again. On a validator, `npm ci --ignore-scripts` skips it, and the install points `git` at the hooks' folder itself, as the README's [Get the Code](../README.md#get-the-code) says. | automatic · `npm run prepare` |

---

## See Also

- [`docs/engineering.md`](engineering.md): how the gate, the tests and the system test work.
- [x1-validator-private-rpc's README](../x1-validator-private-rpc/README.md) and [x1-validator-harvest-earnings' README](../x1-validator-harvest-earnings/README.md): each feature's own commands.
- [`CLAUDE.md`](../CLAUDE.md): the conventions every change follows.
- [`docs/security.md`](security.md): the security checks' exceptions, and the dependency overrides.
