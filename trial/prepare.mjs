// node trial/prepare.mjs <folder> <src|root|astro>: the project of the trial with the guards of this copy, installed as a person would.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [folder, layout] = process.argv.slice(2);
if (!folder || !["src", "root", "astro"].includes(layout) || fs.existsSync(folder)) {
  console.error("Usage: node trial/prepare.mjs <a folder that does not exist> <src|root|astro>");
  process.exit(2);
}
const here = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const app = path.resolve(folder);
const sh = (command) => execSync(command, { cwd: app, stdio: ["ignore", "pipe", "inherit"], encoding: "utf8", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", ASTRO_TELEMETRY_DISABLED: "1" } });

fs.cpSync(here(layout === "astro" ? "astro" : "next"), app, { recursive: true });
if (layout === "root") {
  for (const name of fs.readdirSync(path.join(app, "src"))) fs.renameSync(path.join(app, "src", name), path.join(app, name));
  fs.rmdirSync(path.join(app, "src"));
  const config = path.join(app, "tsconfig.json");
  fs.writeFileSync(config, fs.readFileSync(config, "utf8").replace("./src/*", "./*"));
}
sh("npm ci");
const plan = sh(`"${process.execPath}" "${here("../bin/create-preflightrig.js")}" --yes`);
sh(plan.match(/npm install -D .*/)[0]);
console.log(sh("npm run guard") && `Ready: ${app}`);
