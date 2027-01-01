// Runs every "guard:" script of package.json, even when one fails, and prints only what failed.
// Claude Code calls it with --start when a session begins, and with --hook before it finishes:
// if the session changed nothing it says nothing, and if a guard fails, exit code 2 sends the text back.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HOOK = process.argv.includes("--hook");
const START = process.argv.includes("--start");
const git = (args, options) => spawnSync("git", args, { encoding: "utf8", maxBuffer: 2 ** 28, ...options });

// Windows can write one folder in two ways (RUNNER~1). The native call gives one name.
const real = (folder) => realpathSync.native(folder);

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const input = HOOK || START ? JSON.parse(readFileSync(0, "utf8").trim() || "{}") : {};
if (input.cwd && existsSync(input.cwd)) {
  // The agent may be in a worktree: that is what has to be checked. Never the scripts of another repository.
  const at = (cwd) => {
    const { status, stdout } = git(["rev-parse", "--git-common-dir", "--show-toplevel"], { cwd });
    const [common, top] = stdout?.trim().split(/\r?\n/) ?? [];
    return status === 0 ? { repository: real(path.resolve(cwd, common)), top } : null;
  };
  const [here, there] = [at(process.cwd()), at(input.cwd)];
  // Only a project in the root of its repository: in another place, the folder of this file is the one that counts.
  if (here && here.repository === there?.repository && real(here.top) === real(process.cwd()) && existsSync(path.join(there.top, "scripts/guard.mjs"))) process.chdir(there.top);
}
const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));

/** The state of the files, or null when git cannot say it. */
function state() {
  const head = git(["rev-parse", "--verify", "-q", "HEAD"]);
  const files = git(["ls-files", "--others", "--exclude-standard"]);
  // A name that ends in "/" is another repository or a worktree.
  const list = (files.stdout ?? "").split("\n").filter((f) => f && !/\/"?$/.test(f)).map((f) => `${f}\n`).join("");
  // Before the first commit, compare with the empty tree of git.
  const parts = [git(["diff", head.status === 0 ? "HEAD" : "4b825dc642cb6eb9a060e54bf8d69288fbee4904"]), files, git(["hash-object", "--stdin-paths"], { input: list })];
  if (parts.some(({ status }) => status !== 0)) return null;
  parts.push(head);
  return createHash("sha256").update(parts.map(({ stdout }) => stdout).join("\0")).digest("hex");
}

/** Where the state at the start of this session is kept: outside the project. */
const record = () => `${tmpdir()}/guard-${createHash("sha256").update(`${process.cwd()} ${input.session_id}`).digest("hex")}`;

const run = (name) =>
  new Promise((done) => {
    let text = "";
    const child = spawn(scripts[name], {
      shell: true,
      env: { ...process.env, PATH: `${process.cwd()}/node_modules/.bin${process.platform === "win32" ? ";" : ":"}${process.env.PATH}`, NO_COLOR: "1", NEXT_TELEMETRY_DISABLED: "1", ASTRO_TELEMETRY_DISABLED: "1" },
    });
    child.stdout.on("data", (part) => (text += part));
    child.stderr.on("data", (part) => (text += part));
    child.on("close", (code) => done({ name, code, text }));
  });

/** What to do, for the tools that only say where. */
const HINTS = {
  "guard:unused": "A program that a person runs by hand goes in scripts/. Take away only what your own change left without use.",
  "guard:copies": "Put what is the same in one function or component, and use it from both. If they only look alike and will change apart, ask the person.",
};

/** Nothing changed since the session began, or since the last time it was told what fails. */
function unchanged() {
  const file = record();
  const now = state();
  // Without git, the agent is stopped once: Claude Code says when it goes on because of a hook.
  if (now === null) return input.stop_hook_active === true;
  return [file, `${file}-told`].some((f) => existsSync(f) && readFileSync(f, "utf8") === now);
}

const told = () => writeFileSync(`${record()}-told`, state() ?? "");

if (START) {
  const file = record();
  // A session that is resumed or compacted starts again: the first state is the one that counts.
  if (!existsSync(file)) writeFileSync(file, state() ?? "");
} else if (HOOK && unchanged()) {
  // This session only read or answered, or it leaves to the person what it was told.
} else if (existsSync("node_modules/preflightrig")) {
  const results = await Promise.all(Object.keys(scripts).filter((name) => name.startsWith("guard:")).map(run));
  const failed = results.filter(({ code }) => code !== 0);
  // What a guard could not look at is said, also when nothing fails.
  for (const { text } of results) for (const line of text.match(/^Not checked: .*$/gm) ?? []) console.error(line);
  for (const { name, text } of failed) console.error(`== ${name}\n${text.trim()}\n${HINTS[name] ? `${HINTS[name]}\n` : ""}`);
  if (failed.length === 0) console.error(`guard: in order.${scripts["guard:site"] ? "" : " The build is apart."}`);
  else {
    console.error(`guard: ${failed.map(({ name }) => name).join(", ")} failed. Correct the code, not the guards.`);
    console.error("Correct only what your own change caused. Do not delete or change work that you did not make in this session: say what you found, leave it to the person, and finish.");
  }
  if (HOOK && failed.length > 0) told();
  process.exitCode = failed.length === 0 ? 0 : HOOK ? 2 : 1;
} else {
  console.error("guard: the tools are not installed, so nothing was checked. Install the packages of this project first.");
  if (HOOK) told();
  process.exitCode = HOOK ? 2 : 1;
}
