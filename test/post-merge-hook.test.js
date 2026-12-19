/**
 * @file test/post-merge-hook.test.js
 * @description
 * Tests the project's post-merge hook, .husky/post-merge, with real pulls
 * between two repositories in a temporary folder. The clone points git's
 * core.hooksPath setting at its .husky folder, as a validator's install
 * and update steps do. The pull that brings the hook runs it, so that
 * pull already prints the breaking-changes.txt it brings. Each later pull
 * that changes the file prints it, and a pull that leaves it alone
 * prints nothing of it.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { makeTestTempFolder } from "../scripts/_test-temp-folders.js";
import { projectRoot } from "../scripts/_tools.js";

/**
 * Makes the environment git runs in: the machine's own, without its git
 * settings, which could change what a pull does, and with a name for the
 * commits.
 * @param {string} home  A folder of the test's own, for git's settings.
 * @returns {NodeJS.ProcessEnv}
 */
function gitEnv(home) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
  );
  return {
    ...env,
    HOME: home,
    XDG_CONFIG_HOME: home,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.com",
  };
}

/**
 * Makes two repositories: one that the commits go into, and its clone,
 * which pulls them, with git's hooks in the clone's .husky folder.
 * @returns {{git: (where: string, ...args: string[]) => string, upstream: string, clone: string}}
 */
function repositories() {
  const folder = makeTestTempFolder("post-merge-hook");
  const home = path.join(folder, "home");
  const upstream = path.join(folder, "upstream");
  const clone = path.join(folder, "clone");
  fs.mkdirSync(home);
  fs.mkdirSync(path.join(upstream, "feature"), { recursive: true });
  const git = (where, ...args) => {
    const result = spawnSync("git", args, {
      cwd: where,
      encoding: "utf8",
      env: gitEnv(home),
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout + result.stderr;
  };
  git(upstream, "init", "--quiet", "--initial-branch=main");
  fs.writeFileSync(path.join(upstream, "feature", "README.md"), "A feature.\n");
  commit(git, upstream, "the first commit");
  git(folder, "clone", "--quiet", upstream, clone);
  git(clone, "config", "core.hooksPath", ".husky");
  git(clone, "config", "pull.rebase", "false");
  return { git, upstream, clone };
}

/**
 * Commits everything in a repository.
 * @param {Function} git  The repositories' git.
 * @param {string} where  The repository.
 * @param {string} message  The commit's message.
 */
function commit(git, where, message) {
  git(where, "add", "--all");
  git(where, "commit", "--quiet", "--message", message);
}

/**
 * Puts the project's hook into a repository, with its mode, since git
 * runs a hook only when it's executable.
 * @param {string} where  The repository.
 */
function addHook(where) {
  const hook = path.join(projectRoot(), ".husky", "post-merge");
  const copy = path.join(where, ".husky", "post-merge");
  fs.mkdirSync(path.dirname(copy));
  fs.copyFileSync(hook, copy);
  fs.chmodSync(copy, fs.statSync(hook).mode);
}

test("a pull that changes a feature's breaking-changes.txt prints it, from the pull that brings the hook on, and a pull that leaves it alone doesn't", () => {
  const { git, upstream, clone } = repositories();
  const breakingChanges = path.join(
    upstream,
    "feature",
    "breaking-changes.txt",
  );

  addHook(upstream);
  fs.writeFileSync(breakingChanges, "The first change's steps.\n");
  commit(git, upstream, "the hook, and the first breaking change");
  const first = git(clone, "pull", "--quiet");
  assert.match(first, /This update changed feature\/breaking-changes\.txt/);
  assert.match(first, /The first change's steps\./);

  fs.writeFileSync(path.join(upstream, "feature", "README.md"), "Changed.\n");
  commit(git, upstream, "a change that breaks nothing");
  assert.doesNotMatch(git(clone, "pull", "--quiet"), /breaking-changes/);

  fs.writeFileSync(
    breakingChanges,
    "The second change's steps.\n\nThe first change's steps.\n",
  );
  commit(git, upstream, "the second breaking change");
  assert.match(git(clone, "pull", "--quiet"), /The second change's steps\./);
});
