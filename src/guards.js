// The guards for a new Next.js project: tools that others maintain, already
// configured. This file only decides what to write; it runs nothing.
import fs from "node:fs";
import path from "node:path";
import { findSpecs } from "./find.js";
import { OLD_DECISIONS, SPEC_TEMPLATE } from "./templates.js";

const FROM = new URL("../guards/next/", import.meta.url);
/** Where each file goes. If one of these is already there, nothing is written. */
const FILES = [
  [".dependency-cruiser.mjs", "dependency-cruiser.mjs", "who may import whom"],
  ["eslint.guard.mjs", "eslint.guard.mjs", "your ESLint rules, and the ones that keep the order"],
  ["knip.json", "knip.json", "code that nobody uses"],
  [".jscpd.json", "jscpd.json", "code that is copied"],
  ["scripts/guard.mjs", "guard.mjs", "runs them all"],
];
const WORKFLOW = [".github/workflows/guard.yml", "guard.yml", "runs them on GitHub, with the build"];
const VITEST = ["vitest.config.mts", "vitest.config.mts", "the tests"];
/** If the project has its own, that one stays. */
const EXTRAS = [
  [".claude/agents/reviewer.md", "reviewer.md", "an agent that reviews and can only read"],
  [".worktreeinclude", "worktreeinclude", "local settings for each new worktree"],
];
const SETTINGS = ".claude/settings.json";
// "bun test" runs Bun's own test runner, not the script.
const testCommand = (manager) => (manager === "bun" ? "bun run test" : `${manager} test`);
// Rules that hold whatever the model decides: https://code.claude.com/docs/en/best-practices
const permissions = (manager) => ({ allow: [`Bash(${manager} run guard)`, `Bash(${testCommand(manager)})`], ask: ["Bash(git push *)"], deny: ["Read(.env*)", "Read(!.env.example)"] });
const hook = (flag) => [{ hooks: [{ type: "command", command: `node "$CLAUDE_PROJECT_DIR/scripts/guard.mjs" ${flag}`, timeout: 120 }] }];
const settings = (manager) => ({ permissions: permissions(manager), hooks: { SessionStart: hook("--start"), Stop: hook("--hook") } });
// The versions the guards were tried with.
const PACKAGES = "dependency-cruiser@18.9.1 knip@6.58.0 jscpd@5.4.4 preflightrig@0.5.1 server-only@0.0.1";
// create-next-app asks for the types of Node 20, and Vitest does not install next to them.
const TEST_PACKAGES = "@types/node@22.20.8 vitest@5.1.2 @vitejs/plugin-react@6.4.0 jsdom@31.3.0 @testing-library/react@16.3.3 @testing-library/dom@10.4.2";
const OWN_TESTS = ["ts", "mts", "js", "mjs"].flatMap((ext) => [`vitest.config.${ext}`, `jest.config.${ext}`]);
const INSTALL = { npm: "npm install -D --save-exact", pnpm: "pnpm add -D --save-exact", yarn: "yarn add -D --exact", bun: "bun add -d --exact" };
const SCRIPTS = {
  guard: "node scripts/guard.mjs",
  "guard:types": "next typegen && tsc --noEmit",
  "guard:imports": "depcruise . --config .dependency-cruiser.mjs --output-type err-long",
  "guard:code": "eslint --config eslint.guard.mjs",
  "guard:unused": "knip --config knip.json --no-config-hints",
  "guard:copies": "jscpd . --config .jscpd.json",
  "guard:instructions": "preflightrig check --strict --no-animation",
};
const MARK = "<!-- preflightrig:guard -->";

const section = (manager, spec) => `${MARK}
## How to work here

- Install: \`${manager} install\`. Tests: \`${testCommand(manager)}\`. Everything: \`${manager} run guard\`.
- Tests are files that end in \`.test.ts\` or \`.test.tsx\`. The build is apart: \`${manager} run build\`.
- Before you finish, run \`${manager} run guard\`. It says what is wrong, why, and what to do. Correct the code, not the guards. If a guard is wrong for this project, ask before you change it.
- For a change in behaviour: agree on what is wanted first${spec ? `, with a copy of \`${spec}\`` : " (see \`specs/\`)"}. Then a test that fails, then the code.
- Before you say that it is done, ask the \`reviewer\` agent to compare the change with what was asked.
- Decide each rule of the business in one place, and call it from the others.
${OLD_DECISIONS.join("\n")}
- Work on a branch, never on the main one.
- The guards do not see who may do what. Check the user in every server action.
`;

/** The steps of the workflow that depend on the package manager. */
const forPnpm = (text) =>
  [["          cache: npm\n", ""], ["- run: npm ci\n", "- run: npm install -g pnpm@12\n      - run: pnpm install --frozen-lockfile\n"], ["- run: npm run guard\n", "- run: pnpm run guard\n"], ["- run: npm run build\n", "- run: pnpm run build\n"]].reduce((all, [from, to]) => all.replace(from, to), text);

const lstat = (root, rel) => fs.lstatSync(path.join(root, rel), { throwIfNoEntry: false });
const read = (root, rel) => fs.readFileSync(path.join(root, rel), "utf8");

/** package.json with our scripts, in its own indentation, or null if a name is taken. */
function withScripts(text, manager) {
  const pkg = JSON.parse(text.replace(/^\uFEFF/, ""));
  const scripts = pkg.scripts ?? {};
  const ours = { ...(scripts.test ? {} : { test: "vitest run --passWithNoTests" }), ...SCRIPTS, "guard:tests": scripts.test ? `${manager} run test` : "vitest run --passWithNoTests" };
  if (Object.entries(ours).some(([name, command]) => scripts[name] !== undefined && scripts[name] !== command)) return null;
  const indent = text.match(/^[ \t]+(?=")/m)?.[0] ?? "  ";
  return `${JSON.stringify({ ...pkg, scripts: { ...scripts, ...ours } }, null, indent)}\n`;
}

/** Every folder on the way must be a plain folder: a link could lead out of the project. */
function blocked(root, rel) {
  const parts = rel.split("/").slice(0, -1);
  return parts.map((_, i) => parts.slice(0, i + 1).join("/")).find((dir) => lstat(root, dir) && !lstat(root, dir).isDirectory());
}

/** Whether this is a Next.js project at all. */
export function isNext(root) {
  try {
    const pkg = JSON.parse(read(root, "package.json").replace(/^\uFEFF/, ""));
    return Boolean(pkg.dependencies?.next ?? pkg.devDependencies?.next);
  } catch {
    return false;
  }
}

/**
 * What would be written, without writing it.
 * @returns {{unknown: string} | {taken: string[]} | {done: true} |
 *   {check: string, writes: {rel: string, text: string, why: string, was: string | null}[], notes: string[], install: string, command: string}}
 */
export function planGuards(root, manager) {
  if (!["app", "src/app"].some((dir) => lstat(root, dir)?.isDirectory())) return { unknown: "it has no app/ folder, and the guards only know that one" };
  if (!lstat(root, "eslint.config.mjs")) return { unknown: "it has no eslint.config.mjs, and the guards are built on ESLint" };

  const command = `${manager} run guard`;
  const ownTests = OWN_TESTS.some((f) => lstat(root, f)) || Boolean(JSON.parse(read(root, "package.json").replace(/^\uFEFF/, "")).scripts?.test);
  const files = ownTests ? FILES : [...FILES, VITEST];
  const specs = findSpecs(root);
  const instructions = ["AGENTS.md", "CLAUDE.md"].find((f) => lstat(root, f)) ?? "AGENTS.md";
  const before = lstat(root, instructions)?.isFile() ? read(root, instructions) : "";
  if (before.includes(MARK)) return { done: true };

  const taken = files.map(([rel]) => rel).filter((rel) => lstat(root, rel));
  for (const [rel] of [...files, ...EXTRAS, WORKFLOW, [SETTINGS], ["specs/TEMPLATE.md"]]) if (blocked(root, rel)) taken.push(blocked(root, rel));
  if (lstat(root, instructions) && !lstat(root, instructions).isFile()) taken.push(instructions);
  const pkgText = read(root, "package.json");
  const pkg = withScripts(pkgText, manager);
  if (pkg === null || !lstat(root, "package.json").isFile()) taken.push("the guard scripts of package.json");
  if (taken.length > 0) return { taken: [...new Set(taken)] };

  const notes = [];
  const source = ([rel, name, why]) => ({ rel, why, was: null, text: fs.readFileSync(new URL(name, FROM), "utf8").replaceAll("\r\n", "\n") });
  const writes = files.map(source);
  for (const extra of EXTRAS) if (!lstat(root, extra[0])) writes.push(source(extra));
  const template = "specs/TEMPLATE.md";
  if (!specs) writes.push({ rel: template, why: "what is wanted, before it is built", was: null, text: SPEC_TEMPLATE });
  if (!["npm", "pnpm"].includes(manager)) notes.push("The workflow for GitHub is written for npm and pnpm, so it was left out.");
  else if (lstat(root, WORKFLOW[0])) notes.push(`${WORKFLOW[0]} is already there and was left as it is.`);
  else writes.push(manager === "pnpm" ? { ...source(WORKFLOW), text: forPnpm(source(WORKFLOW).text) } : source(WORKFLOW));
  if (lstat(root, SETTINGS)) notes.push(`${SETTINGS} is already there and was left as it is. To have the same rules, add this to it:\n${JSON.stringify(settings(manager), null, 2)}`);
  else writes.push({ rel: SETTINGS, why: "Claude Code runs them before it finishes, asks before a push, and does not read .env", was: null, text: `${JSON.stringify(settings(manager), null, 2)}\n` });
  const ignored = lstat(root, ".gitignore")?.isFile() ? read(root, ".gitignore") : "";
  if (!lstat(root, ".gitignore") || (lstat(root, ".gitignore").isFile() && !/^\/?\.claude(\/worktrees)?\/?\s*$/m.test(ignored)))
    writes.push({ rel: ".gitignore", why: "leaves out the worktrees of Claude Code", was: lstat(root, ".gitignore") ? ignored : null, text: `${ignored}${ignored === "" ? "" : ignored.endsWith("\n") ? "\n" : "\n\n"}# worktrees of Claude Code\n.claude/worktrees/\n` });
  writes.push({ rel: "package.json", why: "adds the guard scripts", was: pkgText, text: pkg });
  writes.push({ rel: instructions, why: "adds how to work here", was: before || null, text: `${before}${before === "" ? "# Agent instructions\n\n" : before.endsWith("\n") ? "\n" : "\n\n"}${section(manager, specs ? null : template)}` });
  // Without this, a CLAUDE.md in this folder or in one above makes Claude Code skip AGENTS.md.
  const claude = ["CLAUDE.md", ".claude/CLAUDE.md"].find((f) => lstat(root, f));
  if (instructions === "AGENTS.md" && !claude) writes.push({ rel: "CLAUDE.md", why: "makes Claude Code read AGENTS.md in every case", was: null, text: "@AGENTS.md\n" });
  else if (instructions === "AGENTS.md" && !(lstat(root, claude).isFile() && /@(\.{1,2}\/)?AGENTS\.md\b/.test(read(root, claude))))
    notes.push(`${claude} is already there and was left as it is. With it, Claude Code does not read AGENTS.md. To have both, add this line to it: ${claude === "CLAUDE.md" ? "@AGENTS.md" : "@../AGENTS.md"}`);
  const check = writes.some(({ rel }) => rel === WORKFLOW[0]) ? 'the check "In order"' : `a check that runs "${command}" and the build`;
  return { writes, notes, check, install: `${INSTALL[manager]} ${PACKAGES}${ownTests ? "" : ` ${TEST_PACKAGES}`}`, command };
}

export function writeGuards(root, writes) {
  for (const { rel, text, was } of writes) {
    if (was === null) {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), text, { flag: "wx" });
    } else {
      if (read(root, rel) !== was) throw new Error(`${rel} changed in the meantime`);
      fs.writeFileSync(path.join(root, rel), text);
    }
  }
}
