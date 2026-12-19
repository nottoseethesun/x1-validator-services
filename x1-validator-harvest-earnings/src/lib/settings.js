/**
 * @file x1-validator-harvest-earnings/src/lib/settings.js
 * @description
 * Loads the tool's settings: the rpc url, the vote account, the
 * recipient, and the two signers. The shipped defaults hold a value for
 * every setting but voteAccount and recipient, which the loaded settings
 * lack until the operator saves them. The operator's file holds only
 * what differs from the defaults, and is merged over them setting by
 * setting, then checked against the shipped schema, through the loader
 * x1-validator-private-rpc's settings module shares. A value that isn't
 * an address, though it has an address's characters, is refused here
 * too, since only decoding finds it.
 *
 * A setting is only the answer the tool offers at its question: the
 * commands use none that the command line didn't give or the operator
 * didn't confirm, as src/cli/choose-settings.js says.
 *
 * Settings are read when a command runs, never as a module loads.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  fitsSchemaSetting,
  loadMergedSettings,
  readJson,
  settingDescriptions,
  settingProblemLine,
} from "../../../x1-validator-private-rpc/src/lib/settings.js";
import { isAddress } from "./address.js";

const SETTINGS_FILE = "harvest-earnings.config.json";
const SCHEMA_FILE = "harvest-earnings.schema.json";
const DEFAULTS_FOLDER = "app-defaults-for-user-configurable";
const OVERRIDES_FOLDER = "user-configurable";

/** How the schema marks a setting that holds an address. */
const ADDRESS_RULE = "#/$defs/address";

/**
 * @typedef {object} SettingsFiles
 * @property {string} schemaPath  The shipped schema.
 * @property {string} defaultsPath  The shipped defaults.
 * @property {string} overridePath  The operator's file, which needn't
 *   exist.
 */

/**
 * Finds the settings' files.
 * @param {string} [configDir]  The `app-config` folder, the feature's own
 *   unless a test passes another.
 * @returns {SettingsFiles}
 */
export function settingsFiles(
  configDir = fileURLToPath(new URL("../../app-config/", import.meta.url)),
) {
  return {
    schemaPath: path.join(configDir, DEFAULTS_FOLDER, SCHEMA_FILE),
    defaultsPath: path.join(configDir, DEFAULTS_FOLDER, SETTINGS_FILE),
    overridePath: path.join(configDir, OVERRIDES_FOLDER, SETTINGS_FILE),
  };
}

/**
 * Tells whether the schema gives a setting an address's rule.
 * @param {object} schema  The schema.
 * @param {string} name  The setting.
 * @returns {boolean}
 */
function holdsAddress(schema, name) {
  const rule = new Map(Object.entries(schema.properties)).get(name);
  return rule?.$ref === ADDRESS_RULE;
}

/**
 * Checks one value for a setting, such as one typed at a question or
 * given on the command line, against the schema's rule for it and, for
 * an address, its 32 bytes.
 * @param {object} schema  The schema.
 * @param {string} name  The setting.
 * @param {string} value  The value.
 * @returns {string} "" when it fits, or what the setting must be.
 */
export function valueProblem(schema, name, value) {
  const fits =
    fitsSchemaSetting(schema, name, value) &&
    (!holdsAddress(schema, name) || isAddress(value));
  return fits ? "" : (settingDescriptions(schema).get(name) ?? "");
}

/**
 * Finds the address settings whose values have an address's characters,
 * but don't stand for 32 bytes.
 * @param {object} schema  The schema.
 * @param {object} settings  The merged settings, which passed the schema.
 * @param {string} overridePath  The operator's file, for the messages.
 * @returns {string[]} One message per such setting.
 */
function addressProblems(schema, settings, overridePath) {
  const descriptions = settingDescriptions(schema);
  return Object.entries(settings)
    .filter(([name, value]) => holdsAddress(schema, name) && !isAddress(value))
    .map(([name, value]) =>
      settingProblemLine(
        name,
        "must stand for 32 bytes, as an address does",
        value,
        descriptions.get(name) ?? "",
        overridePath,
      ),
    );
}

/**
 * Reads the shipped schema.
 * @param {SettingsFiles} files  The settings' files.
 * @returns {object}
 */
export function readHarvestSchema(files) {
  return readJson(files.schemaPath);
}

/**
 * Loads, merges and checks the settings.
 * @param {SettingsFiles} files  The settings' files.
 * @returns {object} The settings, each key holding its value. voteAccount
 *   and recipient are missing until the operator saves them.
 * @throws {Error} Listing every problem, when a file is broken, another
 *   json file sits beside the operator's, or a setting is wrong or
 *   unknown.
 */
export function loadHarvestSettings(files) {
  const schema = readHarvestSchema(files);
  return loadMergedSettings({
    schema,
    defaultsPath: files.defaultsPath,
    overridePath: files.overridePath,
    moreProblems: (settings) =>
      addressProblems(schema, settings, files.overridePath),
  });
}
