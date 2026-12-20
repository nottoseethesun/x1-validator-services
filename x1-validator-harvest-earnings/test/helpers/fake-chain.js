/**
 * @file x1-validator-harvest-earnings/test/helpers/fake-chain.js
 * @description
 * Stand-ins for the tests: addresses that pass the tool's checks, an X1
 * rpc and the accounts it serves, a fake host whose solana CLI moves
 * lamports between them, or is installed by a stand-in for Anza's
 * installer, and a run of a command. The rpc writes lamports
 * as json numbers of any size, as a real one does. Its rent-exempt
 * minimums follow X1 testnet's: 5080 lamports for each byte of an
 * account's data, and for the 128 bytes more that the network counts for
 * every account.
 */

import path from "node:path";
import { cliFolder } from "../../../util/detect-solana-cli/detect.js";
import { INSTALLER } from "../../../util/install-solana-cli/install.js";
import { createFakeHost } from "../../../x1-validator-private-rpc/test/helpers/fake-host.js";
import { scriptedPrompts } from "../../../x1-validator-private-rpc/test/helpers/scripted-prompts.js";
import { VOTE_PROGRAM } from "../../src/lib/rpc.js";
import { readHarvestSchema } from "../../src/lib/settings.js";
import { parseXnt } from "../../src/lib/xnt.js";

/** Stand-in addresses: 43 base58 characters, which stand for 32 bytes. */
export const VOTE_ACCOUNT = "TestVoteAccount".padEnd(43, "1");
export const RECIPIENT = "TestRecipient".padEnd(43, "1");
export const IDENTITY = "TestNode".padEnd(43, "1");
export const WITHDRAW_AUTHORITY = "TestWithdrawAuthority".padEnd(43, "1");

/** The program that owns a wallet. */
const SYSTEM_PROGRAM = "11111111111111111111111111111111";

/** What the stand-in solana CLI prints for its version. */
export const SOLANA_VERSION =
  "solana-cli 2.2.20 (src:00000000; feat:1, client:Tachyon)";

/** What the stand-in for Anza's installer downloads, its program. */
const INSTALLER_PROGRAM = "stand-in for agave-install-init";

/**
 * Gives the rent-exempt minimum of an account, as X1 testnet works it out.
 * @param {number} size  The account's data size, in bytes.
 * @returns {bigint} The minimum, in lamports.
 */
export function rentExemptMinimum(size) {
  return BigInt(size + 128) * 5080n;
}

/**
 * Makes a vote account, as the rpc's jsonParsed reading gives it.
 * @param {object} figures  Its figures.
 * @param {bigint} figures.lamports  Its balance.
 * @param {number} [figures.space]  Its data's size: a vote account's in
 *   its newest form, unless given.
 * @param {string} [figures.owedToDelegators]  What it owes its
 *   delegators, as the rpc writes it. Left out, unless given, as an rpc
 *   older than the field leaves it out.
 * @returns {object}
 */
export function voteAccount({ lamports, space = 3762, owedToDelegators }) {
  const info = {
    authorizedWithdrawer: WITHDRAW_AUTHORITY,
    commission: 100,
    nodePubkey: IDENTITY,
  };
  if (owedToDelegators !== undefined) {
    info.pendingDelegatorRewards = owedToDelegators;
  }
  return {
    lamports,
    owner: VOTE_PROGRAM,
    space,
    data: { program: "vote", parsed: { type: "vote", info }, space },
  };
}

/**
 * Makes a wallet.
 * @param {bigint} lamports  Its balance.
 * @returns {object}
 */
export function wallet(lamports) {
  return { lamports, owner: SYSTEM_PROGRAM, space: 0, data: ["", "base64"] };
}

/**
 * Writes a json-rpc answer, with each BigInt as a json number.
 * @param {unknown} result  The result.
 * @returns {{status: number, body: string}}
 */
function answer(result) {
  const body = JSON.stringify(
    { jsonrpc: "2.0", id: 1, result },
    (_key, value) =>
      typeof value === "bigint" ? JSON.rawJSON(`${value}`) : value,
  );
  return { status: 200, body };
}

/**
 * Makes a stand-in rpc, serving the given accounts.
 * @param {Map<string, object>} accounts  The accounts, by address, which
 *   the stand-in solana CLI changes.
 * @returns {{accounts: Map<string, object>, requests: object[],
 *   postJson: Function}} The accounts, each request the rpc got, and the
 *   fake host's postJson.
 */
export function fakeChain(accounts) {
  const requests = [];
  const postJson = async (url, body, timeoutMs) => {
    requests.push({ url, body, timeoutMs });
    const [first] = body.params;
    const context = { slot: 1 };
    if (body.method === "getAccountInfo") {
      return answer({ context, value: accounts.get(first) ?? null });
    }
    if (body.method === "getBalance") {
      return answer({ context, value: accounts.get(first)?.lamports ?? 0n });
    }
    return answer(rentExemptMinimum(first));
  };
  return { accounts, requests, postJson };
}

/**
 * Moves a withdrawal's lamports, as the solana CLI's would.
 * @param {Map<string, object>} accounts  The chain's accounts.
 * @param {string[]} args  The CLI's arguments.
 */
function withdraw(accounts, [, from, to, amount]) {
  const lamports = parseXnt(amount);
  accounts.get(from).lamports -= lamports;
  const received = accounts.get(to)?.lamports ?? 0n;
  accounts.set(to, wallet(received + lamports));
}

/**
 * Makes a fake host on a stand-in chain. Its solana CLI prints a version,
 * and its withdrawal moves the lamports. A CLI that isn't installed is
 * found nowhere, until the stand-in for Anza's installer, once it's
 * downloaded and run, puts it in the installer's folder, off the PATH.
 * @param {ReturnType<typeof fakeChain>} chain  The chain.
 * @param {object} [how]  How the CLI behaves.
 * @param {boolean} [how.cliInstalled]  Whether the CLI is on the PATH:
 *   yes, unless given.
 * @param {number} [how.withdrawStatus]  The withdrawal's exit code: 0,
 *   unless given.
 * @param {Map<string, string>} [how.files]  The host's files.
 * @returns {object} The host.
 */
export function chainHost(
  chain,
  { cliInstalled = true, withdrawStatus = 0, files = new Map() } = {},
) {
  let cli = cliInstalled === true ? "solana" : "";
  const host = createFakeHost({
    files,
    postJson: chain.postJson,
    downloadFile: async () => ({ status: 200, body: INSTALLER_PROGRAM }),
    respond: (call) => {
      if (call.kind === "run") {
        return call.command === cli
          ? { stdout: `${SOLANA_VERSION}\nmore\n` }
          : { status: 127, stderr: `spawnSync ${call.command} ENOENT` };
      }
      if (path.basename(call.command) === INSTALLER) {
        cli = path.join(cliFolder(host.homeDir()), "solana");
        return { status: 0 };
      }
      if (withdrawStatus === 0) {
        withdraw(chain.accounts, call.args);
      }
      return { status: withdrawStatus };
    },
  });
  return host;
}

/**
 * Makes a run of a command, as the program's action gathers it, and
 * keeps what it prints.
 * @param {object} parts  The run's parts.
 * @param {object} parts.host  The host.
 * @param {import("../../src/lib/settings.js").SettingsFiles} parts.files
 *   The settings' files.
 * @param {object} [parts.settings]  The saved settings: none, unless
 *   given.
 * @param {object} [parts.prompts]  The prompts: ones that answer every
 *   line with nothing and every question no, unless given.
 * @returns {{run: object, out: string[], err: string[]}}
 */
export function testRun({
  host,
  files,
  settings = {},
  prompts = scriptedPrompts(),
}) {
  const out = [];
  const err = [];
  const run = {
    host,
    files,
    settings,
    schema: readHarvestSchema(files),
    prompts,
    out: (line) => out.push(line),
    err: (line) => err.push(line),
  };
  return { run, out, err };
}
