import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { run } from "../src/cli.js";
import { OLD_DECISIONS } from "../src/templates.js";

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
      assert.match(out, /guard\.mjs.*--hook/);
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

  test("pnpm: its own commands, also on GitHub", () =>
    inRepo({ ...NEXT, "package-lock.json": null, "pnpm-lock.yaml": "" }, async ({ create }) => {
      const { out, files } = await create(["--yes"]);
      assert.match(out, /pnpm add -D --save-exact/);
      assert.match(files["AGENTS.md"], /`pnpm run guard`/);
      const workflow = files[".github/workflows/guard.yml"];
      for (const step of ["npm install -g pnpm@12", "pnpm install --frozen-lockfile", "pnpm run guard", "pnpm run build"]) assert.ok(workflow.includes(`- run: ${step}\n`), step);
      assert.doesNotMatch(workflow, /npm ci|- run: npm run|cache: npm/);
      assert.match(out, /check "In order"/);
    }));

  for (const [manager, lock] of [["yarn", "yarn.lock"], ["bun", "bun.lock"]]) {
    test(`${manager}: no workflow, and it does not ask for a check that is not there`, () =>
      inRepo({ ...NEXT, "package-lock.json": null, [lock]: "" }, async ({ create }) => {
        const { out, files } = await create(["--yes"]);
        assert.equal(files[".github/workflows/guard.yml"], undefined);
        assert.doesNotMatch(out, /In order/);
        assert.match(out, new RegExp(`protect[\\s\\S]*${manager} run guard`, "i"));
      }));
  }

  test("bun: runs the script, because \"bun test\" is another program", () =>
    inRepo({ ...NEXT, "package-lock.json": null, "bun.lock": "" }, async ({ create }) => {
      const { files } = await create(["--yes"]);
      assert.match(files["AGENTS.md"], /Tests: `bun run test`/);
      assert.ok(JSON.parse(files[".claude/settings.json"]).permissions.allow.includes("Bash(bun run test)"));
      assert.doesNotMatch(files["AGENTS.md"] + files[".claude/settings.json"], /bun test/);
    }));

  // The practices that always have to be there: spec 0010 of preflightrig, part 0.
  test("tests from the first day: npm test, and inside the guard", () =>
    inRepo(NEXT, async ({ create }) => {
      const { out, files } = await create(["--yes"]);
      const { scripts } = JSON.parse(files["package.json"]);
      assert.match(scripts.test, /vitest/);
      assert.match(scripts["guard:tests"], /vitest run/);
      assert.ok(files["vitest.config.mts"]);
      assert.match(out, /npm install -D .*@types\/node@22.* vitest@/);
    }));

  test("a project with its own tests keeps them, and the guard runs those", () => {
    const pkg = JSON.parse(NEXT["package.json"]);
    pkg.scripts.test = "jest";
    return inRepo({ ...NEXT, "package.json": JSON.stringify(pkg) }, async ({ create }) => {
      const { code, out, files } = await create(["--yes"]);
      assert.equal(code, 0);
      const { scripts } = JSON.parse(files["package.json"]);
      assert.equal(scripts.test, "jest");
      assert.equal(scripts["guard:tests"], "npm run test");
      assert.equal(files["vitest.config.mts"], undefined);
      assert.doesNotMatch(out, /vitest@/);
    });
  });

  test("Claude Code: checks before it finishes, does not read secrets, asks before it pushes", () =>
    inRepo(NEXT, async ({ create }) => {
      const settings = JSON.parse((await create(["--yes"])).files[".claude/settings.json"]);
      assert.match(settings.hooks.Stop[0].hooks[0].command, /guard\.mjs" --hook/);
      assert.deepEqual(settings.permissions.deny, ["Read(.env*)", "Read(!.env.example)"]);
      assert.deepEqual(settings.permissions.ask, ["Bash(git push *)"]);
      assert.deepEqual(settings.permissions.allow, ["Bash(npm run guard)", "Bash(npm test)"]);
      assert.match(settings.hooks.SessionStart[0].hooks[0].command, /guard\.mjs" --start/);
    }));

  test("a reviewer that can only read, a template for specs, and settings for new worktrees", () =>
    inRepo(NEXT, async ({ create }) => {
      const { files } = await create(["--yes"]);
      assert.match(files[".claude/agents/reviewer.md"], /^tools: Read, Grep, Glob$/m);
      assert.match(files["specs/TEMPLATE.md"], /Success criteria/);
      assert.match(files[".worktreeinclude"], /^\.env\.local$/m);
      for (const word of ["specs/TEMPLATE.md", "reviewer", "npm test"]) assert.ok(files["AGENTS.md"].includes(word), word);
    }));

  test("what the project already has of these is kept", () =>
    inRepo({ ...NEXT, ".worktreeinclude": "mine\n", ".claude/agents/reviewer.md": "mine\n", "specs/0001-x.md": "mine\n" }, async ({ create }) => {
      const { code, files } = await create(["--yes"]);
      assert.equal(code, 0);
      assert.equal(files[".worktreeinclude"], "mine\n");
      assert.equal(files[".claude/agents/reviewer.md"], "mine\n");
      assert.equal(files["specs/TEMPLATE.md"], undefined);
    }));

  test("says what is certain only on GitHub, and how to turn it on", () =>
    inRepo(NEXT, async ({ create }) => assert.match((await create(["--yes"])).out, /protect.*main[\s\S]*In order/i)));

  // Claude Code does not read AGENTS.md when there is a CLAUDE.md here or in a folder above.
  test("Claude Code reads the instructions whatever is in the folders above", async () => {
    await inRepo(NEXT, async ({ create }) => assert.equal((await create(["--yes"])).files["CLAUDE.md"], "@AGENTS.md\n"));
    await inRepo({ ...NEXT, "CLAUDE.md": "Mine.\n\n@AGENTS.md\n" }, async ({ create }) => {
      const { out, files } = await create(["--yes"]);
      assert.equal(files["CLAUDE.md"], "Mine.\n\n@AGENTS.md\n");
      assert.doesNotMatch(out, /Note:.*CLAUDE\.md/);
    });
  });

  test("a CLAUDE.md that hides AGENTS.md is kept, and it says how to join them", () =>
    inRepo({ ...NEXT, "CLAUDE.md": "Mine.\n" }, async ({ create }) => {
      const { out, files } = await create(["--yes"]);
      assert.equal(files["CLAUDE.md"], "Mine.\n");
      assert.match(out, /Note:.*CLAUDE\.md[\s\S]*@AGENTS\.md/);
    }));

  test("git does not see the worktrees of Claude Code, once", async () => {
    await inRepo({ ...NEXT, ".gitignore": "node_modules" }, async ({ create }) => assert.equal((await create(["--yes"])).files[".gitignore"], "node_modules\n\n# worktrees of Claude Code\n.claude/worktrees/\n"));
    await inRepo({ ...NEXT, ".gitignore": ".claude/worktrees/\n" }, async ({ create }) => assert.equal((await create(["--yes"])).files[".gitignore"], ".claude/worktrees/\n"));
  });

  test("says that the build is not in the guard", () =>
    inRepo(NEXT, async ({ create }) => assert.match((await create(["--yes"])).files["AGENTS.md"], /`npm run build`/)));

  test("says that an old decision leaves, in the words of the other template", () =>
    inRepo(NEXT, async ({ create }) => {
      const agents = (await create(["--yes"])).files["AGENTS.md"];
      for (const line of OLD_DECISIONS) assert.ok(agents.includes(line), line);
    }));

  test("names the folder for specs that the project has, and no other", () =>
    inRepo({ ...NEXT, "docs/adr/0001.md": "# One\n" }, async ({ create }) => {
      const { files } = await create(["--yes"]);
      assert.match(files["AGENTS.md"], /\(see `docs\/adr\/`\)/);
      assert.doesNotMatch(files["AGENTS.md"], /`specs\//);
    }));

  test("the section for agents stays short", () =>
    inRepo({ ...NEXT, "AGENTS.md": null }, async ({ create }) => assert.ok((await create(["--yes"])).files["AGENTS.md"].split("\n").length <= 25)));
});

// Found in a real session: asked for 2 + 2, the agent deleted a file of the user to make the guards pass.
describe("the hook, in a project where the guards already fail", () => {
  const inProject = (fn) =>
    inRepo({ "package.json": JSON.stringify({ scripts: { "guard:x": "node -e \"console.log('broken');process.exit(1)\"" } }), "node_modules/preflightrig/x": "", ".gitignore": "node_modules\n", "a.txt": "a\n", "mine.txt": "not in git\n" }, ({ root }) => {
      fs.mkdirSync(path.join(root, "scripts"));
      fs.copyFileSync(new URL("../guards/shared/guard.mjs", import.meta.url), path.join(root, "scripts/guard.mjs"));
      const git = (...args) => spawnSync("git", ["-c", "user.name=x", "-c", "user.email=x@example.com", ...args], { cwd: root });
      git("init", "-q");
      git("add", "a.txt", "package.json", ".gitignore", "scripts");
      git("commit", "-qm", "x");
      const session = `test-${path.basename(root)}`;
      const guard = (flag, id = session) => spawnSync(process.execPath, ["scripts/guard.mjs", flag], { cwd: root, input: JSON.stringify({ session_id: id }), encoding: "utf8" });
      return fn({ root, git, guard });
    });

  test("a session that changed nothing may finish", () =>
    inProject(({ guard }) => {
      assert.equal(guard("--start").status, 0);
      assert.equal(guard("--hook").status, 0);
    }));

  for (const [name, change] of [
    ["edits a file", (root) => fs.writeFileSync(path.join(root, "a.txt"), "b\n")],
    ["adds a file", (root) => fs.writeFileSync(path.join(root, "new.txt"), "")],
    ["edits a file that git does not have", (root) => fs.writeFileSync(path.join(root, "mine.txt"), "other\n")],
    ["commits", (root, git) => (fs.writeFileSync(path.join(root, "a.txt"), "b\n"), git("commit", "-qam", "y"))],
  ]) {
    test(`a session that ${name} may not, and is told to leave alone what is not its own`, () =>
      inProject(({ root, git, guard }) => {
        guard("--start");
        change(root, git);
        const { status, stderr } = guard("--hook");
        assert.equal(status, 2);
        assert.match(stderr, /broken/);
        assert.match(stderr, /[Dd]o not (delete|change).*did not/);
      }));
  }

  test("it may finish after it was told, if it leaves the failure to the person, and is stopped again if it changes more", () =>
    inProject(({ root, guard }) => {
      guard("--start");
      fs.writeFileSync(path.join(root, "a.txt"), "b\n");
      assert.equal(guard("--hook").status, 2);
      assert.equal(guard("--hook").status, 0);
      fs.writeFileSync(path.join(root, "a.txt"), "c\n");
      assert.equal(guard("--hook").status, 2);
    }));

  const worktree = ({ root, git }) => {
    git("worktree", "add", "-q", ".claude/worktrees/w", "-b", "w");
    return fs.realpathSync(path.join(root, ".claude/worktrees/w"));
  };
  const hook = (root, input) => spawnSync(process.execPath, ["scripts/guard.mjs", "--hook"], { cwd: root, input: JSON.stringify(input), encoding: "utf8" });

  test("a worktree inside the project does not hide a change", () =>
    inProject(({ root, git, guard }) => {
      worktree({ root, git });
      guard("--start");
      assert.equal(guard("--hook").status, 0);
      fs.writeFileSync(path.join(root, "mine.txt"), "other\n");
      assert.equal(guard("--hook").status, 2);
    }));

  test("an agent that works in a worktree is checked there", () =>
    inProject(({ root, git, guard }) => {
      const cwd = worktree({ root, git });
      fs.mkdirSync(path.join(cwd, "node_modules/preflightrig"), { recursive: true });
      fs.writeFileSync(path.join(cwd, "package.json"), JSON.stringify({ scripts: { "guard:x": "node -e \"console.log('from the worktree');process.exit(1)\"" } }));
      guard("--start");
      const { status, stderr } = hook(root, { session_id: "w", cwd });
      assert.equal(status, 2);
      assert.match(stderr, /from the worktree/);
    }));

  test("it never runs the scripts of another repository", () =>
    inProject(({ root }) =>
      inProject(({ root: other }) => {
        fs.writeFileSync(path.join(other, "package.json"), JSON.stringify({ scripts: { "guard:x": "node -e \"console.log('foreign');process.exit(1)\"" } }));
        assert.doesNotMatch(hook(root, { session_id: "f", cwd: other }).stderr, /foreign/);
      })));

  test("without the tools it says so once, and does not let it pass in silence", () =>
    inProject(({ root, guard }) => {
      fs.rmSync(path.join(root, "node_modules"), { recursive: true });
      guard("--start");
      fs.writeFileSync(path.join(root, "a.txt"), "b\n");
      assert.equal(guard("--hook").status, 2);
      assert.equal(guard("--hook").status, 0);
    }));

  test("before the first commit it also sees a change", () =>
    inProject(({ root, git, guard }) => {
      fs.rmSync(path.join(root, ".git"), { recursive: true });
      git("init", "-q");
      git("add", "a.txt");
      guard("--start");
      assert.equal(guard("--hook").status, 0);
      fs.writeFileSync(path.join(root, "a.txt"), "b\n");
      git("add", "a.txt");
      assert.equal(guard("--hook").status, 2);
    }));

  test("without git it stops the agent once, not for ever", () =>
    inProject(({ root }) => {
      fs.rmSync(path.join(root, ".git"), { recursive: true });
      assert.equal(hook(root, { session_id: "n" }).status, 2);
      assert.equal(hook(root, { session_id: "n", stop_hook_active: true }).status, 0);
    }));

  test("without input it checks", () => inProject(({ root }) => assert.equal(spawnSync(process.execPath, ["scripts/guard.mjs", "--hook"], { cwd: root, input: "" }).status, 2)));

  test("when it does not know how the session started, it checks", () => inProject(({ guard }) => assert.equal(guard("--hook", "unknown").status, 2)));
});
