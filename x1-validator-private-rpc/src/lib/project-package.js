/**
 * @file x1-validator-private-rpc/src/lib/project-package.js
 * @description
 * Reads the project's root package.json, which it finds from this file's
 * own location rather than from the working directory. Each feature's
 * programs read two things from it: the project's version, which their
 * --version prints, and `engines`, which names the oldest Node.js the
 * project supports. x1-validator-harvest-earnings reads them here too.
 */

import { readFileSync } from "node:fs";

/**
 * Reads the root package.json.
 * @returns {object} Its content.
 */
export function readProjectPackage() {
  const packageUrl = new URL("../../../package.json", import.meta.url);
  return JSON.parse(readFileSync(packageUrl, "utf8"));
}

/**
 * Reads the project's version.
 * @returns {string} The version, such as "0.0.0-dev".
 */
export function projectVersion() {
  return readProjectPackage().version;
}
