/**
 * @file x1-validator-harvest-earnings/test/amount.test.js
 * @description
 * Tests the amount to harvest: its form, as --amount gives it; whether
 * the vote account can give it, with the figures and what to give
 * instead when it can't; and its question, asked again until the
 * account can give the answer.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { InvalidArgumentError } from "commander";
import { scriptedPrompts } from "../../x1-validator-private-rpc/test/helpers/scripted-prompts.js";
import {
  ALL,
  AMOUNT_RULE,
  amountLamports,
  amountProblem,
  askAmount,
  keptText,
  parseAmountOption,
} from "../src/cli/amount.js";

/** What stage one reads of the hand-off's vote account. */
const FIGURES = {
  lamports: 13_034_138_163n,
  rentExemptMinimum: 19_761_200n,
  owedToDelegators: 0n,
  harvestable: 13_014_376_963n,
};

test("--amount takes all, in any case, or an amount of XNT greater than 0 with up to 9 digits after the point", () => {
  for (const [value, amount] of [
    ["all", ALL],
    ["ALL", ALL],
    [" All ", ALL],
    ["12.5", "12.5"],
    ["0.000000001", "0.000000001"],
  ]) {
    assert.equal(parseAmountOption(value), amount, value);
  }
  for (const value of ["0", "0.0", "-1", "abc", "1.0000000001", "", "1,5"]) {
    assert.throws(
      () => parseAmountOption(value),
      (error) =>
        error instanceof InvalidArgumentError && error.message === AMOUNT_RULE,
      value,
    );
  }
});

test("all is everything the vote account can give, to the lamport", () => {
  assert.equal(amountLamports(ALL, FIGURES), FIGURES.harvestable);
  assert.equal(amountLamports("12.5", FIGURES), 12_500_000_000n);
});

test("an amount up to what the vote account can give passes, and more is refused with the figures and what to give instead", () => {
  assert.equal(amountProblem(ALL, FIGURES), "");
  assert.equal(amountProblem("13.014376963", FIGURES), "");
  assert.equal(
    amountProblem("70.76", FIGURES),
    "70.76 XNT is more than the vote account can give. The vote account " +
      "holds 13.034138163 XNT. The X1 network makes it keep 0.0197612 XNT, " +
      "its rent-exempt minimum, and 0 XNT that it owes its delegators. So " +
      "it can give 13.014376963 XNT. Give an amount up to 13.014376963, or all.",
  );
  assert.ok(
    amountProblem("13.014376964", FIGURES).startsWith("13.014376964 XNT"),
  );
  assert.ok(amountProblem("70.76", FIGURES).includes(keptText(FIGURES)));
});

test("the amount's question offers all, and is asked again until the vote account can give the answer", async () => {
  const empty = scriptedPrompts({ lines: [""] });
  assert.equal(await askAmount(empty, FIGURES), ALL);
  assert.deepEqual(empty.asked, ["Amount of XNT to harvest, or all [all]: "]);
  const retried = scriptedPrompts({ lines: ["lots", "70.76", " 10 "] });
  assert.equal(await askAmount(retried, FIGURES), "10");
  assert.deepEqual(retried.asked, [
    "Amount of XNT to harvest, or all [all]: ",
    AMOUNT_RULE,
    "Amount of XNT to harvest, or all [all]: ",
    amountProblem("70.76", FIGURES),
    "Amount of XNT to harvest, or all [all]: ",
  ]);
});
