// The guards for a new Next.js project: tools that others maintain, already
// configured. This file only decides what to write; it runs nothing.
import fs from "node:fs";
import path from "node:path";

const FROM = new URL("../guards/next/", import.meta.url);
/** Where each file goes. The last ones are kept if the project has its own. */
const FILES = [
  [".dependency-cruiser.mjs", "dependency-cruiser.mjs", "who may import whom"],
  ["eslint.guard.mjs", "eslint.guard.mjs", "your ESLint rules, and the ones that keep the order"],
  ["knip.json", "knip.json", "code that nobody uses"],
  [".jscpd.json", "jscpd.json", "code that is copied"],
  ["scripts/guard.mjs", "guard.mjs", "runs them all"],
];
const WORKFLOW = [".github/workflows/guard.yml", "guard.yml", "runs them on GitHub, with the build"];
const SETTINGS = ".claude/settings.json";
const HOOK = 'node "$CLAUDE_PROJECT_DIR/scripts/guard.mjs" --hook';
const SETTINGS_TEXT = `${JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: HOOK, timeout: 120 }] }] } }, null, 2)}\n`;
// The versions the guards were tried with.
const PACKAGES = "dependency-cruiser@18.9.1 knip@6.58.0 jscpd@5.4.4 preflightrig@0.4.0 server-only@0.0.1";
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

const section = (command) => `${MARK}
## Order

- Before you finish, run \`${command}\`. It says what is out of order, why, and where it goes.
- Correct the code, not the guards. If a guard is wrong for this project, ask before you change it.
- Pages go in \`app/\`, what they share in \`components/\`, \`hooks/\` and \`lib/\`, and data and secrets in \`server/\`.
- The guards do not see who may do what. Check the user in every server action.
`;

const lstat = (root, rel) => fs.lstatSync(path.join(root, rel), { throwIfNoEntry: false });
const read = (root, rel) => fs.readFileSync(path.join(root, rel), "utf8");

/** package.json with our scripts, in its own indentation, or null if a name is taken. */
function withScripts(text) {
  const pkg = JSON.parse(text.replace(/^\uFEFF/, ""));
  const scripts = pkg.scripts ?? {};
  if (Object.entries(SCRIPTS).some(([name, command]) => scripts[name] !== undefined && scripts[name] !== command)) return null;
  const indent = text.match(/^[ \t]+(?=")/m)?.[0] ?? "  ";
  return `${JSON.stringify({ ...pkg, scripts: { ...scripts, ...SCRIPTS } }, null, indent)}\n`;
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
 *   {writes: {rel: string, text: string, why: string, was: string | null}[], notes: string[], install: string, command: string}}
 */
export function planGuards(root, manager) {
  if (!["app", "src/app"].some((dir) => lstat(root, dir)?.isDirectory())) return { unknown: "it has no app/ folder, and the guards only know that one" };
  if (!lstat(root, "eslint.config.mjs")) return { unknown: "it has no eslint.config.mjs, and the guards are built on ESLint" };

  const command = `${manager} run guard`;
  const instructions = ["AGENTS.md", "CLAUDE.md"].find((f) => lstat(root, f)) ?? "AGENTS.md";
  const before = lstat(root, instructions)?.isFile() ? read(root, instructions) : "";
  if (before.includes(MARK)) return { done: true };

  const taken = FILES.map(([rel]) => rel).filter((rel) => lstat(root, rel));
  for (const [rel] of [...FILES, WORKFLOW, [SETTINGS]]) if (blocked(root, rel)) taken.push(blocked(root, rel));
  if (lstat(root, instructions) && !lstat(root, instructions).isFile()) taken.push(instructions);
  const pkgText = read(root, "package.json");
  const pkg = withScripts(pkgText);
  if (pkg === null || !lstat(root, "package.json").isFile()) taken.push("the guard scripts of package.json");
  if (taken.length > 0) return { taken: [...new Set(taken)] };

  const notes = [];
  const source = ([rel, name, why]) => ({ rel, why, was: null, text: fs.readFileSync(new URL(name, FROM), "utf8") });
  const writes = FILES.map(source);
  if (manager !== "npm") notes.push("The workflow for GitHub is written for npm, so it was left out.");
  else if (lstat(root, WORKFLOW[0])) notes.push(`${WORKFLOW[0]} is already there and was left as it is.`);
  else writes.push(source(WORKFLOW));
  if (lstat(root, SETTINGS)) notes.push(`${SETTINGS} is already there and was left as it is. To run the guards when Claude Code finishes, add a Stop hook with: ${HOOK}`);
  else writes.push({ rel: SETTINGS, why: "Claude Code runs them before it finishes", was: null, text: SETTINGS_TEXT });
  writes.push({ rel: "package.json", why: "adds the guard scripts", was: pkgText, text: pkg });
  writes.push({ rel: instructions, why: "adds a section called Order", was: before || null, text: `${before}${before === "" ? "# Agent instructions\n\n" : before.endsWith("\n") ? "\n" : "\n\n"}${section(command)}` });
  return { writes, notes, install: `${INSTALL[manager]} ${PACKAGES}`, command };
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
