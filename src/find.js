// What the repository already has. Only fixed names leave this file: text
// written by others (script contents, project names) never reaches an AGENTS.md.
import fs from "node:fs";
import path from "node:path";

const INSTRUCTIONS = [
  "AGENTS.md",
  "CLAUDE.md",
  "GEMINI.md",
  ".github/copilot-instructions.md",
  ".cursorrules",
  ".cursor/rules",
  ".windsurfrules",
  ".clinerules",
  ".claude/CLAUDE.md",
];
const SPEC_FOLDERS = ["specs", "docs/specs", "decisions", "docs/decisions", "docs/adr", "rfcs", "docs/rfcs"];
const LOCKFILES = { "pnpm-lock.yaml": "pnpm", "yarn.lock": "yarn", "bun.lock": "bun", "bun.lockb": "bun", "package-lock.json": "npm" };
const PLACEHOLDER = /no test specified/;

const lstat = (root, rel) => fs.lstatSync(path.join(root, rel), { throwIfNoEntry: false });

function read(root, rel) {
  try {
    return fs.readFileSync(path.join(root, rel), "utf8");
  } catch {
    return null;
  }
}

/** The first instruction file for any agent, a dangling link included, or null. */
export const findInstructions = (root) => INSTRUCTIONS.find((f) => lstat(root, f)) ?? null;

/** A real folder (not a link) with at least one Markdown file. */
export const findSpecs = (root) =>
  SPEC_FOLDERS.find((d) => lstat(root, d)?.isDirectory() && fs.readdirSync(path.join(root, d)).some((f) => f.endsWith(".md"))) ?? null;

/** The package manager: the declared one, then the lockfile, then npm. */
export function findManager(root, pkg) {
  const declared = String(pkg?.packageManager ?? "").match(/^(npm|pnpm|yarn|bun)@/)?.[1];
  return declared ?? LOCKFILES[Object.keys(LOCKFILES).find((f) => lstat(root, f))] ?? "npm";
}

function nodeCommands(root, problems) {
  const text = read(root, "package.json");
  if (text === null) return [];
  let pkg;
  try {
    pkg = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    problems.push("package.json is not valid JSON, so its scripts were not read.");
    return [];
  }
  const manager = findManager(root, pkg);
  const has = (name) => {
    const script = pkg?.scripts?.[name];
    return typeof script === "string" && script.trim() !== "" && !PLACEHOLDER.test(script);
  };
  const command = (name) => {
    if (manager === "npm") return name === "test" ? "npm test" : `npm run ${name}`;
    // "bun test" runs Bun's own test runner, not the script.
    return manager === "bun" ? `bun run ${name}` : `${manager} ${name}`;
  };
  return [
    ["Test", ["test"]],
    ["Lint", ["lint"]],
    ["Type check", ["typecheck", "type-check"]],
    ["Build", ["build"]],
  ].flatMap(([label, names]) => names.filter(has).slice(0, 1).map((n) => ({ label, command: command(n) })));
}

/** @returns {{commands: {label: string, command: string}[], problems: string[]}} */
export function findCommands(root) {
  const problems = [];
  const commands = nodeCommands(root, problems);
  const add = (label, command) => commands.push({ label, command });
  if (lstat(root, "Cargo.toml")) {
    add("Test", "cargo test");
    add("Build", "cargo build");
  }
  if (lstat(root, "go.mod")) {
    add("Test", "go test ./...");
    add("Lint", "go vet ./...");
  }
  const makefile = read(root, "Makefile") ?? "";
  for (const [label, target] of [["Test", "test"], ["Lint", "lint"], ["Build", "build"]]) {
    if (new RegExp(`^${target}\\s*:(?!=)`, "m").test(makefile)) add(label, `make ${target}`);
  }
  return { commands, problems };
}
