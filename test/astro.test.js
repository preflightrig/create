import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { run } from "../src/cli.js";
import astro from "../src/kits/astro.js";

const STARTER = {
  "package.json": `${JSON.stringify({ name: "x", type: "module", scripts: { dev: "astro dev", build: "astro build" }, dependencies: { astro: "^7.5.8" } }, null, 2)}\n`,
  "AGENTS.md": "## Development\n\nUse `astro dev --background`.\n",
  "src/pages/index.astro": "<p>x</p>\n",
};

async function create(files, args = ["--yes"]) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "astro-"));
  process.once("exit", () => fs.rmSync(root, { recursive: true, force: true }));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  let out = "";
  const code = await run(args, { cwd: root, out: (s) => (out += s), ask: null });
  const read = (rel) => (fs.existsSync(path.join(root, rel)) ? fs.readFileSync(path.join(root, rel), "utf8") : null);
  return { code, out, read };
}

describe("guards for a new Astro project", () => {
  test("adds the guards and keeps every line that was there", async () => {
    const { code, out, read } = await create(STARTER);
    assert.equal(code, 0);
    assert.match(out, /in this Astro project/);
    for (const f of ["scripts/guard.mjs", "scripts/site.mjs", "eslint.guard.mjs", "knip.guard.mjs", ".jscpd.json", "vitest.config.ts", ".claude/settings.json", ".claude/agents/reviewer.md", "specs/TEMPLATE.md"]) assert.ok(read(f), f);
    assert.ok(read("AGENTS.md").startsWith(STARTER["AGENTS.md"]));
    assert.equal(read("CLAUDE.md"), "@AGENTS.md\n");
    const { scripts } = JSON.parse(read("package.json"));
    for (const [name, command] of Object.entries({ dev: "astro dev", build: "astro build", guard: "node scripts/guard.mjs", ...astro.scripts })) assert.equal(scripts[name], command);
  });

  test("leaves nothing that is only for Next.js", async () => {
    const { out, read } = await create(STARTER);
    assert.equal(read(".dependency-cruiser.mjs"), null);
    for (const f of [".github/workflows/guard.yml", "AGENTS.md", "vitest.config.ts", "eslint.guard.mjs"]) assert.doesNotMatch(read(f), /next\.|Next\.js|server action/, f);
    assert.doesNotMatch(out, /Next\.js/);
  });

  test("the words that it changes in the shared files are still there", () => {
    for (const [name, pairs] of Object.entries(astro.adapt))
      for (const [from] of pairs) assert.ok(fs.readFileSync(new URL(`../guards/${name}`, import.meta.url), "utf8").includes(from), `${name}: ${from}`);
  });

  test("it says where the documentation for agents is, and adds nothing", async () => {
    const { out, read } = await create(STARTER);
    assert.match(out, /https:\/\/mcp\.docs\.astro\.build\/mcp/);
    assert.equal(read(".mcp.json"), null);
  });

  test("TypeScript stays in the version that astro check understands", async () => assert.match((await create(STARTER)).out, /npm install -D --save-exact .*typescript@6\./));

  test("without src/pages it says that it does not know the project, and writes no guard", async () => {
    const { "src/pages/index.astro": _, ...rest } = STARTER;
    const { code, out, read } = await create(rest);
    assert.equal(code, 0);
    assert.match(out, /src\/pages/);
    assert.equal(read("scripts/guard.mjs"), null);
  });

  test("a cycle fails, and is not only a warning", async () => assert.match((await create(STARTER)).read("knip.guard.mjs"), /rules: \{ cycles: "error" \}/));

  test("with its own settings for knip, nothing is written", async () => {
    const { out, read } = await create({ ...STARTER, "knip.json": "{}\n" });
    assert.match(out, /Nothing was written[^]*knip\.json/);
    assert.equal(read("scripts/guard.mjs"), null);
  });

  test("every program of the kit is out of the ESLint rules of the project", async () => {
    const { read } = await create(STARTER);
    assert.match(read("eslint.guard.mjs"), /ignores: \[.*"\{eslint,knip\}\.guard\.mjs", "scripts\/\{guard,site\}\.mjs"\]/);
  });

  test("a second script with the same name stops it", async () => {
    const { code, out, read } = await create({ ...STARTER, "scripts/site.mjs": "mine\n" });
    assert.equal(code, 1);
    assert.match(out, /scripts\/site\.mjs/);
    assert.equal(read("scripts/site.mjs"), "mine\n");
  });
});
