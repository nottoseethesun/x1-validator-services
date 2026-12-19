/**
 * @file x1-validator-harvest-earnings/src/cli/save-settings.js
 * @description
 * Offers to save a run's settings in the operator's file, once a run
 * that asked questions has them all, so the next run offers them as its
 * answers. Only y or yes saves: any other answer, an empty line
 * included, saves nothing. The amount is never saved, since each harvest
 * picks its own. When the file holds these settings already, the tool
 * says so instead of asking.
 *
 * The file keeps only the settings that differ from the shipped
 * defaults, and its notes. So a later change of a default still reaches
 * each setting the operator never changed.
 *
 * The host writes the file whole or not at all: it writes a new file
 * beside it, then renames it into place.
 */

import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { readJson } from "../../../x1-validator-private-rpc/src/lib/settings.js";

/** The operator's file's mode: its owner alone reads it. */
const SETTINGS_MODE = 0o600;

/** The mode of the operator's folder, should a run have to make it. */
const FOLDER_MODE = 0o755;

/**
 * Works out the operator's file's next content.
 * @param {object} current  Its content now.
 * @param {object} defaults  The shipped defaults.
 * @param {object} chosen  The run's settings.
 * @returns {object} The content now, with each chosen setting that
 *   differs from its default set, and each other chosen one removed.
 */
function nextSettings(current, defaults, chosen) {
  const next = new Map(Object.entries(current));
  const shipped = new Map(Object.entries(defaults));
  for (const [name, value] of Object.entries(chosen)) {
    if (shipped.get(name) === value) {
      next.delete(name);
    } else {
      next.set(name, value);
    }
  }
  return Object.fromEntries(next);
}

/**
 * Offers to save the run's settings, and saves them on a yes.
 * @param {object} run  The run, with its host, files and prompts.
 * @param {object} chosen  The run's settings.
 * @returns {Promise<void>}
 */
export async function offerToSave(run, chosen) {
  const { host, files, prompts } = run;
  const { overridePath } = files;
  const current = host.exists(overridePath)
    ? JSON.parse(host.readText(overridePath))
    : null;
  // A new file points editors at the schema, as the example does.
  const start = current ?? {
    $schema: path.relative(path.dirname(overridePath), files.schemaPath),
  };
  const next = nextSettings(start, readJson(files.defaultsPath), chosen);
  if (isDeepStrictEqual(next, current)) {
    prompts.say(`${overridePath} holds these settings already.`);
    return;
  }
  const save = await prompts.ask(
    `Save these settings in ${overridePath}, as the answers the next run offers?`,
  );
  if (save !== true) {
    return;
  }
  host.makeUserDir(path.dirname(overridePath), FOLDER_MODE);
  host.writeUserFile(
    overridePath,
    `${JSON.stringify(next, null, 2)}\n`,
    SETTINGS_MODE,
  );
  prompts.say(`Saved in ${overridePath}.`);
}
