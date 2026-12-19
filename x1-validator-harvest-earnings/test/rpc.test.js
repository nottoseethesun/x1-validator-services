/**
 * @file x1-validator-harvest-earnings/test/rpc.test.js
 * @description
 * Tests the reads from the rpc, through a stand-in rpc: a vote account,
 * a balance and a rent-exempt minimum, each read's request, and each
 * way a read fails. Then tests what a vote account can give: its
 * balance, less its rent-exempt minimum, at the size the solana CLI
 * checks or more, and less what it owes its delegators.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { createFakeHost } from "../../x1-validator-private-rpc/test/helpers/fake-host.js";
import {
  CLI_CHECKED_SIZE,
  readHarvestFigures,
} from "../src/lib/harvestable.js";
import {
  readBalance,
  readRentExemptMinimum,
  readVoteAccount,
  RPC_TIMEOUT_MS,
} from "../src/lib/rpc.js";
import {
  fakeChain,
  IDENTITY,
  RECIPIENT,
  rentExemptMinimum,
  VOTE_ACCOUNT,
  voteAccount,
  wallet,
  WITHDRAW_AUTHORITY,
} from "./helpers/fake-chain.js";

const RPC_URL = "https://rpc.testnet.x1.xyz";

// A private rpc's url carries an api key in its path.
const KEYED_RPC_URL = "https://rpc.example.com/0123456789abcdef/";

/**
 * Makes a fake host whose rpc answers every request the same way.
 * @param {(url: string, body: object) => Promise<object>} postJson  The
 *   rpc's answer.
 * @returns {object}
 */
function hostAnswering(postJson) {
  return createFakeHost({ respond: () => ({}), postJson });
}

test("a vote account is read through the rpc's own reading of its data, as it stands once confirmed", async () => {
  const chain = fakeChain(
    new Map([
      [
        VOTE_ACCOUNT,
        voteAccount({ lamports: 13_034_138_163n, owedToDelegators: "7" }),
      ],
    ]),
  );
  const host = createFakeHost({
    respond: () => ({}),
    postJson: chain.postJson,
  });
  assert.deepEqual(await readVoteAccount(host, RPC_URL, VOTE_ACCOUNT), {
    lamports: 13_034_138_163n,
    size: 3762,
    identity: IDENTITY,
    withdrawAuthority: WITHDRAW_AUTHORITY,
    owedToDelegators: 7n,
  });
  assert.deepEqual(chain.requests, [
    {
      url: RPC_URL,
      body: {
        jsonrpc: "2.0",
        id: 1,
        method: "getAccountInfo",
        params: [
          VOTE_ACCOUNT,
          { encoding: "jsonParsed", commitment: "confirmed" },
        ],
      },
      timeoutMs: RPC_TIMEOUT_MS,
    },
  ]);
});

test("a vote account that an older rpc reads without what it owes its delegators owes nothing", async () => {
  const chain = fakeChain(
    new Map([[VOTE_ACCOUNT, voteAccount({ lamports: 5n })]]),
  );
  const host = createFakeHost({
    respond: () => ({}),
    postJson: chain.postJson,
  });
  const account = await readVoteAccount(host, RPC_URL, VOTE_ACCOUNT);
  assert.equal(account.owedToDelegators, 0n);
});

test("a balance is read exactly, however large, and is 0 where no account is", async () => {
  const large = 9_007_199_254_740_993n;
  const chain = fakeChain(new Map([[RECIPIENT, wallet(large)]]));
  const host = createFakeHost({
    respond: () => ({}),
    postJson: chain.postJson,
  });
  assert.equal(await readBalance(host, RPC_URL, RECIPIENT), large);
  assert.equal(await readBalance(host, RPC_URL, VOTE_ACCOUNT), 0n);
  assert.deepEqual(chain.requests[0].body.params, [
    RECIPIENT,
    { commitment: "confirmed" },
  ]);
});

test("a rent-exempt minimum is read for the size asked", async () => {
  const chain = fakeChain(new Map());
  const host = createFakeHost({
    respond: () => ({}),
    postJson: chain.postJson,
  });
  assert.equal(
    await readRentExemptMinimum(host, RPC_URL, 3762),
    rentExemptMinimum(3762),
  );
  assert.equal(
    chain.requests[0].body.method,
    "getMinimumBalanceForRentExemption",
  );
  assert.deepEqual(chain.requests[0].body.params, [3762]);
});

test("an address with no account, or one the vote program doesn't own, or data the rpc doesn't read as a vote account's, is refused, saying what to check", async () => {
  const unread = voteAccount({ lamports: 5n });
  unread.data = ["AAAA", "base64"];
  const chain = fakeChain(
    new Map([
      [RECIPIENT, wallet(5n)],
      [IDENTITY, unread],
    ]),
  );
  const host = createFakeHost({
    respond: () => ({}),
    postJson: chain.postJson,
  });
  await assert.rejects(readVoteAccount(host, KEYED_RPC_URL, VOTE_ACCOUNT), {
    message:
      `No account exists at ${VOTE_ACCOUNT}, on the network the rpc at ` +
      "https://rpc.example.com serves. Check the vote account's address, " +
      "and that the network you gave is the one the validator runs on, " +
      "mainnet or testnet.",
  });
  await assert.rejects(readVoteAccount(host, RPC_URL, RECIPIENT), {
    message:
      `${RECIPIENT} isn't a vote account: the vote program doesn't own it, ` +
      "11111111111111111111111111111111 does. Give the validator's vote " +
      "account.",
  });
  await assert.rejects(readVoteAccount(host, RPC_URL, IDENTITY), {
    message: new RegExp(`doesn't read ${IDENTITY}'s data as a vote account's`),
  });
});

test("a read that fails names the rpc by its origin alone, never the path that may hold its api key", async () => {
  const cases = [
    [
      async () => {
        throw new Error("connect ECONNREFUSED 10.0.0.1:443");
      },
      "Couldn't reach the rpc at https://rpc.example.com: connect ECONNREFUSED 10.0.0.1:443",
    ],
    [
      async () => ({ status: 503, body: "busy" }),
      "The rpc at https://rpc.example.com answered getBalance with http status 503.",
    ],
    [
      async () => ({ status: 200, body: "<html>" }),
      "The rpc at https://rpc.example.com answered getBalance with no json.",
    ],
    [
      async () => ({
        status: 200,
        body: '{"jsonrpc":"2.0","id":1,"error":{"code":-32602,"message":"Invalid param: WrongSize"}}',
      }),
      "The rpc at https://rpc.example.com refused getBalance: Invalid param: WrongSize",
    ],
    [
      async () => ({ status: 200, body: "null" }),
      "The rpc at https://rpc.example.com answered getBalance with no result.",
    ],
  ];
  for (const [postJson, message] of cases) {
    await assert.rejects(
      readBalance(hostAnswering(postJson), KEYED_RPC_URL, RECIPIENT),
      { message },
    );
  }
});

test("what a vote account can give is its balance, less its rent-exempt minimum and what it owes its delegators", async () => {
  const lamports = 13_034_138_163n;
  const chain = fakeChain(
    new Map([
      [VOTE_ACCOUNT, voteAccount({ lamports, owedToDelegators: "1000" })],
    ]),
  );
  const host = createFakeHost({
    respond: () => ({}),
    postJson: chain.postJson,
  });
  const figures = await readHarvestFigures(host, RPC_URL, VOTE_ACCOUNT);
  assert.equal(figures.rentExemptMinimum, rentExemptMinimum(3762));
  assert.equal(figures.owedToDelegators, 1000n);
  assert.equal(figures.harvestable, lamports - rentExemptMinimum(3762) - 1000n);
  assert.equal(figures.lamports, lamports);
  assert.equal(figures.identity, IDENTITY);
});

test("the rent-exempt minimum kept is the one the solana CLI checks, for an account smaller than that, and the account's own for a larger one", async () => {
  for (const [space, checkedSize] of [
    [3731, CLI_CHECKED_SIZE],
    [CLI_CHECKED_SIZE, CLI_CHECKED_SIZE],
    [4000, 4000],
  ]) {
    const chain = fakeChain(
      new Map([[VOTE_ACCOUNT, voteAccount({ lamports: 10n ** 12n, space })]]),
    );
    const host = createFakeHost({
      respond: () => ({}),
      postJson: chain.postJson,
    });
    const figures = await readHarvestFigures(host, RPC_URL, VOTE_ACCOUNT);
    assert.equal(
      figures.rentExemptMinimum,
      rentExemptMinimum(checkedSize),
      `${space}`,
    );
  }
});

test("a vote account whose reserves take its whole balance can give nothing", async () => {
  for (const lamports of [
    rentExemptMinimum(3762),
    rentExemptMinimum(3762) - 1n,
  ]) {
    const chain = fakeChain(
      new Map([[VOTE_ACCOUNT, voteAccount({ lamports })]]),
    );
    const host = createFakeHost({
      respond: () => ({}),
      postJson: chain.postJson,
    });
    const figures = await readHarvestFigures(host, RPC_URL, VOTE_ACCOUNT);
    assert.equal(figures.harvestable, 0n);
  }
});
