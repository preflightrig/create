// Runs every "guard:" script of package.json, even when one fails, and prints only what failed.
// With --hook it answers Claude Code: exit code 2 sends the text back to the agent.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const FAILED = process.argv.includes("--hook") ? 2 : 1;
const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));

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

if (existsSync("node_modules/dependency-cruiser")) {
  const results = await Promise.all(Object.keys(scripts).filter((name) => name.startsWith("guard:")).map(run));
  const failed = results.filter(({ code }) => code !== 0);
  for (const { name, text } of failed) console.error(`== ${name}\n${text.trim()}\n`);
  console.error(failed.length === 0 ? "guard: in order" : `guard: ${failed.map(({ name }) => name).join(", ")} failed. Correct the code, not the guards.`);
  process.exitCode = failed.length === 0 ? 0 : FAILED;
} else {
  console.error("guard: the tools are not installed, so nothing was checked. Install the packages of this project first.");
  process.exitCode = 1;
}
