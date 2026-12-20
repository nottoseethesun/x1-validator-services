/**
 * @file scripts/lint-targets.js
 * @description
 * The file lists the checks share. ESLint, Prettier for JavaScript, the
 * security pass, the secret scan, Markdown lint, the dead-code checks,
 * the test runner and the coverage report take their lists from here.
 * Prettier's json and yaml globs are in scripts/_gate-stages.js, and
 * knip adds its own entries in knip.config.js.
 *
 * The project is a set of features, each in a sub-directory of its own
 * with `src/`, `test/` and, when it has standalone tools, `util/`. Every
 * list below that covers a feature's files is built from FEATURES, so a
 * new feature joins every check by being named there. It also needs a
 * `test/code-fuzzing.json` of its own that lists at least one
 * code-fuzzing change, or the gate fails: test/code-fuzzing.test.js
 * checks each feature's list. A feature's entry points are the files
 * directly in its `src/` and its `util/` tools. The modules they load sit
 * in folders under `src/`.
 *
 * The root's own `util/` holds standalone tools that any feature can
 * use, such as install-solana-cli. Its code is checked as a feature's
 * is, and its tests and its code-fuzzing list are in the root's `test/`.
 */

/**
 * The project's feature sub-directories.
 * @type {string[]}
 */
export const FEATURES = [
  "x1-validator-private-rpc",
  "x1-validator-harvest-earnings",
];

/**
 * The root's folder of standalone tools that any feature can use, each
 * a folder whose `index.js` is the entry point, beside the modules a
 * feature may import.
 */
export const SHARED_TOOLS = "util";

/**
 * The folders whose test/code-fuzzing.json the gate's code-fuzzing stage
 * reads: the project's root, for the shared tools, then each feature.
 * @type {string[]}
 */
export const CODE_FUZZING_PLACES = [".", ...FEATURES];

/**
 * Where the programs a person or a scheduler starts by their path live:
 * the files directly in each feature's `src/`, and its standalone tools,
 * each either one file directly in `util/` or a folder in `util/` whose
 * `index.js` is the entry point. The dead-code checks walk the imports
 * from these files. A pattern is either `*.js`, a file directly in the
 * folder, or `* /index.js` without the space, an `index.js` one folder
 * down.
 * @type {{folder: string, pattern: string}[]}
 */
export const ENTRY_POINT_PLACES = [
  ...FEATURES.flatMap((feature) => [
    { folder: `${feature}/src`, pattern: "*.js" },
    { folder: `${feature}/util`, pattern: "*.js" },
    { folder: `${feature}/util`, pattern: "*/index.js" },
  ]),
  { folder: SHARED_TOOLS, pattern: "*/index.js" },
];

/**
 * The entry points, as globs.
 * @type {string[]}
 */
export const ENTRY_POINT_GLOBS = ENTRY_POINT_PLACES.map(
  ({ folder, pattern }) => `${folder}/${pattern}`,
);

/**
 * Folders of files a feature installs into another program instead of
 * importing: JavaScript files that nginx runs through its njs module. No
 * entry point loads them, but tests do, and their own lint block knows
 * they run in njs, not Node.js.
 * @type {string[]}
 */
export const INSTALLED_FOLDERS = FEATURES.map(
  (feature) => `${feature}/src/njs`,
);

/**
 * The installed files, as globs.
 * @type {string[]}
 */
export const INSTALLED_GLOBS = INSTALLED_FOLDERS.map(
  (folder) => `${folder}/**/*.js`,
);

/**
 * The folders that hold tests: the root's, for the project's own
 * tooling, and each feature's.
 * @type {string[]}
 */
export const TEST_FOLDERS = [
  "test",
  ...FEATURES.map((feature) => `${feature}/test`),
];

/**
 * Test files, as globs.
 * @type {string[]}
 */
export const TEST_FILE_GLOBS = TEST_FOLDERS.map(
  (folder) => `${folder}/**/*.test.js`,
);

/**
 * Every JavaScript file in a test folder, helpers included, as globs.
 * @type {string[]}
 */
export const TEST_JS_TARGETS = TEST_FOLDERS.map(
  (folder) => `${folder}/**/*.js`,
);

/**
 * The scripts of the gate's code-fuzzing stage. They use Node.js's
 * module.registerHooks, which Node.js still marks experimental.
 * @type {string[]}
 */
export const CODE_FUZZING_TARGETS = [
  "scripts/_code-fuzzing.js",
  "scripts/check-code-fuzzing.js",
  "scripts/try-code-fuzzing.js",
];

/**
 * Every JavaScript file under ESLint and Prettier, as globs.
 * @type {string[]}
 */
export const JS_TARGETS = [
  "*.js",
  "scripts/**/*.js",
  "eslint-rules/**/*.js",
  ...TEST_JS_TARGETS,
  ...FEATURES.flatMap((feature) => [
    `${feature}/src/**/*.js`,
    `${feature}/util/**/*.js`,
  ]),
  `${SHARED_TOOLS}/**/*.js`,
];

/**
 * Code the security pass checks, as globs: what the features and the
 * shared tools run, and the project's own scripts. Tests are left out.
 * @type {string[]}
 */
export const SECURITY_TARGETS = [
  "scripts/**/*.js",
  ...FEATURES.flatMap((feature) => [
    `${feature}/src/**/*.js`,
    `${feature}/util/**/*.js`,
  ]),
  `${SHARED_TOOLS}/**/*.js`,
];

/**
 * Files the secret scan checks, as globs: the security pass's code, plus
 * the places a credential is most likely to be committed by accident.
 * @type {string[]}
 */
export const SECRET_TARGETS = [...SECURITY_TARGETS, ".env*", "**/*.json"];

/**
 * Markdown files under markdownlint, as globs.
 * @type {string[]}
 */
export const MARKDOWN_TARGETS = [
  "README.md",
  "CLAUDE.md",
  "docs/*.md",
  "docs/claude/*.md",
  ...FEATURES.flatMap((feature) => [
    `${feature}/README.md`,
    `${feature}/docs/*.md`,
    `${feature}/examples/README.md`,
    `${feature}/app-config/user-configurable/README.md`,
  ]),
];

/**
 * Code the coverage report measures, as globs: what the features and
 * the shared tools run.
 * @type {string[]}
 */
export const COVERAGE_TARGETS = [
  ...FEATURES.flatMap((feature) => [
    `${feature}/src/**/*.js`,
    `${feature}/util/**/*.js`,
  ]),
  `${SHARED_TOOLS}/**/*.js`,
];
