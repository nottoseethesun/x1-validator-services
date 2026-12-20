/**
 * @file x1-validator-private-rpc/src/cli/feature-paths.js
 * @description
 * Where the feature keeps its own files, found from this file's own
 * location, so the working directory never redirects a run:
 *
 * - the command the git hook and the cron lines call
 * - the key check that nginx runs
 * - the tool's state, and apply's record of what it changed
 * - ensure's alert state, lock and log
 * - the tool's error log, where apply keeps a configuration nginx refused
 * - the project's `.env`, which holds credentials that belong to one
 *   install
 *
 * git ignores every one of them except the code.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * @typedef {object} FeaturePaths
 * @property {string} featureDir  The feature's folder.
 * @property {string} toolCli  The tool's command, `src/cli.js`.
 * @property {string} njsModuleSource  The key check, as the tool ships it.
 * @property {string} statePath  The tool's state: what apply set nginx up
 *   with, and whether private rpc is on.
 * @property {string} whatApplyChangedPath  apply's record of what it
 *   changed.
 * @property {string} alertStatePath  The last state of ensure's checks.
 * @property {string} tmpDir  Disposable files, ensure's lock among them.
 * @property {string} lockPath  ensure's lock, which flock holds while the
 *   cron job's ensure runs.
 * @property {string} logsDir  The folder of the tool's logs.
 * @property {string} ensureLogPath  ensure's log.
 * @property {string} errorLogPath  The tool's error log, where apply keeps
 *   an nginx configuration nginx refused.
 * @property {string} envPath  The project's `.env`.
 */

/**
 * Finds the feature's own paths.
 * @returns {FeaturePaths}
 */
export function featurePaths() {
  const featureDir = fileURLToPath(new URL("../../", import.meta.url));
  const appDataDir = path.join(featureDir, "app-data");
  const tmpDir = path.join(featureDir, "tmp");
  const logsDir = path.join(featureDir, "logs");
  return {
    featureDir,
    toolCli: path.join(featureDir, "src", "cli.js"),
    njsModuleSource: path.join(
      featureDir,
      "src",
      "njs",
      "x1-validator-private-rpc.js",
    ),
    statePath: path.join(appDataDir, "state.json"),
    whatApplyChangedPath: path.join(appDataDir, "what-apply-changed.json"),
    alertStatePath: path.join(appDataDir, "alert-state.json"),
    tmpDir,
    lockPath: path.join(tmpDir, "ensure.lock"),
    logsDir,
    ensureLogPath: path.join(logsDir, "ensure.log"),
    errorLogPath: path.join(logsDir, "error.log"),
    envPath: path.join(featureDir, "..", ".env"),
  };
}

/**
 * Turns a setting's path that starts with `~/` into one in the account's
 * home folder. Other paths stay as they are.
 * @param {string} value  The setting's path.
 * @param {string} homeDir  The account's home folder, from its passwd
 *   entry, not from $HOME.
 * @returns {string}
 */
export function homePath(value, homeDir) {
  return value.startsWith("~/") ? path.join(homeDir, value.slice(2)) : value;
}

/**
 * Gives a path in the account's home folder as one that starts with
 * `~/`, as a command printed for a person to copy shows it, which the
 * shell turns back into the full path. Other paths stay as they are.
 * @param {string} filePath  The full path.
 * @param {string} homeDir  The account's home folder.
 * @returns {string}
 */
export function pathFromHome(filePath, homeDir) {
  return filePath.startsWith(`${homeDir}/`)
    ? `~${filePath.slice(homeDir.length)}`
    : filePath;
}

/**
 * Finds x1console's start script.
 * @param {object} settings  The tool's settings: x1consoleDir and
 *   startScriptFile.
 * @param {string} homeDir  The account's home folder.
 * @returns {string}
 */
export function startScriptPathOf(settings, homeDir) {
  const x1consoleDir = homePath(settings.x1consoleDir, homeDir);
  return path.join(x1consoleDir, settings.startScriptFile);
}

/**
 * Finds hashed-api-keys.json.
 * @param {object} settings  The tool's settings: hashedApiKeysPath.
 * @param {string} homeDir  The account's home folder.
 * @returns {string}
 */
export function hashedApiKeysPathOf(settings, homeDir) {
  return homePath(settings.hashedApiKeysPath, homeDir);
}

/**
 * Finds the tool's git hook, in x1console's checkout.
 * @param {object} settings  The tool's settings: x1consoleDir.
 * @param {string} homeDir  The account's home folder.
 * @returns {string}
 */
export function gitHookPathOf(settings, homeDir) {
  const x1consoleDir = homePath(settings.x1consoleDir, homeDir);
  return path.join(x1consoleDir, ".git", "hooks", "post-merge");
}
