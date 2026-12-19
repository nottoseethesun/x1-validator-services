/**
 * @file x1-validator-private-rpc/src/lib/settings.js
 * @description
 * Loads the tool's settings. The shipped defaults hold a value for every
 * setting but three: hostname, publicIp and acmeEmail, which the loaded
 * settings lack unless the operator sets them. The operator's override
 * file holds only what they change, and is merged over the defaults
 * setting by setting. The merged settings are checked against the
 * shipped schema before any is used: every problem is listed at once,
 * each naming the setting, what it must be and what it is, and the tool
 * refuses to go on. An unknown setting is refused too, since a misspelled
 * one would otherwise be ignored without a word. So is any other json
 * file in the operator's folder, such as a misnamed override, but not a
 * hidden one, such as an editor's lock file.
 *
 * A key that starts with `_` is a note, such as the warning beside a
 * setting in the shipped file, since json has no comments. The schema
 * allows it, and the settings leave it out.
 *
 * Settings are read when a command runs, never as a module loads, and
 * nothing keeps a copy of a default elsewhere.
 *
 * x1-validator-harvest-earnings, the project's second feature, loads its
 * own settings, from its own folder, through loadMergedSettings. It
 * checks a value typed in through fitsSchemaSetting and
 * settingDescriptions, and words a problem the schema can't find through
 * settingProblemLine. So both features check their settings the same
 * way.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import { maskKeyLikeRuns } from "./api-key.js";

const SETTINGS_FILE = "private-rpc.config.json";
const SCHEMA_FILE = "private-rpc.schema.json";
const DEFAULTS_FOLDER = "app-defaults-for-user-configurable";
const OVERRIDES_FOLDER = "user-configurable";

/**
 * Finds the feature's `app-config` folder from this file's own location.
 * @returns {string} Its absolute path.
 */
export function defaultConfigDir() {
  return fileURLToPath(new URL("../../app-config/", import.meta.url));
}

/**
 * Finds the folder of the shipped defaults, which also holds the
 * dictionary of the settings apply changes.
 * @param {string} [configDir]  The `app-config` folder, the feature's own
 *   unless a caller passes another.
 * @returns {string} Its path.
 */
export function shippedDefaultsDir(configDir = defaultConfigDir()) {
  return path.join(configDir, DEFAULTS_FOLDER);
}

/**
 * Finds the operator's override file.
 * @param {string} [configDir]  The `app-config` folder, the feature's own
 *   unless a caller passes another.
 * @returns {string} Its path.
 */
export function overrideFilePath(configDir = defaultConfigDir()) {
  return path.join(configDir, OVERRIDES_FOLDER, SETTINGS_FILE);
}

/**
 * Refuses a json file in the operator's folder that the tool doesn't
 * read. Settings saved under another name, such as `private_rpc.config.json`
 * beside the tool's `private-rpc.config.json`, would otherwise leave the
 * tool on its defaults without a word. Other files pass, such as the
 * folder's README, or `private-rpc.config.json.save`, which nano leaves
 * when its ssh session drops in the middle of an edit. So does a file
 * whose name starts with a dot, such as `.#private-rpc.config.json`, the
 * lock Emacs keeps while an edit is unsaved.
 * @param {string} overridePath  The operator's override file.
 * @throws {Error} Naming each such file, so no setting is ignored.
 */
function refuseUnreadFiles(overridePath) {
  const folder = path.dirname(overridePath);
  if (!fs.existsSync(folder)) {
    return;
  }
  const settingsFile = path.basename(overridePath);
  const unread = fs
    .readdirSync(folder)
    .filter(
      (name) =>
        name !== settingsFile &&
        name.endsWith(".json") &&
        !name.startsWith("."),
    );
  if (unread.length > 0) {
    throw new Error(
      `${folder} holds ${unread.join(", ")}, which the tool doesn't read. ` +
        `It reads your settings from ${settingsFile} alone, so move any ` +
        "settings in the other file(s) into it, then remove the other " +
        "file(s).",
    );
  }
}

/**
 * Reads a json file, saying which file is broken when it doesn't parse.
 * @param {string} filePath  The file.
 * @returns {unknown} Its content.
 * @throws {Error} When the file isn't valid json, naming the file, since
 *   json's own message doesn't.
 */
export function readJson(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${filePath} isn't valid json: ${error.message}`, {
      cause: error,
    });
  }
}

/**
 * Reads the shipped schema, which holds every setting's rules, such as
 * the form a hostname must have.
 * @param {string} [configDir]  The `app-config` folder, the feature's own
 *   unless a caller passes another.
 * @returns {object} The schema.
 */
export function readSchema(configDir = defaultConfigDir()) {
  return readJson(path.join(shippedDefaultsDir(configDir), SCHEMA_FILE));
}

/**
 * Tells whether a value has the form a schema asks of one setting, so a
 * value typed in follows the same rule as the setting. The value is
 * checked as the one setting of a settings object, against the whole
 * schema, so a rule that names a shared definition through `$ref`, such
 * as an address's form, finds it.
 * @param {object} schema  The schema.
 * @param {string} name  The setting.
 * @param {unknown} value  The value.
 * @returns {boolean}
 */
export function fitsSchemaSetting(schema, name, value) {
  const ajv = new Ajv2020({ strict: true });
  return ajv.validate({ ...schema, required: [] }, { [name]: value });
}

/**
 * Tells whether a value has the form the shipped schema asks of one
 * setting.
 * @param {string} name  The setting.
 * @param {string} value  The value.
 * @param {string} configDir  The `app-config` folder.
 * @returns {boolean}
 */
function fitsSetting(name, value, configDir) {
  return fitsSchemaSetting(readSchema(configDir), name, value);
}

/**
 * Tells whether a hostname has the form the schema asks of the
 * `hostname` setting, so a hostname typed in follows the same rule.
 * @param {string} hostname  The hostname.
 * @param {string} [configDir]  The `app-config` folder, the feature's own
 *   unless a caller passes another.
 * @returns {boolean}
 */
export function isHostname(hostname, configDir = defaultConfigDir()) {
  return fitsSetting("hostname", hostname, configDir);
}

/**
 * Tells whether an email address has the form the schema asks of the
 * `acmeEmail` setting, so an api key's email follows the same rule.
 * @param {string} email  The address.
 * @param {string} [configDir]  The `app-config` folder, the feature's own
 *   unless a caller passes another.
 * @returns {boolean}
 */
export function isEmail(email, configDir = defaultConfigDir()) {
  return fitsSetting("acmeEmail", email, configDir);
}

/**
 * Describes one schema problem in the operator's words. A problem with a
 * setting also gives the schema's description of it, which says what
 * the setting must be, since Ajv's own words may only quote a pattern.
 * The setting's value is quoted with `<key>` in place of anything that
 * looks like a key, since a keyed url pasted into a setting would
 * otherwise reach the cron job's log of ensure every minute.
 * @param {object} error  One of Ajv's errors.
 * @param {object} settings  The merged settings.
 * @param {string} overridePath  The operator's override file.
 * @param {Map<string, string>} descriptions  Each setting's description
 *   in the schema.
 * @returns {string}
 */
function describeProblem(error, settings, overridePath, descriptions) {
  if (error.keyword === "additionalProperties") {
    const name = error.params.additionalProperty;
    return (
      `"${name}" isn't a setting this tool reads. Remove it from ` +
      `${overridePath}.`
    );
  }
  const name = error.instancePath.slice(1);
  if (name === "") {
    return `The settings: ${error.message}. Check ${overridePath}.`;
  }
  const value = new Map(Object.entries(settings)).get(name) ?? null;
  return settingProblemLine(
    name,
    error.message,
    value,
    descriptions.get(name) ?? "",
    overridePath,
  );
}

/**
 * Writes one problem with a setting: the setting, what's wrong, its
 * value, what it must be, and where to change it. The value is quoted
 * with `<key>` in place of anything that looks like a key, since a keyed
 * url pasted into a setting would otherwise reach the cron job's log of
 * ensure every minute.
 * @param {string} name  The setting.
 * @param {string} message  What's wrong, such as `must match pattern`.
 * @param {unknown} value  The setting's value.
 * @param {string} description  What the setting must be, or "".
 * @param {string} overridePath  The operator's override file.
 * @returns {string}
 */
export function settingProblemLine(
  name,
  message,
  value,
  description,
  overridePath,
) {
  const shown = maskKeyLikeRuns(JSON.stringify(value));
  return [
    `${name}: ${message} (it is ${shown}).`,
    description,
    `Change it in ${overridePath}.`,
  ]
    .filter((part) => part !== "")
    .join(" ");
}

/**
 * Gives each setting's description in a schema. A setting whose rule
 * names a shared definition through `$ref` also gets that definition's
 * description, since a path's or a url's form is written there, and
 * Ajv's own words may only quote a pattern.
 * @param {object} schema  The schema.
 * @returns {Map<string, string>} Each setting's description, by name.
 */
export function settingDescriptions(schema) {
  const definitions = new Map(Object.entries(schema.$defs ?? {}));
  return new Map(
    Object.entries(schema.properties).map(([name, rule]) => {
      const shared =
        typeof rule.$ref === "string"
          ? definitions.get(rule.$ref.split("/").at(-1))
          : undefined;
      const parts = [rule.description, shared?.description].filter(
        (text) => typeof text === "string" && text !== "",
      );
      return [name, parts.join(" ")];
    }),
  );
}

/**
 * Checks settings against the schema.
 * @param {object} schema  The schema.
 * @param {object} settings  The merged settings.
 * @param {string} overridePath  The operator's override file, for the
 *   messages.
 * @returns {string[]} One message per problem, or none when they pass.
 */
export function settingsProblems(schema, settings, overridePath) {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  const validate = ajv.compile(schema);
  if (validate(settings)) {
    return [];
  }
  const descriptions = settingDescriptions(schema);
  return validate.errors.map((error) =>
    describeProblem(error, settings, overridePath, descriptions),
  );
}

/**
 * Loads a feature's settings: the shipped defaults, with the operator's
 * override file, when there is one, merged over them setting by setting,
 * and checked against the schema. Another json file beside the override
 * file is refused, as refuseUnreadFiles says.
 * @param {object} files  Where the settings come from.
 * @param {object} files.schema  The schema.
 * @param {string} files.defaultsPath  The shipped defaults' file.
 * @param {string} files.overridePath  The operator's override file,
 *   which needn't exist.
 * @param {(settings: object) => string[]} [files.moreProblems]  Checks
 *   no schema can make, run once the merged settings pass the schema,
 *   such as whether an address stands for 32 bytes. Each gives one
 *   message per problem. None, unless given.
 * @returns {object} The settings, each key holding its value, without
 *   `$schema` and the notes.
 * @throws {Error} Listing every problem, when a file is broken, a json
 *   file the tool doesn't read sits beside the override, or a setting is
 *   wrong or unknown, so no command runs on settings the operator didn't
 *   mean.
 */
export function loadMergedSettings({
  schema,
  defaultsPath,
  overridePath,
  moreProblems = () => [],
}) {
  refuseUnreadFiles(overridePath);
  const defaults = readJson(defaultsPath);
  const overrides = fs.existsSync(overridePath) ? readJson(overridePath) : {};
  if (
    typeof overrides !== "object" ||
    overrides === null ||
    Array.isArray(overrides)
  ) {
    throw new Error(`${overridePath} must hold one json object.`);
  }
  const merged = { ...defaults, ...overrides };
  const schemaProblems = settingsProblems(schema, merged, overridePath);
  const problems =
    schemaProblems.length > 0 ? schemaProblems : moreProblems(merged);
  if (problems.length > 0) {
    throw new Error(
      `The settings have ${problems.length} problem(s):\n` +
        problems.map((problem) => `  ${problem}`).join("\n"),
    );
  }
  return Object.fromEntries(
    Object.entries(merged).filter(
      ([name]) => name !== "$schema" && !name.startsWith("_"),
    ),
  );
}

/**
 * Loads, merges and checks the settings.
 * @param {string} [configDir]  The `app-config` folder, the feature's own
 *   unless a test passes another.
 * @returns {object} The settings, each key holding its value. hostname,
 *   publicIp and acmeEmail are missing unless the operator sets them.
 * @throws {Error} Listing every problem, when a file is broken, a json
 *   file the tool doesn't read sits beside the override, or a setting is
 *   wrong or unknown, so no command runs on settings the operator didn't
 *   mean.
 */
export function loadSettings(configDir = defaultConfigDir()) {
  return loadMergedSettings({
    schema: readSchema(configDir),
    defaultsPath: path.join(shippedDefaultsDir(configDir), SETTINGS_FILE),
    overridePath: overrideFilePath(configDir),
  });
}
