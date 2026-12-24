// Runs every "guard:" script of package.json, even when one fails, and prints only what failed.
// Claude Code calls it with --start when a session begins, and with --hook before it finishes:
// if the session changed nothing it says nothing, and if a guard fails, exit code 2 sends the text back.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const HOOK = process.argv.includes("--hook");
const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));

/** The state of the files, or null outside git. */
function state() {
  const git = (args, input) => spawnSync("git", args, { input, encoding: "utf8", maxBuffer: 2 ** 28 });
  const files = git(["ls-files", "--others", "--exclude-standard"]);
  if (files.status !== 0) return null;
  const parts = [git(["rev-parse", "HEAD"]), git(["diff", "HEAD"]), files, git(["hash-object", "--stdin-paths"], files.stdout)];
  return createHash("sha256").update(parts.map(({ stdout }) => stdout).join("\0")).digest("hex");
}

/** Where the state at the start of this session is kept: outside the project. */
let id;
function record() {
  id ??= JSON.parse(readFileSync(0, "utf8")).session_id;
  return `${tmpdir()}/guard-${createHash("sha256").update(`${process.cwd()} ${id}`).digest("hex")}`;
}

const run = (name) =>
  new Promise((done) => {
    let text = "";
    const child = spawn(scripts[name], {
      shell: true,
      env: { ...process.env, PATH: `${process.cwd()}/node_modules/.bin${process.platform === "win32" ? ";" : ":"}${process.env.PATH}`, NO_COLOR: "1", NEXT_TELEMETRY_DISABLED: "1" },
    });
    child.stdout.on("data", (part) => (text += part));
    child.stderr.on("data", (part) => (text += part));
    child.on("close", (code) => done({ name, code, text }));
  });

/** Nothing changed since the session began, or since the last time it was told what fails. */
function unchanged() {
  const file = record();
  const now = state();
  return now !== null && [file, `${file}-told`].some((f) => existsSync(f) && readFileSync(f, "utf8") === now);
}

if (process.argv.includes("--start")) {
  const file = record();
  // A session that is resumed or compacted starts again: the first state is the one that counts.
  if (!existsSync(file)) writeFileSync(file, state() ?? "");
} else if (HOOK && unchanged()) {
  // This session only read or answered, or it leaves to the person what it was told.
} else if (existsSync("node_modules/dependency-cruiser")) {
  const results = await Promise.all(Object.keys(scripts).filter((name) => name.startsWith("guard:")).map(run));
  const failed = results.filter(({ code }) => code !== 0);
  for (const { name, text } of failed) console.error(`== ${name}\n${text.trim()}\n`);
  if (failed.length === 0) console.error("guard: in order");
  else {
    console.error(`guard: ${failed.map(({ name }) => name).join(", ")} failed. Correct the code, not the guards.`);
    console.error("Correct only what your own change caused. Do not delete or change work that you did not make in this session: say what you found, leave it to the person, and finish.");
  }
  if (HOOK && failed.length > 0) writeFileSync(`${record()}-told`, state() ?? "");
  process.exitCode = failed.length === 0 ? 0 : HOOK ? 2 : 1;
} else {
  console.error("guard: the tools are not installed, so nothing was checked. Install the packages of this project first.");
  process.exitCode = 1;
}
