// Builds the site in a folder of its own, never in dist/, and looks at what would be published.
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";

const OUT = "node_modules/.guard/site";
const fail = (text) => {
  console.error(text);
  process.exitCode = 1;
};

rmSync(OUT, { recursive: true, force: true });
const { status, stdout, stderr } = spawnSync(`astro build --outDir ${OUT}`, { shell: true, encoding: "utf8", maxBuffer: 2 ** 28 });
const said = `${stdout}${stderr}`;
if (status !== 0) fail(`The site does not build:\n${said.trim().split("\n").slice(-25).join("\n")}`);

// Astro only warns, in two ways: one for files and one for dynamic routes.
const twice = said.split("\n").filter((line) => /is defined in both|conflicts with higher priority route/.test(line)).map((line) => line.replace(/^.*?\] /, "  "));
if (twice.length > 0) fail(`Two files make the same page, and only one is published. Delete one, or leave it out of getStaticPaths:\n${[...new Set(twice)].join("\n")}`);
