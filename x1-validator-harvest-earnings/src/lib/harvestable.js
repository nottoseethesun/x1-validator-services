/**
 * @file x1-validator-harvest-earnings/src/lib/harvestable.js
 * @description
 * Works out how much of a vote account's balance can be harvested: the
 * balance, less what the X1 network makes the account keep. The reasons
 * behind each figure are in the feature's docs/architecture.md.
 *
 * The network refuses a withdrawal that would leave less than two
 * reserves in the account, unless it takes everything, which closes the
 * account. The tool never closes one. The reserves are:
 *
 * - its rent-exempt minimum: the least balance an account of its size
 *   must hold
 * - the rewards it owes its delegators and hasn't paid yet
 *
 * The solana CLI checks a withdrawal before anyone signs it, against the
 * rent-exempt minimum of a 3762-byte account, the size of a vote account
 * in its newest form, whatever the account's own size. So the tool keeps
 * the larger of the two minimums, and its harvestable amount passes both
 * checks.
 */

import { readRentExemptMinimum, readVoteAccount } from "./rpc.js";

/** The size the solana CLI checks a withdrawal's remainder against. */
export const CLI_CHECKED_SIZE = 3762;

/**
 * @typedef {import("./rpc.js").VoteAccount & {
 *   rentExemptMinimum: bigint, harvestable: bigint}} HarvestFigures
 * The vote account, with what it must keep for rent, and what's left to
 * harvest, 0 when the reserves take everything, all in lamports.
 */

/**
 * Reads a vote account, and works out what it can give.
 * @param {object} host  The host.
 * @param {string} rpcUrl  The rpc's url.
 * @param {string} voteAccount  The vote account's address.
 * @returns {Promise<HarvestFigures>}
 */
export async function readHarvestFigures(host, rpcUrl, voteAccount) {
  const account = await readVoteAccount(host, rpcUrl, voteAccount);
  const rentExemptMinimum = await readRentExemptMinimum(
    host,
    rpcUrl,
    Math.max(account.size, CLI_CHECKED_SIZE),
  );
  const kept = rentExemptMinimum + account.owedToDelegators;
  const harvestable = account.lamports > kept ? account.lamports - kept : 0n;
  return { ...account, rentExemptMinimum, harvestable };
}
