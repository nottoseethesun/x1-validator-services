# Security

This page records each security decision that needed a person's judgment: when the security audit runs, the security lint's exceptions, and the dependency overrides. It gives each one's reason. The rules come from the security guide of LP Ranger, another project by the same owner, as [CLAUDE.md](../CLAUDE.md) says. How x1-validator-private-rpc protects its api keys, of which it stores only hashes, is in that feature's [Api Key Security](../x1-validator-private-rpc/README.md#api-key-security) section.

## The Audit in CI

`.github/workflows/security-audit.yml` runs three jobs: the security lint, the secret scan, and the audit of the shipped dependencies, which also audits the release of `zizmor` that the lint runs, as [What It Runs](engineering.md#what-it-runs) says. It runs on every push and pull request to main, and once a day. The daily run is there because the advisory database changes on its own, so code nobody touched can start failing, and an archive of `zizmor`'s release on GitHub can be replaced. Validators install from main, so main is the code operators run. The README's security badge shows the latest result.

## Security Lint Exceptions

### Rules Off for the Whole Project

- `security/detect-non-literal-fs-filename`. Its reason is written beside it in `eslint-security.config.js`.

### One-Line Exceptions

None yet. Each one is written in the code as `eslint-disable-next-line <rule> -- Safe: <reason>`, and listed here with its file and its reason.

## Dependency Advisories

The gate, `npm run check`, which must pass before every commit, fails on a high or critical advisory in the shipped dependencies. Advisories in the dev tools are fixed whenever a fix exists. Each fix below is an override in `package.json`, because the version range of the package that pulls the vulnerable one in leaves the fixed release out:

- `ethers` takes `ws` 8.23.0 or newer. Its own range is `8.21.0`, that version alone. crypto-price-fetchers, the development package that runs `zizmor`, as [What It Runs](engineering.md#what-it-runs) says, pulls `ethers` in.
- `github-actionlint` takes `adm-zip` 0.6.1 or newer. Its own range is `^0.5.16`.
- `markdownlint-cli2` takes `katex` 0.18.2 or newer. `micromark-extension-math`'s range is `^0.16.0`.
