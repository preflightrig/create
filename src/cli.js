// Finds what is there, shows what it would add, and writes only what is accepted.
import fs from "node:fs";
import path from "node:path";
import { findInstructions, findSpecs, findCommands, findManager } from "./find.js";
import { findKit, planGuards, writeGuards } from "./guards.js";
import { agentsMd, SPEC_TEMPLATE } from "./templates.js";

const VERSION = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const CHECK = "npx preflightrig check";
const TIDY = "https://github.com/preflightrig/create/blob/main/docs/tidy.md";

const HELP = `create-preflightrig v${VERSION}
In a new Next.js or Astro project: the good practices for working with agents, already in
place. Tests, one check behind "npm run guard", hooks, a reviewer and a workflow.
In any other repository without agent instructions: a short AGENTS.md, with
commands that really exist, and a template for specs.

Usage, in the root of the repository:
  npm create preflightrig            Show the plan and ask before writing
  npm create preflightrig -- --yes   Write without asking
  npm create preflightrig -- --help

It never overwrites a file. In those projects it adds scripts to package.json and a
section to AGENTS.md, and it says so first. It runs and installs nothing: it
prints the command. Without a terminal and without --yes it only shows the plan.
Exit codes: 0 done or nothing to do · 1 a file could not be written · 2 usage error.
`;

/** Creates root/rel with `text`. Never overwrites, and never writes through a link. */
function create(root, rel, text) {
  const folder = path.dirname(rel);
  if (folder !== ".") {
    const full = path.join(root, folder);
    if (!fs.lstatSync(full, { throwIfNoEntry: false })) fs.mkdirSync(full);
    if (!fs.lstatSync(full).isDirectory()) throw new Error(`${folder} is not a plain folder`);
  }
  fs.writeFileSync(path.join(root, rel), text, { flag: "wx" });
}

/** The guards of a new project: one plan and one question. Returns the exit code. */
async function guards({ done, taken, writes, notes, check, install, command }, kit, { root, out, ask, yes }) {
  if (done) return out("The guards are already here, so nothing was written.\n"), 0;
  if (taken) {
    out(`Nothing was written, because these are already here or are links:\n${taken.map((f) => `  ${f}\n`).join("")}Move them away, or add the guards by hand.\n`);
    return 1;
  }
  out(`The good practices, already in place in this ${kit.name} project:\n\n`);
  for (const { rel, why, was } of writes) out(`  ${was === null ? "new   " : "change"} ${rel.padEnd(29)} ${why}\n`);
  for (const note of notes) out(`\nNote: ${note}\n`);
  out(`\nThey do not see ${kit.blind}.\nThey are made for new projects: one with history will have many things to correct.\n\n`);
  if (!yes && !ask) return out("Nothing was written: there is no terminal to ask in. To write these files, add -- --yes\n"), 0;
  if (!yes && !/^y(es)?$/i.test((await ask("Write them? [y/N] ")).trim())) return out("Nothing was written.\n"), 0;
  try {
    writeGuards(root, writes);
  } catch (err) {
    out(`It stopped before the end: ${err.code ?? err.message}. "git status" shows what was written.\n`);
    return 1;
  }
  out(`Written. Now install the tools, and look:\n\n  ${install}\n  ${command}\n\n${kit.docs ? `${kit.docs}\n\n` : ""}One step is only yours. To protect the main branch: on GitHub, Settings > Rules >\nRulesets, require a pull request and ${check}. Without it, all of this can be skipped.\n\nTo undo it: delete the new files, and take out what was added to the files marked "change".\n`);
  return 0;
}

/**
 * @param {string[]} args
 * @param {{cwd: string, out: (s: string) => void, ask: ((q: string) => Promise<string>) | null}} io
 *        `ask` is null when there is no terminal
 * @returns {Promise<number>} exit code
 */
export async function run(args, { cwd: root, out, ask }) {
  if (args.includes("--help") || args.includes("-h")) return out(HELP), 0;
  if (args.includes("--version") || args.includes("-v")) return out(`${VERSION}\n`), 0;
  const yes = args.includes("--yes") || args.includes("-y");
  if (args.some((a) => a !== "--yes" && a !== "-y")) return out(HELP), 2;

  const kit = findKit(root);
  if (kit) {
    const plan = planGuards(root, findManager(root, JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8").replace(/^\uFEFF/, ""))), kit);
    if (!plan.unknown) return guards(plan, kit, { root, out, ask, yes });
    out(`This is a ${kit.name} project, but ${plan.unknown}. No guard was written.\n`);
  }

  const existing = findInstructions(root);
  if (existing) {
    out(`There are already agent instructions here (${existing}), so nothing was written.\nTo see whether they are true: ${CHECK}\nIf old decisions pile up in them: ${TIDY}\n`);
    return 0;
  }

  const { commands, problems } = findCommands(root);
  for (const p of problems) out(`Note: ${p}\n`);
  let failed = false;
  let written = 0;

  /** Shows a file and writes it if accepted. True when it was written, or would be with --yes. */
  async function offer(rel, text) {
    out(`\n${rel}\n${text.trimEnd().replace(/^/gm, "  | ")}\n\n`);
    if (!yes && !ask) return true;
    if (!yes && !/^y(es)?$/i.test((await ask(`Write ${rel}? [y/N] `)).trim())) return false;
    try {
      create(root, rel, text);
    } catch (err) {
      out(`${rel} was not written: ${err.code ?? err.message}\n`);
      failed = true;
      return false;
    }
    written++;
    out(`Wrote ${rel}\n`);
    return true;
  }

  // The template goes first: AGENTS.md may only name it if it is there.
  const folder = findSpecs(root);
  const template = !folder && (await offer("specs/TEMPLATE.md", SPEC_TEMPLATE));
  const specs = folder ? { folder } : template ? { folder: "specs", template: true } : null;
  await offer("AGENTS.md", agentsMd({ commands, specs }));

  if (!yes && !ask) {
    out("Nothing was written: there is no terminal to ask in. To write these files, add -- --yes\n");
    return 0;
  }
  if (!commands.some((c) => c.label === "Test")) out("No test command was found. When there is one, add it to AGENTS.md.\n");
  if (written > 0) {
    out(`\nNext, add to AGENTS.md what only your team knows: what the project is for, and the mistakes agents keep making.\nThen check that it is true: ${CHECK}\n`);
  }
  return failed ? 1 : 0;
}
