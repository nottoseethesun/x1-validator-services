/**
 * @file x1-validator-harvest-earnings/src/lib/rpc.js
 * @description
 * Reads from an X1 rpc, the json-rpc server through which a client reads
 * the chain and sends transactions: a vote account, an address's
 * balance, and the rent-exempt minimum of an account of a given size.
 * Each read is one request, POSTed through the host, and none changes
 * anything.
 *
 * A balance comes in lamports, as a json number that can be larger than
 * a JavaScript number holds exactly, so each is read as a BigInt from
 * its own digits.
 *
 * A message names only the rpc url's origin, never its path, which can
 * hold an api key, as a private rpc's url does.
 *
 * The network setting names the rpc: mainnet or testnet, for that X1
 * network's public rpc, or another rpc's url. rpcUrlOf gives the url.
 */

/** How long a read waits for the rpc's answer. */
export const RPC_TIMEOUT_MS = 30_000;

/**
 * Each X1 network's public rpc, the one x1console's network.sh points the
 * solana CLI at.
 */
const NETWORK_RPC_URLS = new Map([
  ["mainnet", "https://rpc.mainnet.x1.xyz"],
  ["testnet", "https://rpc.testnet.x1.xyz"],
]);

/**
 * Gives the url of the rpc that the network setting names.
 * @param {string} network  mainnet or testnet, for that network's public
 *   rpc, or another rpc's url, which is given back as it is.
 * @returns {string} The rpc's url.
 */
export function rpcUrlOf(network) {
  return NETWORK_RPC_URLS.get(network) ?? network;
}

/** The program that owns every vote account. */
export const VOTE_PROGRAM = "Vote111111111111111111111111111111111111111";

/**
 * The keys under which the reads' answers give lamports as a number:
 * an account's balance, the rent-exempt minimum, and getBalance's value.
 */
const LAMPORT_KEYS = new Set(["lamports", "result", "value"]);

/**
 * Reads lamports as a BigInt, from the number's own digits, while
 * JSON.parse reads an answer.
 * @param {string} key  The key.
 * @param {unknown} value  The value, as JSON.parse read it.
 * @param {{source?: string}} context  The value's text in the answer.
 * @returns {unknown}
 */
function readLamports(key, value, context) {
  return typeof value === "number" && LAMPORT_KEYS.has(key)
    ? BigInt(context.source)
    : value;
}

/**
 * Makes one json-rpc call.
 * @param {object} host  The host, whose postJson sends the request.
 * @param {string} rpcUrl  The rpc's url.
 * @param {string} method  The method, such as getBalance.
 * @param {unknown[]} params  Its parameters.
 * @returns {Promise<unknown>} The answer's result.
 * @throws {Error} When the rpc can't be reached, or answers with an
 *   error or with something other than a json-rpc answer.
 */
async function rpcCall(host, rpcUrl, method, params) {
  const { origin } = new URL(rpcUrl);
  const request = { jsonrpc: "2.0", id: 1, method, params };
  let answer;
  try {
    answer = await host.postJson(rpcUrl, request, RPC_TIMEOUT_MS);
  } catch (error) {
    throw new Error(`Couldn't reach the rpc at ${origin}: ${error.message}`, {
      cause: error,
    });
  }
  if (answer.status !== 200) {
    throw new Error(
      `The rpc at ${origin} answered ${method} with http status ${answer.status}.`,
    );
  }
  let reply;
  try {
    reply = JSON.parse(answer.body, readLamports);
  } catch (error) {
    throw new Error(`The rpc at ${origin} answered ${method} with no json.`, {
      cause: error,
    });
  }
  if (reply?.error !== undefined && reply?.error !== null) {
    throw new Error(
      `The rpc at ${origin} refused ${method}: ${reply.error.message}`,
    );
  }
  if (reply?.result === undefined) {
    throw new Error(`The rpc at ${origin} answered ${method} with no result.`);
  }
  return reply.result;
}

/**
 * Reads an address's balance.
 * @param {object} host  The host.
 * @param {string} rpcUrl  The rpc's url.
 * @param {string} address  The address.
 * @returns {Promise<bigint>} Its lamports: 0 when no account is there.
 */
export async function readBalance(host, rpcUrl, address) {
  const result = await rpcCall(host, rpcUrl, "getBalance", [
    address,
    { commitment: "confirmed" },
  ]);
  return result.value;
}

/**
 * Reads the rent-exempt minimum of an account of a given size: the least
 * balance such an account must hold, which a withdrawal must leave in it.
 * @param {object} host  The host.
 * @param {string} rpcUrl  The rpc's url.
 * @param {number} size  The account's data size, in bytes.
 * @returns {Promise<bigint>} The minimum, in lamports.
 */
export function readRentExemptMinimum(host, rpcUrl, size) {
  return rpcCall(host, rpcUrl, "getMinimumBalanceForRentExemption", [size]);
}

/**
 * @typedef {object} VoteAccount
 * @property {bigint} lamports  Its balance.
 * @property {number} size  Its data's size, in bytes.
 * @property {string} identity  The validator's identity, which votes
 *   through it.
 * @property {string} withdrawAuthority  The only address whose signature
 *   lets XNT out of it.
 * @property {bigint} owedToDelegators  The rewards it owes its
 *   delegators and hasn't paid yet, in lamports.
 */

/**
 * Reads a vote account, through the rpc's own reading of its data.
 * @param {object} host  The host.
 * @param {string} rpcUrl  The rpc's url.
 * @param {string} address  The vote account's address.
 * @returns {Promise<VoteAccount>}
 * @throws {Error} When no account is there, or it isn't a vote account,
 *   saying what to check.
 */
export async function readVoteAccount(host, rpcUrl, address) {
  const { origin } = new URL(rpcUrl);
  const result = await rpcCall(host, rpcUrl, "getAccountInfo", [
    address,
    { encoding: "jsonParsed", commitment: "confirmed" },
  ]);
  const account = result.value;
  if (account === null || account === undefined) {
    throw new Error(
      `No account exists at ${address}, on the network the rpc at ` +
        `${origin} serves. Check the vote account's address, and that the ` +
        "network you gave is the one the validator runs on, mainnet or " +
        "testnet.",
    );
  }
  if (account.owner !== VOTE_PROGRAM) {
    throw new Error(
      `${address} isn't a vote account: the vote program doesn't own it, ` +
        `${account.owner} does. Give the validator's vote account.`,
    );
  }
  const parsed = account.data?.parsed;
  if (parsed?.type !== "vote" || typeof parsed?.info !== "object") {
    throw new Error(
      `The rpc at ${origin} doesn't read ${address}'s data as a vote ` +
        "account's, so the tool can't tell what the account must keep.",
    );
  }
  const { info } = parsed;
  return {
    lamports: account.lamports,
    size: account.space,
    identity: info.nodePubkey,
    withdrawAuthority: info.authorizedWithdrawer,
    // An rpc older than the field reads vote accounts that hold no such
    // rewards.
    owedToDelegators: BigInt(info.pendingDelegatorRewards ?? "0"),
  };
}
