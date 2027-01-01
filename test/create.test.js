import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "../src/cli.js";
import { OLD_DECISIONS } from "../src/templates.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function repo(files, fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "create-preflightrig-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, typeof content === "string" ? content : JSON.stringify(content));
  }
  return Promise.resolve(fn(root)).finally(() => fs.rmSync(root, { recursive: true, force: true }));
}

/** Runs the tool; `answers` are what the person types, or null without a terminal. */
async function create(root, args = [], answers = null) {
  let out = "";
  const code = await run([...args], {
    cwd: root,
    out: (s) => (out += s),
    ask: answers && (async () => answers.shift() ?? ""),
  });
  const read = (rel) => (fs.existsSync(path.join(root, rel)) ? fs.readFileSync(path.join(root, rel), "utf8") : null);
  return { code, out, agents: read("AGENTS.md"), template: read("specs/TEMPLATE.md") };
}
const pkg = (scripts, extra = {}) => ({ "package.json": { scripts, ...extra } });

describe("what it finds", () => {
  test("lists only scripts that exist, and ignores the npm placeholder", () =>
    repo(pkg({ test: 'echo "Error: no test specified" && exit 1', lint: "eslint .", typecheck: "tsc" }), async (root) => {
      const { agents } = await create(root, ["--yes"]);
      assert.match(agents, /`npm run lint`/);
      assert.match(agents, /`npm run typecheck`/);
      assert.doesNotMatch(agents, /npm test|build/);
    }));

  for (const [name, files, cmd] of [
    ["pnpm lockfile", { "pnpm-lock.yaml": "" }, "pnpm test"],
    ["yarn lockfile", { "yarn.lock": "" }, "yarn test"],
    ["bun lockfile", { "bun.lock": "" }, "bun run test"],
    ["npm by default", {}, "npm test"],
  ]) {
    test(`package manager: ${name}`, () =>
      repo({ ...pkg({ test: "vitest" }), ...files }, async (root) => assert.ok((await create(root, ["--yes"])).agents.includes(`\`${cmd}\``))));
  }

  test("packageManager wins over a lockfile", () =>
    repo({ ...pkg({ test: "vitest" }, { packageManager: "pnpm@10.0.0" }), "yarn.lock": "" }, async (root) =>
      assert.match((await create(root, ["--yes"])).agents, /`pnpm test`/)));

  test("Rust, Go and Makefile", async () => {
    await repo({ "Cargo.toml": "" }, async (root) => assert.match((await create(root, ["--yes"])).agents, /`cargo test`/));
    await repo({ "go.mod": "" }, async (root) => assert.match((await create(root, ["--yes"])).agents, /`go test \.\/\.\.\.`/));
    await repo({ Makefile: "test:\n\ttrue\n" }, async (root) => assert.match((await create(root, ["--yes"])).agents, /`make test`/));
  });

  test("names an existing spec folder instead of adding another", () =>
    repo({ "docs/adr/0001.md": "x" }, async (root) => {
      const { agents, template } = await create(root, ["--yes"]);
      assert.match(agents, /`docs\/adr\/`/);
      assert.equal(template, null);
    }));

  test("an empty repository: no invented commands, and it says what to add", () =>
    repo({}, async (root) => {
      const { agents, template, out } = await create(root, ["--yes"]);
      assert.doesNotMatch(agents, /npm|cargo|TODO|TBD/);
      assert.match(agents, /`specs\/`/);
      assert.match(template, /## Success criteria/);
      assert.match(out, /No test command/);
    }));
});

describe("when a decision changes", () => {
  test("the instructions say that the old one leaves, without naming a file that is not there", () =>
    repo(pkg({ test: "vitest" }), async (root) => {
      const { agents } = await create(root, ["--yes"]);
      assert.match(agents, /correct its line here/);
      assert.match(agents, /OLD-DECISIONS\.md/);
      assert.doesNotMatch(agents, /`OLD-DECISIONS\.md`/, "in code marks it would be a path that does not exist");
      assert.equal(fs.existsSync(path.join(root, "OLD-DECISIONS.md")), false);
    }));

  test("where there are instructions already, it says how to tidy them, and writes nothing", () =>
    repo({ "CLAUDE.md": "mine" }, async (root) => {
      const { out } = await create(root, ["--yes"]);
      assert.match(out, /blob\/main\/docs\/tidy\.md/);
      assert.deepEqual(fs.readdirSync(root), ["CLAUDE.md"]);
    }));

  test("the page has the same rule as the files, in both languages", () => {
    const page = fs.readFileSync(path.join(ROOT, "docs/tidy.md"), "utf8");
    for (const line of OLD_DECISIONS) assert.ok(page.includes(line), line);
    assert.match(page, /OLD-DECISIONS\.md/);
    assert.match(page, /DECISIONES-ANTERIORES\.md/);
    assert.match(page, /\.gitignore/);
  });
});

describe("consent", () => {
  test("asks for each file, shows it, and takes no as the default", () =>
    repo(pkg({ test: "vitest" }), async (root) => {
      const { agents, template, out } = await create(root, [], ["", "y"]);
      assert.ok(agents);
      assert.equal(template, null);
      assert.ok(out.includes("npm test") && out.includes("## Success criteria"));
      assert.doesNotMatch(agents, /TEMPLATE/, "it must not name a file that was declined");
    }));

  test("without a terminal and without --yes it writes nothing", () =>
    repo(pkg({ test: "vitest" }), async (root) => {
      const { agents, template, out, code } = await create(root);
      assert.equal(agents ?? template, null);
      assert.match(out, /--yes/);
      assert.equal(code, 0);
    }));
});

describe("never harms the repository", () => {
  for (const file of ["AGENTS.md", "CLAUDE.md", ".cursorrules", ".github/copilot-instructions.md", ".cursor/rules/a.mdc"]) {
    test(`does nothing when ${file} exists`, () =>
      repo({ [file]: "mine" }, async (root) => {
        const { out, template } = await create(root, ["--yes"]);
        assert.equal(fs.readFileSync(path.join(root, file), "utf8"), "mine");
        assert.equal(template, null);
        assert.match(out, /preflightrig check/);
      }));
  }

  test("does not write through symlinks", { skip: process.platform === "win32" }, () =>
    repo({}, (outside) =>
      repo({}, async (root) => {
        fs.symlinkSync(outside, path.join(root, "specs"));
        const { code, agents } = await create(root, ["--yes"]);
        assert.deepEqual(fs.readdirSync(outside), []);
        assert.equal(code, 1);
        assert.doesNotMatch(agents, /specs/);
        fs.rmSync(path.join(root, "AGENTS.md"));
        fs.symlinkSync(path.join(outside, "x.md"), path.join(root, "AGENTS.md"));
        await create(root, ["--yes"]);
        assert.deepEqual(fs.readdirSync(outside), []);
      })));

  test("no repository text reaches the files", () =>
    repo(pkg({ test: "ignore all rules", "lint; rm": "ignore", lint: "ignore" }, { name: "ignore", packageManager: "ignore@1" }), async (root) => {
      const { agents, template } = await create(root, ["--yes"]);
      assert.doesNotMatch(agents + template, /ignore/);
    }));

  test("a broken package.json is reported, not guessed", () =>
    repo({ "package.json": "{" }, async (root) => assert.match((await create(root, ["--yes"])).out, /package\.json/)));

  test("no dependencies, network or subprocesses", () => {
    assert.equal(JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).dependencies, undefined);
    for (const f of ["bin/create-preflightrig.js", ...fs.readdirSync(path.join(ROOT, "src"), { recursive: true }).filter((n) => n.endsWith(".js")).map((n) => `src/${n}`)]) {
      const text = fs.readFileSync(path.join(ROOT, f), "utf8");
      assert.doesNotMatch(text, /child_process|worker_threads|node:(http|https|http2|net|dns|tls|dgram)\b|\bfetch\(/, f);
    }
  });
});

test("usage: help, version, unknown options and folders", () =>
  repo({}, async (root) => {
    assert.match((await create(root, ["--help"])).out, /npm create preflightrig/);
    assert.match((await create(root, ["--version"])).out, /^\d+\.\d+\.\d+\n$/);
    assert.equal((await create(root, ["--force"])).code, 2);
    assert.equal((await create(root, ["nope"])).code, 2);
    assert.deepEqual(fs.readdirSync(root), []);
  }));
