/**
 * @file x1-validator-harvest-earnings/src/cli/choose-settings.js
 * @description
 * Chooses a run's settings. A setting the command line gives is used as
 * given, once commander's check of it has passed. For each one it leaves
 * out, the tool asks, and offers the saved setting, or the shipped
 * default, as the answer an empty line gives. So the tool never uses a
 * setting that the person at the terminal didn't give or see.
 *
 * Each question opens with the schema's description of the setting, and
 * is asked again until the answer fits the setting's rule.
 */

import { valueProblem } from "../lib/settings.js";

/**
 * Tells whether a run asks questions: when the command line leaves out
 * even one of the command's options.
 * @param {object} options  commander's options.
 * @param {string[]} names  The command's options, by commander's names
 *   for them, such as voteAccount.
 * @returns {boolean}
 */
export function asksQuestions(options, names) {
  const given = new Map(Object.entries(options));
  return names.some((name) => given.get(name) === undefined);
}

/**
 * Asks for one setting, until the answer fits its rule.
 * @param {object} run  The run.
 * @param {string} name  The setting.
 * @param {string} offered  The answer an empty line gives, or "" for
 *   none.
 * @returns {Promise<string>} The answer.
 */
async function askSetting(run, name, offered) {
  const { schema, prompts } = run;
  const { title, description } = new Map(Object.entries(schema.properties)).get(
    name,
  );
  prompts.say("");
  prompts.say(description);
  const shown = offered === "" ? "" : ` [${offered}]`;
  for (;;) {
    const answer = (await prompts.line(`${title}${shown}: `)).trim();
    const value = answer === "" ? offered : answer;
    if (value === "") {
      prompts.say("It needs an answer.");
    } else {
      const problem = valueProblem(schema, name, value);
      if (problem === "") {
        return value;
      }
      prompts.say(`${value} doesn't fit. ${problem}`);
    }
  }
}

/**
 * Chooses the settings a run uses, asking for each one the command line
 * leaves out, in the order given.
 * @param {object} run  The run, with its saved settings and prompts.
 * @param {string[]} names  The command's settings.
 * @param {object} options  commander's options.
 * @returns {Promise<object>} Each setting's value, by its name.
 */
export async function chooseSettings(run, names, options) {
  const given = new Map(Object.entries(options));
  const saved = new Map(Object.entries(run.settings));
  const chosen = [];
  for (const name of names) {
    const value =
      given.get(name) ?? (await askSetting(run, name, saved.get(name) ?? ""));
    chosen.push([name, value]);
  }
  return Object.fromEntries(chosen);
}
