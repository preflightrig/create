import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { run } from "../src/cli.js";

const NEXT = {
  "package.json": `${JSON.stringify({ name: "x", scripts: { dev: "next dev", build: "next build" }, dependencies: { next: "16.5.3" }, devDependencies: { eslint: "^10" } }, null, 2)}\n`,
  "package-lock.json": "{}",
  "eslint.config.mjs": "export default [];\n",
  "AGENTS.md": "<!-- BEGIN:nextjs-agent-rules -->\nRead the guide.\n<!-- END:nextjs-agent-rules -->\n",
  "app/page.tsx": "export default function P() { return null; }\n",
};

async function inRepo(files, fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "guards-"));
  try {
    for (const [rel, text] of Object.entries(files)) {
      if (text === null) continue;
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), text);
    }
    const all = () => Object.fromEntries(fs.readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => { const p = path.join(f.parentPath, f.name); return [path.relative(root, p).split(path.sep).join("/"), fs.readFileSync(p, "utf8")]; }));
    const create = async (args = [], answers = null) => {
      let out = "";
      let asked = 0;
      const code = await run(args, { cwd: root, out: (s) => (out += s), ask: answers && (async () => (asked++, answers.shift() ?? "")) });
      return { code, out, asked, files: all() };
    };
    return await fn({ root, create, all });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

describe("guards for a new Next.js project", () => {
  test("adds the guards and keeps every line that was there", () =>
    inRepo(NEXT, async ({ create }) => {
      const { code, out, files } = await create(["--yes"]);
      assert.equal(code, 0);
      for (const f of [".dependency-cruiser.mjs", "eslint.guard.mjs", "knip.json", ".jscpd.json", "scripts/guard.mjs", ".github/workflows/guard.yml", ".claude/settings.json"]) assert.ok(files[f], f);
      assert.equal(files["eslint.config.mjs"], NEXT["eslint.config.mjs"]);
      assert.ok(files["AGENTS.md"].startsWith(NEXT["AGENTS.md"]));
      assert.match(files["AGENTS.md"], /npm run guard/);
      const pkg = JSON.parse(files["package.json"]);
      assert.equal(pkg.scripts.dev, "next dev");
      assert.ok(pkg.scripts.guard && pkg.scripts["guard:imports"]);
      assert.deepEqual(pkg.devDependencies, { eslint: "^10" }, "it does not write packages: the command does");
      assert.match(out, /npm install -D --save-exact dependency-cruiser@/);
      assert.match(out, /does not see|do not see/);
    }));

  test("one question for everything, and no writes nothing", () =>
    inRepo(NEXT, async ({ create, all }) => {
      const before = all();
      const no = await create([], ["n"]);
      assert.equal(no.asked, 1);
      assert.deepEqual(all(), before);
      const yes = await create([], ["y"]);
      assert.equal(yes.asked, 1);
      assert.ok(yes.files["scripts/guard.mjs"]);
    }));

  test("without a terminal it shows the plan and writes nothing", () =>
    inRepo(NEXT, async ({ create, all }) => {
      const before = all();
      const { code, out } = await create();
      assert.equal(code, 0);
      assert.match(out, /--yes/);
      assert.deepEqual(all(), before);
    }));

  test("a second run changes nothing", () =>
    inRepo(NEXT, async ({ create, all }) => {
      await create(["--yes"]);
      const before = all();
      const { code, out } = await create(["--yes"]);
      assert.equal(code, 0);
      assert.match(out, /already/);
      assert.deepEqual(all(), before);
    }));

  test("never overwrites: it stops, names the file and writes nothing", async () => {
    for (const own of ["knip.json", ".jscpd.json", ".dependency-cruiser.mjs", "scripts/guard.mjs"]) {
      await inRepo({ ...NEXT, [own]: "mine" }, async ({ create, all }) => {
        const before = all();
        const { code, out } = await create(["--yes"]);
        assert.equal(code, 1, own);
        assert.ok(out.includes(own));
        assert.deepEqual(all(), before);
      });
    }
  });

  test("another guard script in package.json is not replaced", () => {
    const pkg = JSON.parse(NEXT["package.json"]);
    pkg.scripts.guard = "mine";
    return inRepo({ ...NEXT, "package.json": JSON.stringify(pkg) }, async ({ create, all }) => {
      const before = all();
      const { code } = await create(["--yes"]);
      assert.equal(code, 1);
      assert.deepEqual(all(), before);
    });
  });

  test("settings of Claude Code or a workflow that exist are kept, and it says what to add", () =>
    inRepo({ ...NEXT, ".claude/settings.json": '{"model":"x"}' }, async ({ create }) => {
      const { code, out, files } = await create(["--yes"]);
      assert.equal(code, 0);
      assert.equal(files[".claude/settings.json"], '{"model":"x"}');
      assert.match(out, /\.claude\/settings\.json.*already/);
      assert.match(out, /guard\.mjs" --hook/);
    }));

  test("keeps the indentation of package.json", () =>
    inRepo({ ...NEXT, "package.json": NEXT["package.json"].replaceAll("  ", "\t") }, async ({ create }) => {
      const { files } = await create(["--yes"]);
      assert.match(files["package.json"], /\n\t\t"guard": /);
      assert.ok(files["package.json"].endsWith("}\n"));
    }));

  test("writes AGENTS.md when there is none, and leaves other instructions alone", async () => {
    await inRepo({ ...NEXT, "AGENTS.md": null }, async ({ create }) => assert.match((await create(["--yes"])).files["AGENTS.md"], /npm run guard/));
    await inRepo({ ...NEXT, "AGENTS.md": null, "CLAUDE.md": "Mine.\n" }, async ({ create }) => {
      const { files } = await create(["--yes"]);
      assert.equal(files["AGENTS.md"], undefined);
      assert.ok(files["CLAUDE.md"].startsWith("Mine.\n"));
      assert.match(files["CLAUDE.md"], /npm run guard/);
    });
  });

  test("does not write through a link", { skip: process.platform === "win32" }, () =>
    inRepo(NEXT, async ({ root, create }) => {
      const outside = fs.mkdtempSync(path.join(os.tmpdir(), "outside-"));
      fs.symlinkSync(outside, path.join(root, "scripts"));
      const { code } = await create(["--yes"]);
      assert.equal(code, 1);
      assert.deepEqual(fs.readdirSync(outside), []);
      assert.equal(fs.existsSync(path.join(root, "knip.json")), false);
      fs.rmSync(outside, { recursive: true });
    }));

  for (const [name, change, says] of [
    ["the old pages/ folder", { "app/page.tsx": null, "pages/index.tsx": "" }, /app\//],
    ["Biome in place of ESLint", { "eslint.config.mjs": null, "biome.json": "{}" }, /ESLint/],
  ]) {
    test(`says that it does not know ${name}, and writes no guard`, () =>
      inRepo({ ...NEXT, ...change }, async ({ create }) => {
        const { code, out, files } = await create(["--yes"]);
        assert.equal(code, 0);
        assert.match(out, says);
        assert.equal(files["scripts/guard.mjs"], undefined);
      }));
  }

  test("pnpm: its own command, and no workflow for npm", () =>
    inRepo({ ...NEXT, "package-lock.json": null, "pnpm-lock.yaml": "" }, async ({ create }) => {
      const { out, files } = await create(["--yes"]);
      assert.match(out, /pnpm add -D --save-exact/);
      assert.match(files["AGENTS.md"], /`pnpm run guard`/);
      assert.equal(files[".github/workflows/guard.yml"], undefined);
      assert.match(out, /workflow/);
    }));
});
