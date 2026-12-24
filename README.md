# create-preflightrig

Starts a project made for AI coding agents with its order already guarded.

```bash
npm create preflightrig
```

## In a new Next.js project

Run it right after `create-next-app`. It shows one plan and asks one question. It leaves:

- **`npm run guard`**: tools that others maintain, already configured, in one command. It checks the types, who may import whom (dependency-cruiser), your ESLint rules and a few more, code that nobody uses (knip), code that is copied (jscpd), and whether your `AGENTS.md` is true ([preflightrig](https://github.com/preflightrig/cli)). It prints only what failed, with the reason and where the code goes.
- **A hook for Claude Code** that runs it before the agent finishes, and a workflow that runs it on GitHub with the build. The workflow also says when a pull request touches a guard.
- **A short section in `AGENTS.md`** for any other agent.

The rules, in short: pages go in `app/`; what they share goes in `components/`, `hooks/` and `lib/`; data and secrets stay in `server/`, which never reaches the browser; only one file opens the database. With or without `src/`.

**Green does not mean safe or well designed.** It does not see who may do what, data that nobody validates, a key written in the code, or a bad design that keeps every rule.

It knows the `app/` folder and ESLint, and is made for new projects: one with history will have many things to correct. Each tool keeps its own standard configuration, so you can stay with the tools and leave us.

## In any other repository

If it has no instructions for agents, it offers a short `AGENTS.md` with the test, lint, type check and build commands that really exist, and `specs/TEMPLATE.md`, a template for agreeing on a change before writing it.

## What it will not do

- Overwrite a file. In Next.js it adds scripts to `package.json` and a section to `AGENTS.md`, and says so first.
- Write without asking, unless you add `--yes`: `npm create preflightrig -- --yes`
- Use the network, run other programs, or install anything. It prints the command that installs the tools. It has no dependencies of its own.

Without a terminal, for example when an agent runs it, it shows the plan and writes nothing unless `--yes` is there.

## Then

[`npx preflightrig check`](https://github.com/preflightrig/cli) tells you whether what `AGENTS.md` says is true.

Needs Node 20 or later. MIT licence. Made by [Gala Calero](https://galacalero.com).
