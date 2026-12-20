/**
 * @file util/install-solana-cli/install.js
 * @description
 * Installs the solana CLI with Anza's installer, agave-install-init, the
 * program that Anza's install script downloads and runs. This module
 * does the script's work in Node.js instead, with no shell. It picks the
 * installer's build for this computer's system and processor and for
 * the release, downloads it over https into a temporary folder, as a
 * program only its owner can run, and runs it on the terminal, so that
 * its progress shows. The installer downloads the release, a large
 * download, and puts its programs in the folder detect.js's cliFolder
 * gives. Then the temporary folder is removed.
 *
 * The release is Anza's newest stable one, as x1console's install takes
 * on a validator, unless a version is asked for. A version can be a
 * semantic version, such as 2.2.20, or a range of them, such as ^2.2.0,
 * written as package.json writes a dependency's. npm's semver package
 * picks the newest of Anza's releases that matches it, from Anza's list
 * of its releases on GitHub, the list agave-install-init itself reads.
 * An exact version needs no list.
 *
 * The install-solana-cli tool runs installSolanaCli, and
 * x1-validator-harvest-earnings offers it when it doesn't find the CLI.
 * Every effect goes through the host, so tests pass a fake one.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import semver from "semver";
import { pathFromHome } from "../../x1-validator-private-rpc/src/cli/feature-paths.js";
import { oldestNode } from "../../x1-validator-private-rpc/src/lib/node-version.js";
import { cliFolder, versionOfCli } from "../detect-solana-cli/detect.js";

/** Where Anza serves its releases' downloads. */
export const DOWNLOAD_ROOT = "https://release.anza.xyz";

/** Anza's list of its releases, on GitHub, newest first, by the page. */
export const RELEASES_URL =
  "https://api.github.com/repos/anza-xyz/agave/releases";

/** How many releases a page of the list holds: the most GitHub gives. */
export const PAGE_SIZE = 100;

/**
 * Anza's installer, as its downloads are named before their target, and
 * as the program must be named to install.
 */
export const INSTALLER = "agave-install-init";

/** The release installed when no version is asked for, as Anza names it. */
export const STABLE = "stable";

/** How long a request waits for an answer, and for each part of it. */
const TIMEOUT_MS = 30_000;

/**
 * The installer's build for each system and processor, as Node.js names
 * them, that Anza publishes.
 */
const TARGETS = new Map([
  ["linux x64", "x86_64-unknown-linux-gnu"],
  ["darwin x64", "x86_64-apple-darwin"],
  ["darwin arm64", "aarch64-apple-darwin"],
]);

/**
 * Gives the target of the installer's build for a computer.
 * @param {{platform: string, arch: string}} machine  Its system and its
 *   processor, as Node.js names them.
 * @returns {string} The target, such as x86_64-unknown-linux-gnu.
 * @throws {Error} When Anza builds no installer for them.
 */
export function installerTarget({ platform, arch }) {
  const target = TARGETS.get(`${platform} ${arch}`);
  if (target === undefined) {
    throw new Error(`Anza builds no installer for ${platform} on ${arch}.`);
  }
  return target;
}

/**
 * Says what's wrong with a version asked for.
 * @param {string} value  The version: a semantic version, such as
 *   2.2.20, or a range of them, as package.json writes one, such as
 *   ^2.2.0.
 * @returns {string} "" when npm's semver package reads it, or else why
 *   not.
 */
export function versionProblem(value) {
  return value === "" || semver.validRange(value) === null
    ? `${value} isn't a version, such as 2.2.20, or a range of them, ` +
        "such as ^2.2.0."
    : "";
}

/**
 * Reads a page of Anza's list of its releases.
 * @param {object} host  The host.
 * @param {number} page  The page, from 1.
 * @returns {Promise<object[]>} Its releases, each as GitHub describes it.
 * @throws {Error} When the page can't be read.
 */
async function releasesPage(host, page) {
  const url = `${RELEASES_URL}?per_page=${PAGE_SIZE}&page=${page}`;
  try {
    const answer = await host.httpsGet(url, TIMEOUT_MS);
    if (answer.status !== 200) {
      throw new Error(`the site answered with http status ${answer.status}.`);
    }
    return JSON.parse(answer.body);
  } catch (error) {
    throw new Error(
      `Couldn't read Anza's releases from ${url}: ${error.message}`,
      { cause: error },
    );
  }
}

/**
 * Reads the version of each of Anza's releases, page by page, until a
 * page that isn't full.
 * @param {object} host  The host.
 * @returns {Promise<string[]>} The versions, such as 2.2.20.
 * @throws {Error} When a page can't be read.
 */
async function anzaVersions(host) {
  const versions = [];
  let releases = [];
  for (let page = 1; page === 1 || releases.length === PAGE_SIZE; page += 1) {
    releases = await releasesPage(host, page);
    for (const release of releases) {
      const version = semver.valid(release.tag_name);
      if (version !== null) {
        versions.push(version);
      }
    }
  }
  return versions;
}

/**
 * Picks the release to install: Anza's newest stable release, when no
 * version is asked for, or else the newest of Anza's releases that
 * matches the version asked for, by npm's semver package, as a range in
 * package.json matches.
 * @param {object} host  The host.
 * @param {string} version  The version asked for, or "" for none.
 * @returns {Promise<string>} The release, as Anza names it: stable, or a
 *   version's tag, such as v2.2.20.
 * @throws {Error} When the list can't be read, or no release matches.
 */
export async function releaseFor(host, version) {
  if (version === "") {
    return STABLE;
  }
  const exact = semver.valid(version);
  if (exact !== null) {
    return `v${exact}`;
  }
  const newest = semver.maxSatisfying(await anzaVersions(host), version);
  if (newest === null) {
    throw new Error(
      `None of Anza's releases matches ${version}. Their list is at ` +
        `${RELEASES_URL}.`,
    );
  }
  return `v${newest}`;
}

/**
 * Gives the address of the installer's build for a release.
 * @param {string} release  The release, as releaseFor gives it.
 * @param {string} target  The build's target.
 * @returns {string}
 */
export function installerUrl(release, target) {
  return `${DOWNLOAD_ROOT}/${release}/${INSTALLER}-${target}`;
}

/**
 * Gives the command that runs the install-solana-cli tool on the
 * Node.js the project needs, by the full path of its entry point, with
 * the home folder as ~, so that it runs in any folder.
 * @param {string} homeDir  The home folder.
 * @returns {string}
 */
export function installCommand(homeDir) {
  const entry = fileURLToPath(new URL("index.js", import.meta.url));
  return `nvm exec ${oldestNode().major} node ${pathFromHome(entry, homeDir)}`;
}

/**
 * Downloads the installer's build, as a program only its owner can run.
 * @param {object} host  The host.
 * @param {string} url  The build's address.
 * @param {string} filePath  Where to write it.
 * @returns {Promise<void>}
 * @throws {Error} When the download fails.
 */
async function downloadInstaller(host, url, filePath) {
  let status;
  try {
    status = await host.downloadFile(url, filePath, 0o700, TIMEOUT_MS);
  } catch (error) {
    throw new Error(
      `Couldn't download Anza's installer from ${url}: ${error.message}`,
      { cause: error },
    );
  }
  if (status !== 200) {
    throw new Error(
      `Couldn't download Anza's installer from ${url}: the site answered ` +
        `with http status ${status}.`,
    );
  }
}

/**
 * Runs the installer on the terminal, from the temporary folder.
 * @param {object} host  The host.
 * @param {string} folder  The temporary folder.
 * @param {string} release  The release it installs.
 * @throws {Error} When it can't start, or fails.
 */
function runInstaller(host, folder, release) {
  const status = host.runOnTerminal(path.join(folder, INSTALLER), [release]);
  if (status === 127) {
    throw new Error(
      `Anza's installer couldn't start from ${folder}, the temporary ` +
        "folder it was downloaded to. A system that mounts its temporary " +
        "folders noexec forbids that.",
    );
  }
  if (status !== 0) {
    throw new Error(
      `Anza's installer stopped with exit code ${status}, and its output ` +
        "above says why.",
    );
  }
}

/**
 * Installs the solana CLI with Anza's installer: picks the release,
 * downloads the installer's build for this computer and that release
 * into a temporary folder, runs it on the terminal, and removes the
 * folder. Then it runs the CLI installed, from the installer's folder,
 * for its version.
 * @param {object} host  The host.
 * @param {string} [version]  The version to install: a semantic version,
 *   such as 2.2.20, or a range of them, as package.json writes one, such
 *   as ^2.2.0, for the newest of Anza's releases that matches it, or ""
 *   for Anza's newest stable release.
 * @param {(line: string) => void} [say]  Prints a line for the person:
 *   the release, before the download starts.
 * @returns {Promise<import("../detect-solana-cli/detect.js").FoundCli>}
 *   The CLI installed.
 * @throws {Error} When the version isn't one, the computer has no build,
 *   no release matches, a request or the installer fails, or no CLI is
 *   in the installer's folder after it.
 */
export async function installSolanaCli(host, version = "", say = () => {}) {
  const wanted = version ?? "";
  if (wanted !== "" && versionProblem(wanted) !== "") {
    throw new Error(versionProblem(wanted));
  }
  const target = installerTarget(host.machine());
  const release = await releaseFor(host, wanted);
  say(`Installing the solana CLI's ${release} release, a large download.`);
  const folder = host.makeTempDir();
  try {
    const url = installerUrl(release, target);
    await downloadInstaller(host, url, path.join(folder, INSTALLER));
    runInstaller(host, folder, release);
  } finally {
    host.removeUserTree(folder);
  }
  const command = path.join(cliFolder(host.homeDir()), "solana");
  const installed = versionOfCli(host, command);
  if (installed === "") {
    throw new Error(
      `Anza's installer finished, but no solana CLI is in ` +
        `${cliFolder(host.homeDir())}.`,
    );
  }
  return { command, version: installed };
}
