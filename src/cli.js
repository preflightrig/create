// Finds what is there, shows what it would add, and writes only what is accepted.
import fs from "node:fs";
import path from "node:path";
import { findInstructions, findSpecs, findCommands } from "./find.js";
import { agentsMd, SPEC_TEMPLATE } from "./templates.js";

const VERSION = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const CHECK = "npx preflightrig check";

const HELP = `create-preflightrig v${VERSION}
Gives a repository without agent instructions a short AGENTS.md, with commands
that really exist, and a template for specs.

Usage, in the root of the repository:
  npm create preflightrig            Show each file and ask before writing it
  npm create preflightrig -- --yes   Write without asking
  npm create preflightrig -- --help

It never overwrites a file and does nothing if there are already instructions
for an agent. Without a terminal and without --yes it only shows the plan.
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

  const existing = findInstructions(root);
  if (existing) {
    out(`There are already agent instructions here (${existing}), so nothing was written.\nTo see whether they are true: ${CHECK}\n`);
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
