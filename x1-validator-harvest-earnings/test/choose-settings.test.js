/**
 * @file x1-validator-harvest-earnings/test/choose-settings.test.js
 * @description
 * Tests how a run chooses its settings: each one the command line gives
 * is used as given, and each one it leaves out is asked for, offering
 * the saved setting, and asked again until the answer fits. Then tests
 * the offer to save the settings: only a yes saves, the file keeps only
 * what differs from the shipped defaults and its notes, and a file that
 * holds the settings already is left alone, without the question.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { createFakeHost } from "../../x1-validator-private-rpc/test/helpers/fake-host.js";
import { scriptedPrompts } from "../../x1-validator-private-rpc/test/helpers/scripted-prompts.js";
import { asksQuestions, chooseSettings } from "../src/cli/choose-settings.js";
import { offerToSave } from "../src/cli/save-settings.js";
import { loadHarvestSettings, readHarvestSchema } from "../src/lib/settings.js";
import { copyShippedConfig } from "./helpers/config-copies.js";
import { RECIPIENT, testRun, VOTE_ACCOUNT } from "./helpers/fake-chain.js";

const NAMES = ["network", "voteAccount", "recipient"];

/** The network the shipped defaults name. */
const SHIPPED_NETWORK = loadHarvestSettings(copyShippedConfig()).network;

const SAVED = {
  network: SHIPPED_NETWORK,
  authorizedWithdrawer: "usb://ledger?key=0",
  feePayer: "usb://ledger?key=0",
  voteAccount: VOTE_ACCOUNT,
};

/**
 * Makes a run on a fake host with copies of the shipped files.
 * @param {object} prompts  The prompts.
 * @param {Map<string, string>} [files]  The host's files.
 * @returns {ReturnType<typeof testRun>}
 */
function questionRun(prompts, files = new Map()) {
  return testRun({
    host: createFakeHost({ respond: () => ({}), files }),
    files: copyShippedConfig(),
    settings: SAVED,
    prompts,
  });
}

/**
 * Gives a setting's title and description, from the schema.
 * @param {string} name  The setting.
 * @returns {{title: string, description: string}}
 */
function shownFor(name) {
  return readHarvestSchema(copyShippedConfig()).properties[name];
}

test("a run asks questions when the command line leaves out even one of the command's options", () => {
  assert.equal(
    asksQuestions({ network: "a", voteAccount: "b" }, [
      "network",
      "voteAccount",
    ]),
    false,
  );
  assert.equal(
    asksQuestions({ network: "a" }, ["network", "voteAccount"]),
    true,
  );
  assert.equal(asksQuestions({}, ["amount"]), true);
});

test("a setting the command line gives is used as given, and none is asked for", async () => {
  const prompts = scriptedPrompts();
  const { run } = questionRun(prompts);
  const given = {
    network: "http://127.0.0.1:8899",
    voteAccount: RECIPIENT,
    recipient: VOTE_ACCOUNT,
  };
  assert.deepEqual(await chooseSettings(run, NAMES, given), given);
  assert.deepEqual(prompts.asked, []);
});

test("each setting left out is asked for in order, after its description, offering the saved setting, which an empty line takes", async () => {
  const prompts = scriptedPrompts({ lines: ["", "", `  ${RECIPIENT}  `] });
  const { run } = questionRun(prompts);
  const chosen = await chooseSettings(run, NAMES, { network: undefined });
  assert.deepEqual(chosen, {
    network: SAVED.network,
    voteAccount: VOTE_ACCOUNT,
    recipient: RECIPIENT,
  });
  const { title, description } = shownFor("recipient");
  assert.deepEqual(prompts.asked, [
    "",
    shownFor("network").description,
    `${shownFor("network").title} [${SAVED.network}]: `,
    "",
    shownFor("voteAccount").description,
    `${shownFor("voteAccount").title} [${VOTE_ACCOUNT}]: `,
    "",
    description,
    `${title}: `,
  ]);
});

test("a setting with nothing to offer needs an answer, and an answer that doesn't fit is asked for again, saying what it must be", async () => {
  const shortened = RECIPIENT.slice(0, -1);
  const prompts = scriptedPrompts({ lines: ["", shortened, RECIPIENT] });
  const { run } = questionRun(prompts);
  const chosen = await chooseSettings(run, ["recipient"], {});
  assert.deepEqual(chosen, { recipient: RECIPIENT });
  const { title } = shownFor("recipient");
  assert.deepEqual(prompts.asked.slice(2), [
    `${title}: `,
    "It needs an answer.",
    `${title}: `,
    `${shortened} doesn't fit. The wallet the harvest goes to. An address ` +
      "is 32 bytes in base58, as solana address prints it: 32 to 44 " +
      "letters and digits, without 0, O, I or l.",
    `${title}: `,
  ]);
});

test("a yes saves the settings that differ from the shipped defaults, in a new file that points editors at the schema, which its owner alone reads", async () => {
  const prompts = scriptedPrompts({ ask: () => true });
  const { run } = questionRun(prompts);
  await offerToSave(run, {
    network: SHIPPED_NETWORK,
    voteAccount: VOTE_ACCOUNT,
    feePayer: "~/.config/solana/id.json",
  });
  const { overridePath } = run.files;
  assert.deepEqual(JSON.parse(run.host.files.get(overridePath)), {
    $schema:
      "../app-defaults-for-user-configurable/harvest-earnings.schema.json",
    voteAccount: VOTE_ACCOUNT,
    feePayer: "~/.config/solana/id.json",
  });
  assert.ok(run.host.files.get(overridePath).endsWith("}\n"));
  assert.equal(run.host.modes.get(overridePath), 0o600);
  assert.deepEqual(prompts.asked, [
    `Save these settings in ${overridePath}, as the answers the next run offers?`,
    `Saved in ${overridePath}.`,
  ]);
  assert.deepEqual(
    run.host.calls.map((call) => call.kind),
    ["makeUserDir", "writeUserFile"],
  );
});

test("any answer but yes, an empty line included, saves nothing", async () => {
  const prompts = scriptedPrompts({ ask: () => false });
  const { run } = questionRun(prompts);
  await offerToSave(run, { voteAccount: VOTE_ACCOUNT });
  assert.equal(run.host.files.has(run.files.overridePath), false);
  assert.deepEqual(run.host.calls, []);
  assert.equal(prompts.asked.length, 1);
});

test("saving keeps the file's notes and its other settings, and removes a setting set back to its default", async () => {
  const prompts = scriptedPrompts({ ask: () => true });
  const files = copyShippedConfig();
  const current = {
    $schema:
      "../app-defaults-for-user-configurable/harvest-earnings.schema.json",
    _note: "my testnet validator",
    network: "http://127.0.0.1:8899",
    recipient: RECIPIENT,
  };
  const { run } = testRun({
    host: createFakeHost({
      respond: () => ({}),
      files: new Map([[files.overridePath, JSON.stringify(current)]]),
    }),
    files,
    prompts,
  });
  await offerToSave(run, {
    network: SHIPPED_NETWORK,
    voteAccount: VOTE_ACCOUNT,
  });
  assert.deepEqual(JSON.parse(run.host.files.get(files.overridePath)), {
    $schema: current.$schema,
    _note: current._note,
    recipient: RECIPIENT,
    voteAccount: VOTE_ACCOUNT,
  });
});

test("a file that holds the settings already is left alone, and the question isn't asked", async () => {
  const prompts = scriptedPrompts({ ask: () => true });
  const files = copyShippedConfig();
  const current = JSON.stringify({ voteAccount: VOTE_ACCOUNT });
  const { run } = testRun({
    host: createFakeHost({
      respond: () => ({}),
      files: new Map([[files.overridePath, current]]),
    }),
    files,
    prompts,
  });
  await offerToSave(run, {
    network: SHIPPED_NETWORK,
    voteAccount: VOTE_ACCOUNT,
  });
  assert.deepEqual(prompts.asked, [
    `${files.overridePath} holds these settings already.`,
  ]);
  assert.equal(run.host.files.get(files.overridePath), current);
  assert.deepEqual(run.host.calls, []);
});
