/**
 * @file x1-validator-harvest-earnings/test/settings.test.js
 * @description
 * Tests how the tool loads its settings, from copies of the shipped
 * files: the operator's file merged over the defaults, its notes left
 * out, and each problem refused with the setting named, what it must be,
 * and the file to change. Then tests the check of one value, as typed at
 * a question or given on the command line, for each setting's forms.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { settingDescriptions } from "../../x1-validator-private-rpc/src/lib/settings.js";
import {
  loadHarvestSettings,
  readHarvestSchema,
  settingsFiles,
  valueProblem,
} from "../src/lib/settings.js";
import { copyShippedConfig } from "./helpers/config-copies.js";
import { RECIPIENT, VOTE_ACCOUNT } from "./helpers/fake-chain.js";

/**
 * Reads the shipped defaults, without their `$schema`.
 * @returns {object}
 */
function shippedDefaults() {
  const text = fs.readFileSync(settingsFiles().defaultsPath, "utf8");
  return Object.fromEntries(
    Object.entries(JSON.parse(text)).filter(([name]) => name !== "$schema"),
  );
}

test("with no file of the operator's, the settings are the shipped defaults", () => {
  assert.deepEqual(loadHarvestSettings(copyShippedConfig()), shippedDefaults());
});

test("the operator's file is merged over the defaults, setting by setting, without its notes", () => {
  const files = copyShippedConfig(
    JSON.stringify({
      $schema:
        "../app-defaults-for-user-configurable/harvest-earnings.schema.json",
      _note: "my testnet validator",
      voteAccount: VOTE_ACCOUNT,
      recipient: RECIPIENT,
      feePayer: "~/.config/solana/id.json",
    }),
  );
  assert.deepEqual(loadHarvestSettings(files), {
    ...shippedDefaults(),
    voteAccount: VOTE_ACCOUNT,
    recipient: RECIPIENT,
    feePayer: "~/.config/solana/id.json",
  });
});

test("a setting that breaks its rule, or isn't one, is refused, naming the setting, its rule and the file", () => {
  const files = copyShippedConfig(
    JSON.stringify({ voteAccount: "YOUR_VOTE_ACCOUNT", recipent: RECIPIENT }),
  );
  assert.throws(
    () => loadHarvestSettings(files),
    (error) => {
      assert.match(error.message, /^The settings have 2 problem\(s\):\n/);
      assert.match(
        error.message,
        /"recipent" isn't a setting this tool reads\. Remove it from /,
      );
      assert.ok(
        error.message.includes(
          'voteAccount: must match pattern "^[1-9A-HJ-NP-Za-km-z]{32,44}$" ' +
            '(it is "YOUR_VOTE_ACCOUNT"). The validator\'s vote account',
        ),
        error.message,
      );
      assert.ok(error.message.includes("An address is 32 bytes in base58"));
      assert.ok(error.message.includes(`Change it in ${files.overridePath}.`));
      return true;
    },
  );
});

test("an address with an address's characters that doesn't stand for 32 bytes is refused", () => {
  const shortened = VOTE_ACCOUNT.slice(0, -1);
  const files = copyShippedConfig(JSON.stringify({ recipient: shortened }));
  assert.throws(() => loadHarvestSettings(files), {
    message:
      "The settings have 1 problem(s):\n" +
      `  recipient: must stand for 32 bytes, as an address does (it is "${shortened}"). ` +
      "The wallet the harvest goes to. An address is 32 bytes in base58, as " +
      "solana address prints it: 32 to 44 letters and digits, without 0, O, " +
      `I or l. Change it in ${files.overridePath}.`,
  });
});

test("another json file beside the operator's, such as config.json, is refused, so no setting in it is ignored without a word", () => {
  const files = copyShippedConfig();
  fs.writeFileSync(
    path.join(path.dirname(files.overridePath), "config.json"),
    JSON.stringify({ voteAccount: VOTE_ACCOUNT }),
  );
  const settingsFile = path.basename(files.overridePath);
  assert.throws(
    () => loadHarvestSettings(files),
    (error) =>
      error.message.includes(
        "holds config.json, which the tool doesn't read. It reads your " +
          `settings from ${settingsFile} alone`,
      ),
  );
});

test("a value fits its setting only in the forms the schema allows, and an address only with its 32 bytes", () => {
  const schema = readHarvestSchema(settingsFiles());
  const cases = {
    network: {
      fits: [
        "mainnet",
        "testnet",
        "https://rpc.testnet.x1.xyz",
        "http://127.0.0.1:8899",
        "https://rpc.example.com/0123456789abcdef/",
      ],
      fails: [
        "devnet",
        "Mainnet",
        "mainnet ",
        "rpc.testnet.x1.xyz",
        "ftp://rpc.example.com",
        "https://a b",
        "",
      ],
    },
    voteAccount: {
      fits: [VOTE_ACCOUNT],
      fails: [
        VOTE_ACCOUNT.slice(0, -1),
        `${VOTE_ACCOUNT}0`,
        "YOUR_VOTE_ACCOUNT",
      ],
    },
    authorizedWithdrawer: {
      fits: [
        "usb://ledger",
        "usb://ledger?key=0",
        "usb://ledger?key=1/2",
        `usb://ledger/${VOTE_ACCOUNT}?key=3`,
        "/home/validator/withdrawer.json",
        "~/.config/solana/id.json",
      ],
      fails: [
        "ledger",
        "usb://trezor",
        "usb://ledger?key=x",
        "withdrawer.json",
        "~/my keys/id.json",
      ],
    },
  };
  for (const [name, { fits, fails }] of Object.entries(cases)) {
    for (const value of fits) {
      assert.equal(valueProblem(schema, name, value), "", `${name} ${value}`);
    }
    for (const value of fails) {
      const problem = valueProblem(schema, name, value);
      assert.notEqual(problem, "", `${name} ${value}`);
      assert.equal(
        problem,
        settingDescriptions(schema).get(name),
        `${name} ${value}`,
      );
    }
  }
});
