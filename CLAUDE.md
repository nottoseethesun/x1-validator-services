# CLAUDE.md

This file guides Claude Code, and anyone else working in this repository.

## Purpose

X1 Validator Services is a home for features for an X1 validator, whose code runs on the validator itself, or, where a feature allows it, on another computer. Each feature lives in a sub-directory of its own. The validator is set up by `x1console`, the program that installs it and starts it.

The first feature is x1-validator-private-rpc. It's a command-line tool that makes the validator's rpc private and puts it behind an https url that carries an api key. Its `apply` command sets all of that up on the validator. Its design is in its `docs/architecture.md` and `docs/engineering.md`.

The second feature is x1-validator-harvest-earnings. It's a command-line tool that withdraws the validator's earnings from its vote account to a wallet, through the `solana` CLI, and leaves in the account what the X1 network makes it keep. It runs on the validator or on another computer, and offers to install the `solana` CLI where it's missing, through the shared tools `util/detect-solana-cli` and `util/install-solana-cli`. It imports x1-validator-private-rpc's host, prompts and settings loader rather than holding copies. Its design is in its `docs/architecture.md` and `docs/engineering.md`.

## Conventions

[LP Ranger](https://github.com/nottoseethesun/lp-ranger)'s conventions are the authority for this project. They cover code style, tests, the gate, security, docs, the `git` workflow and how to work with the owner. The gate is the set of checks that must pass before every commit and every push, `npm run check` here. Read LP Ranger's conventions in this order:

1. its `CLAUDE.md`
2. its `docs/claude/CLAUDE-*.md` guides, skipping `CLAUDE-DISCLOSURES.md`, and `CLAUDE-ENGLISH-AUDIT.md`, which this project keeps its own version of, below
3. its `docs/claude/memory/MEMORY.md`, and the `feedback_*` notes it lists

Skip what belongs to LP Ranger's own domain: EVM, chains, pools and positions, its dashboard and its CSS. This file keeps no copy of LP Ranger's rules, so the two can't drift apart. It records only where this project differs, below.

## Where This Project Differs From LP Ranger

- **ES modules.** Every file is an ES module. Translate LP Ranger's CommonJS examples: `import` and `export`, file extensions in relative imports, and `fileURLToPath(import.meta.url)` where LP Ranger uses `__dirname`.
- **Node.js versions.** The whole project, its features and its tools, supports one range: Node.js 24 or newer, as `engines`, `>=24`, in `package.json` says. CI tests the two long-term-support majors in that range, on the newest release of each: the newest major, 26 now, and the one two majors before it, 24. Every script and every `npm run` target must run on both. On a validator, the features run on the older one, 24, since a validator can't always move to the newest at once. `x1console`'s own Node.js 20.0.0 stays there too, for `x1console`'s scripts, and `nvm` holds both. eslint-plugin-n holds all the code to the oldest version `engines` allows. No tool, the build included, pins a Node.js version: `engines` takes a minor only when a tool truly needs one. The scripts in `scripts/`, the features' programs and the system test's container take the minimum from `engines`, and each script and program stops on an older Node.js. When a newer major becomes long-term-support, `engines`, the Node.js versions in the three workflows, CI, Security Audit and System Test, and the docs move up together. Each validator then adds, with `nvm`, the major `engines` now names, and runs `npm ci` and `apply` on it, as a feature's Update steps say.
- **Names that outlive a version.** Moving CI to newer versions, of Node.js or of anything else, never renames a file, a job or a check. Each is named for its role, never for a version's number: CI's jobs are `check-oldest-nodejs-supported` and `check-newest-nodejs-supported`. So a move changes only the version numbers, and the checks the branch protection requires keep their names.
- **Json config files end in `config.json`.** A json file that holds settings for the project's own code has a name that ends in `config.json`: a feature's shipped defaults, its copyable example and the operator's own file, such as `private-rpc.config.json` and `private-rpc.example.config.json`. A schema and apply's dictionary describe settings rather than hold them, so they keep their names. The rule doesn't cover the config file of a tool someone else made, such as secretlint's `.secretlintrc.json`. `test/repo-rules.test.js` fails a settings file named otherwise.
- **Runtime dependencies.** They are commander 15, Ajv 8, dotenv 18, ora 10, which draws the terminal spinner, and semver 7, which reads and compares the `solana` CLI's versions, and picks the release a range asks for. Every other package is a dev dependency.
- **Only the entry point runs at load.** Every module other than a program's entry point only declares imports, constants, functions and exports. Two LP Ranger rules exist only because its modules read settings as they load, so they don't apply here: setting overrides before a module loads, and keeping diagnostic tools from importing shared modules.
- **One repository, several features.** One `package.json` and one `node_modules` at the root serve every feature. Run every `npm` command from the root. Each feature's details go in its own `README.md`. The root `README.md` holds only what applies to the whole project.
- **System tests.** A test that configures a system, with packages, `systemd`, `nginx`, `ufw` or `cron`, runs in an LXD container on the development machine, through `npm run test:system`. No test runs on a validator. Every effect on the system goes through the host, an object that `src/lib/host.js` makes and the code receives as an argument. So unit tests pass a fake host, from `test/helpers/`, instead.
- **`apt`, never `apt-get`.** Code, tests and docs call `apt`, as `x1console` and nginx.org's instructions do, and never `apt-get` or `apt-cache`. Each call from code passes `-o Apt::Cmd::Disable-Script-Warning=true`, which stops `apt` warning that a program runs it.
- **Installs come from `main`.** A validator installs by cloning `main`, and updates to a release or to the newest `main`, as a feature's Update steps say. The owner cuts each release on GitHub, with a tag such as `0.1.0`. The project has no release workflow, no release-notes header and no release audit, so LP Ranger's rules for those three don't apply.
- **The gate.** Its reports go to `tmp/check/`. Besides LP Ranger's coverage rules, it fails a source module that no test loads, since Node.js reports coverage only for the files a test loaded. The list of files held to 95% coverage is in `scripts/check.js`. Its last stage, code-fuzzing, makes small changes to each feature's code, and the shared tools', in memory, and checks that a test fails for each.
- **Program names in backticks.** Every Markdown doc writes a program's name in backticks, as it's typed on the command line: `nginx`, `systemd`, `apt`, `ufw`, `git`, `cron`, `x1console`, `npm`. That holds in headings, tables and link text too, and inside terms such as the `cron` job or the tool's `git` hook. A product's name in its own spelling, such as Node.js, ESLint, LXD or Ubuntu, stays plain, and so does a site or a service, such as nginx.org or Let's Encrypt. A feature's own name stays plain, except as a command.
- **Each tool introduced once.** A basic tool or term, one the project's texts name and the project doesn't own, such as `git`, `npm`, Node.js or an outside service, is introduced only in `docs/glossary.md`. A part of the project is introduced in its home doc: a feature's commands, such as `apply` or `ensure`, its standalone tools, and each `npm run` target and the script it runs. A help text or a message, which its reader sees alone, introduces what that reader needs in a few words. An introduction starts from the big picture, gives a few words that explain the context, or an example scenario in which the tool would be used, and explains in precise language, with no AI slop, such as an adjective where the reader needs an explanation. [Introduce Each Tool Once](docs/claude/CLAUDE-ENGLISH-AUDIT.md#introduce-each-tool-once) gives the rule in full.
- **One home for each fact.** Each fact lives in one text, and the others link to its heading. [One Home for Each Fact](docs/claude/CLAUDE-ENGLISH-AUDIT.md#one-home-for-each-fact) names the home of each kind of fact.
- **Complete help.** LP Ranger asks every program to answer `--help` and `-h`. Here the help must also be complete: it lists every option the program takes, and gives usage examples, with one for each common use. It holds for every `npm run` target, `prepare` included, which `npm install` runs to set up the `git` pre-commit hook, and for every command-line tool in the project: a feature's tool and each of its commands, its standalone tools, and each script in `scripts/` that's run by its path, even one that only other scripts run. An `npm run` target that needs another program, such as `knip`, `npm audit` or `husky`, runs it through a script of the project's, so its `--help` is the project's own. Tests fail a target that runs no such script, a help that gives no examples, a help with an option, other than `--help` and `--version`, that none of its examples uses, and an example that uses an option the help of the command it runs doesn't list, so the gate keeps them complete.
- **An `npm` command for each command.** Each command of a feature's tool, and each standalone tool, has an `npm run` target that runs it, named `x1vs-`, for X1 Validator Services, and the command's name, or the name of the standalone tool's folder, such as `npm run x1vs-harvest` and `npm run x1vs-detect-solana-cli`. `test/script-help.test.js` fails a command or a tool left without one.
- **The security pass.** `security/detect-non-literal-fs-filename` is off for the whole project. Its reason is beside it in `eslint-security.config.js`. [docs/security.md](docs/security.md) lists every exception and every dependency override.
- **Audits are led by the code.** An audit looks first for code bugs, and each one it finds gets a known-bug test, a test that passes while the bug is there. It reports a text, whether a doc, a help, a message, a JSDoc block, a comment or a test title, only for a wrong fact, a missing turning point, or a passage that would mislead. It leaves the wording alone unless the owner asks for an English audit. The loop of fresh readers checks only a big rewrite: a new doc, a rewrite of a whole section or more, or an audit report that rewrites text at that scale. Every audit follows [docs/claude/CLAUDE-ENGLISH-AUDIT.md](docs/claude/CLAUDE-ENGLISH-AUDIT.md), the owner's guide to audits, adapted to this project, which gives these rules in full, with the standard each text meets, how each claim is checked against the code, and how a fix is written.

## Layout

```text
package.json             one for the whole project
eslint.config.js         the main lint rules
eslint-security.config.js  the security pass
knip.config.js           the unused-file check
scripts/                 the gate and the runners of the tools
  lint-targets.js        the file lists the checks share
test/                    tests of the project's own tooling and of its shared tools, with the shared tools' code-fuzzing list
  helpers/               the check of a help's examples against its options, which every test of a help uses
util/                    standalone tools that any feature can use
  detect-solana-cli/     says whether the `solana` CLI is here, of a minimum version if given; the harvest tool uses its search
  install-solana-cli/    installs the `solana` CLI with Anza's installer: its stable release, or the version or range asked for; the harvest tool offers it
eslint-rules/            this project's lint rules
docs/                    project-wide docs, the engineering reference among them
  claude/                guides for Claude Code, such as how to audit the English
x1-validator-private-rpc/
  README.md              the feature's install steps and use
  breaking-changes.txt   each change an install must act on when it updates, newest first, under its commit's date
  app-config/            shipped settings, their schema and apply's dictionary of the changes it can make on the machine; per-install overrides
  docs/                  its commands, its architecture, its engineering reference, and the manual domain setup
  examples/              a copyable example of each file apply renders
  certs/                 Let's Encrypt's staging roots, for apply --acme-staging
  bin/                   the tool's launcher, which runs it on the Node.js `engines` names
  src/cli.js             its entry point
  src/cli/               the commands' modules, which the entry point loads
  src/lib/               modules shared by its programs, the host included
  src/njs/               the key check nginx runs, installed as is
  util/validate-nginx-upgrade/  the first install step, a standalone tool that proves an nginx upgrade keeps a keyed url working
  util/check-my-private-rpc/    a one-off check of the keyed url, a standalone tool
  test/                  its tests; helpers/ holds the fake hosts
  app-data/, logs/, tmp/ made on the validator; git ignores them
x1-validator-harvest-earnings/
  README.md              the feature's use
  breaking-changes.txt   each change an install must act on when it updates, as private-rpc's
  app-config/            shipped settings, their schema and an example; per-install overrides, which its save question writes
  docs/                  its commands, its architecture and its engineering reference
  bin/                   its launcher, the same script as every feature's
  src/cli.js             its entry point
  src/cli/               the commands' modules
  src/lib/               the rpc reads, the harvestable amount, its settings, addresses and amounts
  test/                  its tests; helpers/ holds the stand-in rpc and chain
```

Entry points sit directly in a feature's `src/`, and standalone tools in its `util/`. A standalone tool that any feature can use sits in the root's `util/`, in a folder whose `index.js` is its entry point, and the gate checks it as it does a feature's code. Modules sit in folders under `src/`, grouped by the entry point that loads them, with shared ones in `src/lib/`. A new feature joins every check, `npm test` included, when it's added to `FEATURES` in `scripts/lint-targets.js`, and `test/project-files.test.js` fails a feature folder left out of it. It also needs a list of code-fuzzing changes, its `test/code-fuzzing.json`, with at least one entry, or the gate fails: `test/code-fuzzing.test.js` checks each feature's list.

## Commands

`npm run check` is the gate. It must pass before every commit and every push. Every `npm` command, with its options and an example, is in [docs/npm-project-commands.md](docs/npm-project-commands.md). How the gate, the tests and the system test work is in [docs/engineering.md](docs/engineering.md). Each feature's design is in its `docs/architecture.md` and `docs/engineering.md`.
