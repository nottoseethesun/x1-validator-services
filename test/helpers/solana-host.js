/**
 * @file test/helpers/solana-host.js
 * @description
 * A fake host for the tests of the shared tools that find and install
 * the solana CLI. Its CLI can be on the PATH, in the folder of Anza's
 * installer, in both or in neither, each at a version the test gives.
 * A stand-in for Anza's list of its releases on GitHub gives the tags
 * the test lists, a page at a time. A stand-in for Anza's installer,
 * once it's downloaded and run, puts the release it's given in the
 * installer's folder.
 */

import { createFakeHost } from "../../x1-validator-private-rpc/test/helpers/fake-host.js";
import { PAGE_SIZE, STABLE } from "../../util/install-solana-cli/install.js";

/** The version of Anza's stable release, in the stand-in. */
export const STABLE_VERSION = "3.0.6";

/** What the stand-in downloads, the installer's build. */
export const INSTALLER_PROGRAM = "stand-in for agave-install-init";

/**
 * Gives the first line that a solana CLI of a version prints for
 * --version.
 * @param {string} version  The version, such as 2.2.20.
 * @returns {string}
 */
export function versionLine(version) {
  return `solana-cli ${version} (src:6a2f1b0c; feat:3294202862, client:Agave)`;
}

/**
 * Answers each request for a page of Anza's list of its releases, as
 * GitHub does, with only each release's tag.
 * @param {string[]} releases  The tags of Anza's releases, newest first.
 * @returns {(url: string) => Promise<{status: number, body: string}>}
 */
function releasesList(releases) {
  return async (url) => {
    const page = Number(new URL(url).searchParams.get("page"));
    const tags = releases.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const body = JSON.stringify(tags.map((tag) => ({ tag_name: tag })));
    return { status: 200, body };
  };
}

/**
 * Makes the fake host.
 * @param {object} [how]  How the host behaves.
 * @param {string} [how.onPath]  The version of the CLI on the PATH, or
 *   "" for none: none, unless given.
 * @param {string} [how.inFolder]  The version of the CLI in the
 *   installer's folder, or "" for none: none, unless given.
 * @param {number} [how.installStatus]  The installer's exit code: 0,
 *   unless given.
 * @param {boolean} [how.installerPutsCli]  Whether an installer that
 *   exits 0 puts the release in its folder: true, unless given.
 * @param {string[]} [how.releases]  The tags of Anza's releases, newest
 *   first, that its list gives, a page at a time: none, unless given.
 * @param {(url: string) => Promise<object>} [how.httpsGet]  Answers each
 *   request for a page of the list: with that page of `releases`, unless
 *   given.
 * @param {(url: string) => Promise<object>} [how.downloadFile]  Answers
 *   the download: with the installer's build, unless given.
 * @param {{platform: string, arch: string}} [how.machine]  The system
 *   and the processor: the fake host's own, unless given.
 * @returns {object} The host, with `ran`, each run of the installer: the
 *   file that was there when it ran, and its arguments; and `pages`, the
 *   address of each page of the list it asked for.
 */
export function solanaHost({
  onPath = "",
  inFolder = "",
  installStatus = 0,
  installerPutsCli = true,
  releases = [],
  httpsGet,
  downloadFile = async () => ({ status: 200, body: INSTALLER_PROGRAM }),
  machine,
} = {}) {
  const versions = { path: onPath, folder: inFolder };
  const ran = [];
  const pages = [];
  const answer = httpsGet ?? releasesList(releases);
  const host = createFakeHost({
    httpsGet: (url) => {
      pages.push(url);
      return answer(url);
    },
    downloadFile,
    machine,
    respond: (call) => {
      if (call.kind === "runOnTerminal") {
        ran.push({ program: host.files.get(call.command), args: call.args });
        if (installStatus === 0 && installerPutsCli === true) {
          const [release] = call.args;
          versions.folder =
            release === STABLE ? STABLE_VERSION : release.slice(1);
        }
        return { status: installStatus };
      }
      const version =
        call.command === "solana" ? versions.path : versions.folder;
      return version === ""
        ? { status: 127, stderr: `spawnSync ${call.command} ENOENT` }
        : { stdout: `${versionLine(version)}\nmore\n` };
    },
  });
  host.ran = ran;
  host.pages = pages;
  return host;
}
