/**
 * @file test/install-solana-cli.test.js
 * @description
 * Tests the shared install-solana-cli tool, on a fake host: the build of
 * Anza's installer each computer gets; the version asked for, which must
 * be a semantic version or a range of them; the release it picks,
 * Anza's stable one by default, or the newest of Anza's releases that
 * matches the range, from Anza's list, read page by page; the install,
 * which downloads the build into a temporary folder, as a program only
 * its owner can run, runs it on the terminal with the release, and
 * removes the folder; and each way an install fails. Then tests the
 * command that starts the tool, its help, and its refusal of a version
 * that's neither, run as a child process.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { oldestNode } from "../x1-validator-private-rpc/src/lib/node-version.js";
import { cliFolder } from "../util/detect-solana-cli/detect.js";
import {
  DOWNLOAD_ROOT,
  INSTALLER,
  installCommand,
  installerTarget,
  installerUrl,
  installSolanaCli,
  PAGE_SIZE,
  releaseFor,
  RELEASES_URL,
  STABLE,
  versionProblem,
} from "../util/install-solana-cli/install.js";
import { optionGaps } from "./helpers/help-options.js";
import {
  INSTALLER_PROGRAM,
  solanaHost,
  STABLE_VERSION,
  versionLine,
} from "./helpers/solana-host.js";

/** The tool's entry point. */
const ENTRY = fileURLToPath(
  new URL("../util/install-solana-cli/index.js", import.meta.url),
);

/**
 * Anza's releases, newest first, as its list gives their tags: more than
 * a page of them, with pre-releases, and with the 2.2 releases only on
 * the second page.
 */
const RELEASES = [
  "v5.0.0-alpha.2",
  "v4.5.1",
  "v4.5.0",
  "v4.5.0-rc.1",
  "nightly",
  "v4.4.2",
  ...Array.from({ length: PAGE_SIZE }, (_, n) => `v3.0.${PAGE_SIZE - n}`),
  "v2.2.20",
  "v2.2.19",
  "v1.18.26",
];

/**
 * Gives the address of a page of Anza's list.
 * @param {number} page  The page, from 1.
 * @returns {string}
 */
function pageUrl(page) {
  return `${RELEASES_URL}?per_page=${PAGE_SIZE}&page=${page}`;
}

/**
 * Finds the downloads a run made.
 * @param {object} host  The fake host.
 * @returns {object[]}
 */
function downloads(host) {
  return host.calls.filter((call) => call.kind === "downloadFile");
}

/**
 * Gives the full path of the CLI in the installer's folder.
 * @param {object} host  The host.
 * @returns {string}
 */
function inFolder(host) {
  return path.join(cliFolder(host.homeDir()), "solana");
}

test("each computer gets the build of Anza's installer for its system and processor, and one Anza doesn't build for is refused", () => {
  assert.equal(
    installerTarget({ platform: "linux", arch: "x64" }),
    "x86_64-unknown-linux-gnu",
  );
  assert.equal(
    installerTarget({ platform: "darwin", arch: "x64" }),
    "x86_64-apple-darwin",
  );
  assert.equal(
    installerTarget({ platform: "darwin", arch: "arm64" }),
    "aarch64-apple-darwin",
  );
  for (const [platform, arch] of [
    ["linux", "arm64"],
    ["win32", "x64"],
  ]) {
    assert.throws(() => installerTarget({ platform, arch }), {
      message: `Anza builds no installer for ${platform} on ${arch}.`,
    });
  }
  assert.equal(
    installerUrl("v2.2.20", "x86_64-unknown-linux-gnu"),
    `${DOWNLOAD_ROOT}/v2.2.20/${INSTALLER}-x86_64-unknown-linux-gnu`,
  );
});

test("a version to install is a semantic version or a range of them, as package.json writes one, and anything else is refused", () => {
  const good = ["2.2.20", "v2.2.20", "^2.2.0", "~2.2.0", "2.2", "2.x"];
  for (const value of [...good, ">=2.2.0 <3", "^2.2.0 || ^3.0.0"]) {
    assert.equal(versionProblem(value), "", value);
  }
  for (const value of ["", "latest", "stable", "2.2.20.1", "^^2"]) {
    assert.equal(
      versionProblem(value),
      `${value} isn't a version, such as 2.2.20, or a range of them, such ` +
        "as ^2.2.0.",
      value,
    );
  }
});

test("with no version asked for, the release is Anza's stable one, and an exact version is its own release, neither read from Anza's list", async () => {
  const host = solanaHost({ releases: RELEASES });
  assert.equal(await releaseFor(host, ""), STABLE);
  assert.equal(await releaseFor(host, "2.2.20"), "v2.2.20");
  assert.equal(await releaseFor(host, "v2.2.19"), "v2.2.19");
  assert.deepEqual(host.pages, []);
});

test("a range picks the newest of Anza's releases that matches it, from the list read page by page until a page that isn't full, and a pre-release only for a range that names one", async () => {
  const cases = [
    ["^4.0.0", "v4.5.1"],
    ["~4.4.0", "v4.4.2"],
    ["^5.0.0-alpha.0", "v5.0.0-alpha.2"],
    ["~2.2.0", "v2.2.20"],
    ["<2.2.20", "v2.2.19"],
    ["*", "v4.5.1"],
  ];
  for (const [range, release] of cases) {
    const host = solanaHost({ releases: RELEASES });
    assert.equal(await releaseFor(host, range), release, range);
    assert.deepEqual(host.pages, [pageUrl(1), pageUrl(2)], range);
  }
  const full = solanaHost({ releases: RELEASES.slice(0, PAGE_SIZE) });
  assert.equal(await releaseFor(full, "^4.0.0"), "v4.5.1");
  assert.deepEqual(full.pages, [pageUrl(1), pageUrl(2)]);
});

test("a range that no release matches stops with the list's address, and a list that can't be read stops with the reason", async () => {
  await assert.rejects(releaseFor(solanaHost({ releases: RELEASES }), "^9"), {
    message: `None of Anza's releases matches ^9. Their list is at ${RELEASES_URL}.`,
  });
  const failures = [
    [
      async () => {
        throw new Error("getaddrinfo ENOTFOUND api.github.com");
      },
      "getaddrinfo ENOTFOUND api.github.com",
    ],
    [
      async () => ({ status: 403, body: "" }),
      "the site answered with http status 403.",
    ],
  ];
  for (const [httpsGet, reason] of failures) {
    const host = solanaHost({ httpsGet });
    await assert.rejects(releaseFor(host, "^2.2.0"), {
      message: `Couldn't read Anza's releases from ${pageUrl(1)}: ${reason}`,
    });
  }
});

test("the install downloads the build for the computer and the release into a temporary folder, as a program only its owner can run, runs it there with the release, then removes the folder and gives the CLI it put in its folder", async () => {
  for (const version of [undefined, null, ""]) {
    const host = solanaHost({
      machine: { platform: "darwin", arch: "arm64" },
    });
    const said = [];
    const cli = await installSolanaCli(host, version, (line) =>
      said.push(line),
    );
    const [download, ...more] = downloads(host);
    assert.deepEqual(more, []);
    assert.equal(download.url, installerUrl(STABLE, "aarch64-apple-darwin"));
    assert.equal(download.path, path.join(host.makeTempDir(), INSTALLER));
    assert.equal(download.mode, 0o700);
    assert.deepEqual(host.ran, [
      { program: INSTALLER_PROGRAM, args: [STABLE] },
    ]);
    assert.equal(host.files.has(download.path), false);
    assert.deepEqual(host.pages, []);
    assert.deepEqual(said, [
      "Installing the solana CLI's stable release, a large download.",
    ]);
    assert.deepEqual(cli, {
      command: inFolder(host),
      version: versionLine(STABLE_VERSION),
    });
  }
});

test("an install given a version or a range installs the release it picks, in place of the CLI the installer's folder held", async () => {
  const host = solanaHost({ releases: RELEASES, inFolder: STABLE_VERSION });
  const said = [];
  const cli = await installSolanaCli(host, "~2.2.0", (line) => said.push(line));
  const target = installerTarget(host.machine());
  assert.equal(downloads(host)[0].url, installerUrl("v2.2.20", target));
  assert.deepEqual(host.ran[0].args, ["v2.2.20"]);
  assert.deepEqual(said, [
    "Installing the solana CLI's v2.2.20 release, a large download.",
  ]);
  assert.deepEqual(cli, {
    command: inFolder(host),
    version: versionLine("2.2.20"),
  });
  const exact = solanaHost();
  await installSolanaCli(exact, "2.2.19");
  assert.deepEqual(exact.ran[0].args, ["v2.2.19"]);
  assert.deepEqual(exact.pages, []);
});

test("an install stops, with the reason, on a version that's neither a version nor a range, or a computer Anza doesn't build for, before any request", async () => {
  const host = solanaHost({ machine: { platform: "linux", arch: "arm64" } });
  await assert.rejects(installSolanaCli(host, "latest"), {
    message: versionProblem("latest"),
  });
  await assert.rejects(installSolanaCli(host, "^2.2.0"), {
    message: "Anza builds no installer for linux on arm64.",
  });
  assert.deepEqual(host.pages, []);
  assert.deepEqual(downloads(host), []);
});

test("an install whose download fails stops with the reason, runs nothing, and removes its temporary folder", async () => {
  const host = solanaHost();
  const url = installerUrl(STABLE, installerTarget(host.machine()));
  const cases = [
    [
      async () => {
        throw new Error("getaddrinfo ENOTFOUND release.anza.xyz");
      },
      "getaddrinfo ENOTFOUND release.anza.xyz",
    ],
    [
      async () => ({ status: 404, body: "" }),
      "the site answered with http status 404.",
    ],
  ];
  for (const [downloadFile, reason] of cases) {
    const failing = solanaHost({ downloadFile });
    failing.files.set(failing.makeTempDir(), "");
    await assert.rejects(installSolanaCli(failing), {
      message: `Couldn't download Anza's installer from ${url}: ${reason}`,
    });
    assert.deepEqual(failing.ran, []);
    assert.equal(failing.files.has(failing.makeTempDir()), false);
  }
});

test("an install whose installer fails, can't start, or leaves no CLI in its folder stops with the reason, and removes its temporary folder", async () => {
  const failing = solanaHost({ installStatus: 2 });
  await assert.rejects(installSolanaCli(failing), {
    message:
      "Anza's installer stopped with exit code 2, and its output above " +
      "says why.",
  });
  assert.equal(failing.files.has(downloads(failing)[0].path), false);
  const blocked = solanaHost({ installStatus: 127 });
  await assert.rejects(installSolanaCli(blocked), {
    message:
      `Anza's installer couldn't start from ${blocked.makeTempDir()}, the ` +
      "temporary folder it was downloaded to. A system that mounts its " +
      "temporary folders noexec forbids that.",
  });
  const empty = solanaHost({ installerPutsCli: false, onPath: "2.2.20" });
  await assert.rejects(installSolanaCli(empty), {
    message:
      "Anza's installer finished, but no solana CLI is in " +
      `${cliFolder(empty.homeDir())}.`,
  });
});

test("the command that starts the tool runs its entry point on the oldest Node.js the project takes, by its path from ~ when the home folder holds the project", () => {
  const project = path.dirname(path.dirname(path.dirname(ENTRY)));
  const start = `nvm exec ${oldestNode().major} node`;
  assert.equal(
    installCommand(project),
    `${start} ~/${path.relative(project, ENTRY)}`,
  );
  assert.equal(installCommand("/home/validator"), `${start} ${ENTRY}`);
});

test("the tool's help says what it installs and from where, gives an example of each use and its exit codes, and lists no option that no example uses", () => {
  const help = spawnSync(process.execPath, [ENTRY, "--help"], {
    encoding: "utf8",
  });
  assert.equal(help.status, 0, help.stderr);
  assert.ok(help.stdout.startsWith("Installs the solana CLI"));
  assert.ok(help.stdout.includes(DOWNLOAD_ROOT));
  assert.ok(help.stdout.includes(RELEASES_URL));
  const project = path.dirname(path.dirname(path.dirname(ENTRY)));
  const command = `nvm exec ${oldestNode().major} node ${path.relative(project, ENTRY)}`;
  assert.ok(help.stdout.includes(`\nUsage: ${command} [options]\n`));
  assert.ok(help.stdout.includes(`\n  ${command}\n`));
  assert.ok(help.stdout.includes(`\n  ${command} --solana-version 2.2.20\n`));
  assert.ok(help.stdout.includes(`\n  ${command} --solana-version ^2.2.0\n`));
  assert.ok(help.stdout.includes("\nExit codes:\n"));
  assert.deepEqual(optionGaps(help.stdout), []);
});

test("the tool refuses a version that's neither a version nor a range, with exit code 1 and the reason, before it installs anything", () => {
  const run = spawnSync(
    process.execPath,
    [ENTRY, "--solana-version", "latest"],
    { encoding: "utf8" },
  );
  assert.equal(run.status, 1);
  assert.ok(run.stderr.includes(versionProblem("latest")), run.stderr);
  assert.equal(run.stdout, "");
});
