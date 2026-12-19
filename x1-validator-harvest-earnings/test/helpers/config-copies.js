/**
 * @file x1-validator-harvest-earnings/test/helpers/config-copies.js
 * @description
 * Copies the shipped schema and defaults into a temporary `app-config`
 * folder, with an operator's file when a test gives one. So a test reads
 * the shipped files as they are, and never the operator's own file in
 * the project's folder.
 */

import fs from "node:fs";
import path from "node:path";
import { makeTestTempFolder } from "../../../scripts/_test-temp-folders.js";
import { settingsFiles } from "../../src/lib/settings.js";

/**
 * Makes a copy of the shipped settings' files.
 * @param {string} [overrideText]  The operator's file's text, or none.
 * @returns {import("../../src/lib/settings.js").SettingsFiles} The
 *   copy's files.
 */
export function copyShippedConfig(overrideText) {
  const shipped = settingsFiles();
  const files = settingsFiles(makeTestTempFolder("harvest-settings"));
  for (const [source, target] of [
    [shipped.schemaPath, files.schemaPath],
    [shipped.defaultsPath, files.defaultsPath],
  ]) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
  }
  fs.mkdirSync(path.dirname(files.overridePath), { recursive: true });
  if (overrideText !== undefined) {
    fs.writeFileSync(files.overridePath, overrideText);
  }
  return files;
}
