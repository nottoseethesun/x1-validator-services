# X1 Validator Services

![A humanlike android butler with swept-back hair, glowing blue eyes and glowing blue circuit lines across his face and neck, dressed in a black tuxedo, bow tie and white gloves, holds a silver tray bearing a glowing blue card. Behind him are a wall of brass servants' bells with blue lights, a door marked 443, and a corridor of server racks leading to a door marked 8899. Panels read "API-key access only," "Rate-limited" and "Encrypted traffic," beneath the X1 logo and the words "Your X1 Validator Services Butler." Inspired by Tony (TN-3), the humanlike household robot in Isaac Asimov's story "Satisfaction Guaranteed" (Amazing Stories, 1951).](./assets/images/x1-validator-services-butler_1280-640.png "X1 Validator Services Banner")

*A humanlike android butler with swept-back hair, glowing blue eyes and glowing blue circuit lines across his face and neck, dressed in a black tuxedo, bow tie and white gloves, holds a silver tray bearing a glowing blue card. Behind him are a wall of brass servants' bells with blue lights, a door marked 443, and a corridor of server racks leading to a door marked 8899. Panels read "API-key access only," "Rate-limited" and "Encrypted traffic," beneath the X1 logo and the words "Your X1 Validator Services Butler." Inspired by Tony (TN-3), the humanlike household robot in Isaac Asimov's story "Satisfaction Guaranteed" (Amazing Stories, 1951).*

[![Lint (JS+MD)](https://img.shields.io/github/actions/workflow/status/nottoseethesun/x1-validator-services/ci.yml?branch=main&label=lint)](https://github.com/nottoseethesun/x1-validator-services/actions/workflows/ci.yml)
[![Tests](https://img.shields.io/github/actions/workflow/status/nottoseethesun/x1-validator-services/ci.yml?branch=main&label=tests)](https://github.com/nottoseethesun/x1-validator-services/actions/workflows/ci.yml)
[![Security Audit](https://img.shields.io/github/actions/workflow/status/nottoseethesun/x1-validator-services/security-audit.yml?branch=main&label=security)](https://github.com/nottoseethesun/x1-validator-services/actions/workflows/security-audit.yml)

## Overview

X1 Validator Services holds features: tools for an X1 validator, each in a folder of its own, with a README that gives its install steps and use. The first, x1-validator-private-rpc, is a command-line tool that runs on the validator itself, and makes the validator's rpc private and puts it behind an https url that carries an api key. The second, x1-validator-harvest-earnings, is a command-line tool that withdraws the validator's earnings from its vote account to a wallet. It runs on the validator, or on another computer, such as your own. The project also holds tools that any feature can use, as [Shared Tools](#shared-tools) says.

## Install

Install the code once, then each feature you want. Run every `npm` command from the project root, the folder the clone below makes: all features share its single `node_modules`.

### Get the Code

The project needs Node.js 24 or newer, while `x1console`, an outside program that installs an X1 validator and starts it, runs its own scripts on Node.js 20.0.0. `x1console` installs that one with `nvm`, the Node.js version manager, which holds several versions side by side. So the steps below add the newest Node.js 24 with `nvm install 24`: of the two long-term-support majors CI tests, 24 and 26, the older one, since a validator can't always move to the newest at once. `nvm install` leaves 20.0.0 the default, the one each new login finds first on its PATH. So the commands these docs give start Node.js and `npm` through `nvm exec 24`, which runs them on Node.js 24. A command that asks a program for its help puts `--` after the `24`, as in `nvm exec 24 -- node x1-validator-harvest-earnings/src/cli.js --help`: `nvm` answers a `--help`, `-h` or `help` anywhere on its own command line with its own help, unless a `--` comes before it. `npm ci` installs the packages the project runs on, into `node_modules`.

On the validator, as the validator's account, or, for a feature that runs on another computer, as your own account there, once `git` and `nvm` are installed on it:

```bash
git clone https://github.com/nottoseethesun/x1-validator-services.git ~/x1-validator-services
cd ~/x1-validator-services
git config core.hooksPath .husky
nvm install 24
nvm exec 24 npm ci --omit=dev --ignore-scripts
```

`git config core.hooksPath .husky` has `git` run the project's hooks, from its `.husky` folder. One of them, the `post-merge` hook, runs after each `git pull` that brings new commits. When the pull changed a feature's `breaking-changes.txt`, the hook prints that file, which lists each change that needs a step of yours when you update, newest first.

`--omit=dev` leaves out the development tools, and `--ignore-scripts` skips the `prepare` script, which only a development machine needs: it installs a `git` hook that runs the lint, `npm run lint`, before each commit.

### Each Feature

Each feature's own steps are in its README:

- [x1-validator-private-rpc](x1-validator-private-rpc/README.md)
- [x1-validator-harvest-earnings](x1-validator-harvest-earnings/README.md)

### Shared Tools

The project's `util/` folder holds tools that any feature can use, and that you can run yourself. Each is a script of its own: start it with `nvm exec 24 node` and the script's path, from the project's folder. Each answers `--help`, with the `--` after the `24` that [Get the Code](#get-the-code) explains, such as `nvm exec 24 -- node util/install-solana-cli/index.js --help`. Each also has an `npm` command, named `x1vs-` and the tool's name, such as `nvm exec 24 npm run x1vs-detect-solana-cli`, which [the project's `npm` commands](docs/npm-project-commands.md#run-a-features-command-or-a-standalone-tool) list.

Two of them find the `solana` CLI and install it. The `solana` CLI is the command-line program that signs transactions and sends them to the X1 network, and x1-validator-harvest-earnings needs it. Anza, the company that maintains the CLI, publishes it with an installer, which `x1console` runs on a validator, and which puts the CLI in `~/.local/share/solana/install/active_release/bin`. The CLI's versions are semantic versions, such as `2.2.20`: three numbers, the major, the minor and the patch, compared in that order.

`detect-solana-cli` says whether the CLI is on the computer it runs on. Given `--min-version`, a semantic version, it counts only a CLI of that version or newer, and it refuses a value of another form, such as `2.2`. It looks on the PATH, then in the installer's folder. It prints `true` or `false`, so a script can read the answer, and says on stderr what it found:

```bash
cd ~/x1-validator-services
nvm exec 24 node util/detect-solana-cli/index.js --min-version 2.2.20
```

`install-solana-cli` installs Anza's newest stable release of the CLI, the one `x1console` installs. Given `--solana-version`, it installs another: a version, such as `2.2.20`, or the newest release that matches a range of versions, written as `package.json` writes a dependency's, such as `^2.2.0` or `~2.2.0`. It finds the releases in Anza's list of them on GitHub. As in `package.json`, a pre-release, such as `4.5.0-beta.0`, matches only a range that names a pre-release of the same version. Quote a range that holds a space, `<`, `>` or `|`, such as `">=2.2.0 <2.3.0"`, so that the shell passes it whole. The tool installs even when a CLI is there already, and the installer's folder then holds the release installed.

The tool downloads the build of Anza's installer for the computer's system and processor, and for the release, from Anza's site, `https://release.anza.xyz`, and runs it. Anza builds the installer for Linux on x86-64 processors, and for macOS. On any other computer, the tool stops and says so. The installer downloads the release, a large download. It also adds its folder to the PATH in your shell's start-up file, such as `~/.profile`, so a terminal opened after the install finds the CLI by its name. x1-validator-harvest-earnings offers the same install of the stable release when it doesn't find the CLI:

```bash
cd ~/x1-validator-services
nvm exec 24 node util/install-solana-cli/index.js
nvm exec 24 node util/install-solana-cli/index.js --solana-version ^2.2.0
```

### Credentials

Some features take a credential, which their README names. Credentials go in `.env`, a file in the project root that `git` ignores. Start from the example, and keep the file readable only by you:

```bash
cp .env.example .env && chmod 600 .env
```

Fill it in with an editor rather than with `echo`, which would leave the secret in your shell history.

### Cronitor Alerts

Some features run on a schedule, and at the end of each run send [Cronitor](https://cronitor.io) a check-in, a short web request. Cronitor alerts you when the check-ins stop, so a schedule that broke doesn't go unnoticed. Cronitor watches each feature's check-ins with a monitor, which that feature's README says how to create. One account serves every feature. Set it up once:

1. Create a Cronitor account.
2. In Cronitor, open Settings → Alerts, and edit the notification list your monitors use, usually the default one. Add a Telegram notification, and follow Cronitor's prompts to link your chat.

Cronitor uses its own Telegram bot, so its alerts arrive in a different chat from `x1console`'s.

## Development

`engines`, `>=24`, in `package.json`, gives the project's range of Node.js versions, and every script behind the `npm` commands checks for at least 24.

A development machine needs `npm` 12, and a release of Node.js that `npm` 12 runs on, which [`npm` 12](docs/engineering.md#npm-12) names. Install `npm` 12 once, over the `npm` that Node.js comes with. Then install the project's packages with `npm ci`, which also sets up the `git` pre-commit hook:

```bash
npm install --global npm@12
npm ci
```

For how the project is checked and tested, see **[`docs/engineering.md`](docs/engineering.md)**: the checks that must pass before every commit, the lists of files they read, the tests' rules, CI, and the system test, which runs a feature in an LXD container.

For every `npm` command, what it does, which flags it takes, and a line you can copy, see **[`docs/npm-project-commands.md`](docs/npm-project-commands.md)**.

For a feature's design, see its own references:

- x1-validator-private-rpc: [architecture](x1-validator-private-rpc/docs/architecture.md) and [engineering](x1-validator-private-rpc/docs/engineering.md)
- x1-validator-harvest-earnings: [architecture](x1-validator-harvest-earnings/docs/architecture.md) and [engineering](x1-validator-harvest-earnings/docs/engineering.md)

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) for the full text.
