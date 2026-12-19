/**
 * @file x1-validator-harvest-earnings/test/small-modules.test.js
 * @description
 * Tests the tool's small modules: amounts of XNT read and written as
 * lamports, addresses checked by their bytes, and the rows a command
 * prints.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { printRows } from "../src/cli/report.js";
import { base58ByteCount, isAddress } from "../src/lib/address.js";
import { VOTE_PROGRAM } from "../src/lib/rpc.js";
import { formatXnt, LAMPORTS_PER_XNT, parseXnt } from "../src/lib/xnt.js";
import {
  IDENTITY,
  RECIPIENT,
  VOTE_ACCOUNT,
  WITHDRAW_AUTHORITY,
} from "./helpers/fake-chain.js";

test("lamports are written as XNT, with no zeros after the last digit that counts", () => {
  for (const [lamports, text] of [
    [13_034_138_163n, "13.034138163"],
    [19_761_200n, "0.0197612"],
    [0n, "0"],
    [5n * LAMPORTS_PER_XNT, "5"],
    [1n, "0.000000001"],
    [18_446_744_073_709_551_615n, "18446744073.709551615"],
  ]) {
    assert.equal(formatXnt(lamports), text);
  }
});

test("an amount of XNT is read as lamports exactly, and anything else as -1", () => {
  for (const [text, lamports] of [
    ["13.034138163", 13_034_138_163n],
    ["0.0197612", 19_761_200n],
    ["5", 5_000_000_000n],
    ["12.5", 12_500_000_000n],
    ["0", 0n],
    ["18446744073.709551615", 18_446_744_073_709_551_615n],
  ]) {
    assert.equal(parseXnt(text), lamports, text);
    assert.equal(parseXnt(formatXnt(lamports)), lamports, text);
  }
  for (const text of [
    "",
    "1.",
    ".5",
    "-1",
    "1.0000000001",
    "1.2.3",
    "1e3",
    " 1",
    "x",
  ]) {
    assert.equal(parseXnt(text), -1n, text);
  }
});

test("an address is base58 for exactly 32 bytes", () => {
  for (const address of [
    "11111111111111111111111111111111",
    VOTE_PROGRAM,
    VOTE_ACCOUNT,
    RECIPIENT,
    IDENTITY,
    WITHDRAW_AUTHORITY,
  ]) {
    assert.equal(base58ByteCount(address), 32, address);
    assert.ok(isAddress(address), address);
  }
  const shortened = VOTE_ACCOUNT.slice(0, -1);
  assert.equal(base58ByteCount(shortened), 31);
  assert.equal(isAddress(shortened), false);
  assert.equal(base58ByteCount(`${"z".repeat(43)}z`), 33);
  assert.equal(base58ByteCount("1"), 1);
  assert.equal(base58ByteCount(""), 0);
  for (const text of [`0${VOTE_ACCOUNT.slice(1)}`, "O", "I", "l"]) {
    assert.equal(base58ByteCount(text), -1, text);
    assert.equal(isAddress(text), false, text);
  }
});

test("rows are printed with their values lined up two spaces after the longest label's colon", () => {
  const lines = [];
  printRows(
    (line) => lines.push(line),
    [
      ["Balance", "13 XNT"],
      ["Harvestable", "12 XNT"],
    ],
  );
  assert.deepEqual(lines, ["Balance:      13 XNT", "Harvestable:  12 XNT"]);
});
