// Runs every "guard:" script of package.json, even when one fails, and prints only what failed.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const guards = Object.keys(JSON.parse(readFileSync("package.json", "utf8")).scripts).filter((name) => name.startsWith("guard:"));

const run = (name) =>
  new Promise((done) => {
    let text = "";
    const child = spawn(`npm run --silent ${name}`, { shell: true, env: { ...process.env, NO_COLOR: "1", NEXT_TELEMETRY_DISABLED: "1" } });
    child.stdout.on("data", (part) => (text += part));
    child.stderr.on("data", (part) => (text += part));
    child.on("close", (code) => done({ name, code, text }));
  });

const failed = (await Promise.all(guards.map(run))).filter(({ code }) => code !== 0);
for (const { name, text } of failed) console.error(`== ${name}\n${text.trim()}\n`);
console.error(failed.length === 0 ? "guard: in order" : `guard: ${failed.map(({ name }) => name).join(", ")} failed. Correct the code, not the guards.`);
process.exitCode = failed.length === 0 ? 0 : 1;
