// node run.mjs <app> <src|root|astro> [filter]: every case, in copies of <app> made beside it, against its expected answer.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [app, layout, filter = ""] = process.argv.slice(2);
const cases = Object.entries(JSON.parse(fs.readFileSync(new URL(layout === "astro" ? "cases-astro.json" : "cases.json", import.meta.url), "utf8"))).filter(([name]) => name.includes(filter));
const sh = (cwd, command) =>
  new Promise((done) => {
    let text = "";
    const child = spawn(command, { cwd, shell: true, env: { ...process.env, DATABASE_URL: "postgres://x:x@127.0.0.1:1/x", NEXT_TELEMETRY_DISABLED: "1", ASTRO_TELEMETRY_DISABLED: "1" } });
    child.stdout.on("data", (part) => (text += part));
    child.stderr.on("data", (part) => (text += part));
    child.on("close", (code) => done({ code, text }));
  });
const place = (file) => (layout !== "root" ? file : file.replace("src/../", "").replace(/^src\//, ""));
let next = 0, wrong = 0;
await Promise.all([1, 2, 3, 4].map(async (n) => {
  const dir = `${app}-${layout}-${n}`;
  // The copies are new each time, so that they have the guards of <app>.
  fs.rmSync(dir, { recursive: true, force: true });
  fs.cpSync(app, dir, { recursive: true, verbatimSymlinks: true, mode: fs.constants.COPYFILE_FICLONE });
  while (next < cases.length) {
    const [name, { expect, files, packages }] = cases[next++];
    const before = {};
    // Packages that the project declares. What they bring is in <files>, under node_modules/.
    if (packages) {
      const json = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
      files["package.json"] = JSON.stringify({ ...json, dependencies: { ...json.dependencies, ...packages } });
    }
    for (const [file, text] of Object.entries(files)) {
      const at = path.join(dir, place(file));
      before[at] = fs.existsSync(at) ? fs.readFileSync(at) : null;
      fs.mkdirSync(path.dirname(at), { recursive: true });
      fs.writeFileSync(at, layout !== "root" ? text : text.replace("../../../", "../../"));
    }
    const { code, text } = await sh(dir, "npm run -s guard");
    let right = expect === "OK" || expect === null ? code === 0 : code === 1 && text.includes(expect);
    if (expect === "BUILD") right = code === 0 && (await sh(dir, "npx next build")).text.includes("server-only");
    if (!right) { wrong++; console.log(`WRONG ${name} (expected ${expect})\n${text.slice(0, 700)}\n`); }
    for (const [at, text] of Object.entries(before)) {
      if (text) { fs.writeFileSync(at, text); continue; }
      fs.rmSync(at);
      for (let up = path.dirname(at); fs.readdirSync(up).length === 0; up = path.dirname(up)) fs.rmdirSync(up);
    }
  }
}));
console.log(`${layout}: ${cases.length} cases, ${wrong} wrong`);
process.exitCode = wrong ? 1 : 0;
